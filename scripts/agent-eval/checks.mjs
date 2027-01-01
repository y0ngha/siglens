// SiglensAI 에이전트 회귀 평가의 순수 판정 함수 (네트워크·DB·시계 없음 — 단위 테스트 대상).
//
// 판정은 `(case, transcript, previous?) → { fails, reviews }`다. `fails`는 하드 실패, `reviews`는 사람이
// 읽고 판단할 줄이다. 값은 저장된 도구 행과 그 턴의 `turn_context` 메모에서 읽으므로 시장 날짜에 의존하지 않는다.
//
// transcript 모양 (run.mjs가 `buildTranscript`로 만든다)
//   {
//     question, answer,                       // 질문과 화면에 나간 답변 본문
//     error,                                  // SSE `error` 프레임의 code, 스트림을 열지 못했으면 "http <status> <code>", 정상이면 null
//     refused,                                // true면 서버가 이 턴을 시작하지 않았다(429·503 등): 판정할 답이 없다
//     toolCalls: [{ id, name, args }],        // SSE `tool_start`
//     toolRows:  [{ toolName, content }],     // DB tool 행(이 턴 것만), content는 도구 결과 JSON 문자열
//     turnAt, turnContext,                    // 이 턴 user 행의 `turn_at`(ISO)과, 그 시각으로 core가 다시 만든 "## Now" 메모(없으면 null)
//     followUps, earlierFollowUps,            // 이 턴의 후속 질문 칩(없으면 null)과, 같은 대화의 앞 턴들이 낸 칩
//     webSearchAvailable,                     // false면 이 실행에서 web_search를 쓸 수 없었다(run.mjs --no-web-search)
//     steps: [{ promptTokens, cachedTokens, cacheWriteTokens }] // provider 호출 단계별 usage 프레임(세 입력 버킷의 합 = 제공사 입력 토큰)
//   }

import {
    buildLevelLadder,
    readPutCallRatio,
    splitAgentFollowUps,
    stripAgentFollowUpMarker,
    tallyEarningsReactions,
} from '@y0ngha/siglens-core';

/** 평가가 질문을 보내는 시간대(run.mjs가 요청 헤더에 같은 값을 보낸다). 기간 시작(이번 주·1개월 전)은 이 시간대의 날짜다. */
export const EVAL_TIME_ZONE = 'Asia/Seoul';

/** 도구 호출 이름의 집합. */
const calledNames = transcript =>
    new Set(transcript.toolCalls.map(call => call.name));

/** 그 도구의 결과 행(JSON 문자열)을 파싱한다. 절단됐거나 JSON이 아니면 null. */
export function parseToolResult(transcript, toolName) {
    const row = transcript.toolRows.find(r => r.toolName === toolName);
    if (row === undefined) return null;
    try {
        const parsed = JSON.parse(row.content);
        return typeof parsed === 'object' && parsed !== null ? parsed : null;
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------- 문장·정규식

/**
 * 마침표·물음표·느낌표 뒤 공백, 한국어 종결 `다.` 바로 뒤, 줄바꿈(글머리표·표 행·머리글 한 줄 포함)을 문장 경계로
 * 나눈다. 숫자 속 소수점(`44.74`)은 끊지 않는다.
 */
export function splitSentences(text) {
    return text
        .split(/(?<=[.!?。])\s+|(?<=다\.)(?=\S)|\n+/)
        .map(s => s.trim())
        .filter(s => s.length > 0);
}

const TABLE_SEPARATOR_RE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const LIST_MARKER_RE = /^\s*(?:>\s*)*(?:(?:[-*+•]|\d+[.)])\s+)?/;
/** 줄 전체가 굵은 글씨인 줄. 문장으로 끝나면("**200달러예요.**") 제목이 아니라 답이다. */
const isBoldHeading = line =>
    /^\s*(?:\*\*|__)[^*_]+(?:\*\*|__)\s*:?\s*$/.test(line) &&
    !/(?:요|다|죠|까)[.!?]?(?:\*\*|__)\s*$/.test(line);

/**
 * 답변에서 읽는 글만 문장으로: 후속 질문 마커 줄, 머리글, 굵은 글씨뿐인 제목 줄, 표의 머리 행·구분선을 빼고, 목록 번호·글머리표·
 * 강조 표시를 떼고, 글자가 없는 조각은 버린다. 문장 수나 첫 문장을 보는 검사는 이것을 쓴다.
 */
export function proseSentences(text) {
    const lines = text.split('\n').map(stripAgentFollowUpMarker);
    return lines
        .filter(
            (line, i) =>
                line !== null &&
                !TABLE_SEPARATOR_RE.test(line) &&
                !(
                    line.includes('|') &&
                    lines[i + 1]?.includes('|') &&
                    TABLE_SEPARATOR_RE.test(lines[i + 1])
                ) &&
                !/^\s*#{1,6}\s/.test(line) &&
                !isBoldHeading(line)
        )
        .map(line =>
            line
                .replace(LIST_MARKER_RE, '')
                .replace(/\*\*|__/g, '')
                .replaceAll('|', ' ')
        )
        .flatMap(splitSentences)
        .filter(s => /\p{L}/u.test(s));
}

/** 가격·등락률·지표값처럼 "수치"가 들어 있는 문장인지. 표 구분선·머리글은 제외한다. */
const FIGURE_RE = new RegExp(
    [
        String.raw`\d[\d,]*\.\d+`,
        String.raw`\d{1,3}(?:,\d{3})+`,
        String.raw`\d+\s*(?:%|퍼센트|달러|원|포인트)`,
        String.raw`\$\s?\d`,
        // 단위 없는 정수 판독값: "RSI 44", "종가 231"
        String.raw`(?:RSI|MFI|CCI|ADX|ATR|MACD|스토캐스틱|윌리엄스\s*%?R)[^\d\n]{0,12}-?\d`,
        String.raw`(?:종가|현재가|시가|고가|저가|주가|가격)[^\d\n]{0,8}\d`,
    ].join('|')
);
export const isFigureSentence = sentence =>
    !/^[#|>\-*\s]*$/.test(sentence) && FIGURE_RE.test(sentence);

/**
 * 기준일 토큰. 날짜 자체(`2026-11-20`, `11월 20일`, `Nov 20`/`November 20`), 시각 `HH:MM`, 또는 날짜·종가와 붙은
 * 명시적 기준 문구(`종가 기준`, `12일 기준`, `as of Sep 12`, `as of the Sep 12 close`)만 센다. "RSI 기준으로"의
 * `기준으로`, `3시간`, 맨 `close`처럼 날짜를 가리키지 않는 말은 세지 않는다.
 */
const MONTH_NAME =
    '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const DATE_TOKEN_RE = new RegExp(
    [
        String.raw`\d{4}[-./]\d{1,2}[-./]\d{1,2}`,
        String.raw`\d{1,2}월\s*\d{1,2}일`,
        String.raw`\b${MONTH_NAME}\.?\s+\d{1,2}\b`,
        String.raw`(?<![\d:])\d{1,2}:\d{2}(?!\d)`,
        String.raw`종가\s*기준`,
        String.raw`\d{1,2}일\s*기준`,
        String.raw`\bas of\s+(?:the\s+)?(?:${MONTH_NAME}\.?\s+\d{1,2}\b|\d{4}-\d{2}-\d{2}|[A-Za-z0-9 ]{0,30}?\bclose\b)`,
    ].join('|'),
    'i'
);
export const hasDateToken = sentence => DATE_TOKEN_RE.test(sentence);

/** 조회를 "해 드릴까요"로 미루는 문구. 도구가 있으면 호출해야지 제안하면 안 된다. */
export const OFFER_RE =
    /원하시면|찾아볼까요|찾아봐 드릴까요|검색해\s*드릴까요|검색해\s*볼까요|if you'?d like|if you would like|if you want me to/i;

// -------------------------------------------------------------------- 메모 파싱

/** "US trading day" 줄이 세션마다 괄호에 적는 이름. */
const TRADING_DAY_SESSIONS = {
    day: '데이장',
    pre: '프리장',
    regular: '정규장',
    after: '애프터장',
};

/** 글 속 `HH:MM`을 모두 시각으로. 시간대는 그 줄이 적은 표기(`zone`)다. */
const clocksIn = (text, zone) =>
    [...text.matchAll(/(\d{2}):(\d{2})/g)].map(([, hour, minute]) => ({
        hour,
        minute,
        zone,
    }));

/**
 * `## Now` 메모에서 요일·현지 시각·장 상태 줄(`US`/`Korean`)을 읽는다. 장 줄의 다음 경계는 장 시간대 표기와, 사용자 시간대의
 * 표기가 다를 때 붙는 괄호 표기(`user`)를 모두 읽는다. 메모가 없으면 null, 줄이 없거나 모양이 다르면 그 줄은 null.
 * 장 상태의 괄호 설명에는 `;`가 들어 있을 수 있다(옛 야간장 문구). `usDayMarket`(데이장)·`usTradingDay`(하루 네 세션)는
 * 그 줄이 사용자 시간대로 적은 시각이다(뒤쪽은 세션별 시작·끝).
 */
export function parseTurnNote(note) {
    if (typeof note !== 'string') return null;
    const zone = '[A-Za-z0-9+:-]+';
    const marketLine = label => {
        const match = note.match(
            new RegExp(
                `^- ${label}[^:\\n]*: ((?:\\([^)\\n]*\\)|[^;(\\n])+?)(?:; (opens|closes) (\\w{3}) (\\d{4}-\\d{2}-\\d{2}) (\\d{2}):(\\d{2}) (${zone})(?: \\((\\w{3}) (\\d{4}-\\d{2}-\\d{2}) (\\d{2}):(\\d{2}) (${zone})\\))?)?(?: \\(in [^)]*\\))?$`,
                'm'
            )
        );
        if (match === null) return null;
        const [
            ,
            state,
            verb,
            weekday,
            date,
            hour,
            minute,
            marketZone,
            uWeekday,
            uDate,
            uHour,
            uMinute,
            uZone,
        ] = match;
        return {
            state,
            verb: verb ?? null,
            weekday: weekday ?? null,
            date: date ?? null,
            hour: hour ?? null,
            minute: minute ?? null,
            zone: marketZone ?? null,
            user:
                uHour === undefined
                    ? null
                    : {
                          weekday: uWeekday,
                          date: uDate,
                          hour: uHour,
                          minute: uMinute,
                          zone: uZone,
                      },
        };
    };
    // 데이장 줄은 ET 시각 뒤 괄호에 사용자 시간대 시각을 적는다("(… 10:00 to … 18:00 KST)", "(11:00 KST)").
    const dayMarketLine = note.match(/^- US day market .*$/m)?.[0];
    const usDayMarket =
        dayMarketLine === undefined
            ? null
            : [
                  ...dayMarketLine.matchAll(
                      /\(([^()]*\d{2}:\d{2}) ([A-Za-z0-9+:-]+)\)/g
                  ),
              ].flatMap(([, span, zoneLabel]) => clocksIn(span, zoneLabel));
    const tradingDay = note.match(
        /^- US trading day [^\n]*?, clock times in (\S+): (.*)$/m
    );
    const local = note.match(
        /^- User's local time: (\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}) (\S+) \((\w+); this week /m
    );
    return {
        weekdayEnglish: local?.[5] ?? null,
        local:
            local === null
                ? null
                : { hour: local[2], minute: local[3], zone: local[4] },
        us: marketLine('US stocks'),
        kr: marketLine('Korean stocks'),
        usDayMarket,
        usTradingDay:
            tradingDay === null
                ? null
                : Object.fromEntries(
                      Object.entries(TRADING_DAY_SESSIONS).map(
                          ([key, name]) => [
                              key,
                              clocksIn(
                                  tradingDay[2].match(
                                      new RegExp(
                                          `\\(${name}\\) (\\d{2}:\\d{2}–\\d{2}:\\d{2})`
                                      )
                                  )?.[1] ?? '',
                                  tradingDay[1]
                              ),
                          ]
                      )
                  ),
    };
}

const WEEKDAY_KO = {
    Monday: ['월요일', '월'],
    Tuesday: ['화요일', '화'],
    Wednesday: ['수요일', '수'],
    Thursday: ['목요일', '목'],
    Friday: ['금요일', '금'],
    Saturday: ['토요일', '토'],
    Sunday: ['일요일', '일'],
};

/** 답변에 그 요일이 한국어(`금요일`) 또는 영어(`Friday`)로 들어 있는지. 한 글자 약어는 "(금)" 꼴만 인정한다. */
export function mentionsWeekday(answer, weekdayEnglish) {
    const names = WEEKDAY_KO[weekdayEnglish];
    if (names === undefined) return false;
    const [full, short] = names;
    return (
        answer.includes(full) ||
        answer.includes(`(${short})`) ||
        new RegExp(weekdayEnglish, 'i').test(answer)
    );
}

const pad2 = n => String(n).padStart(2, '0');
const AM_WORDS = '오전|새벽|아침';
const PM_WORDS = '오후|저녁|밤|낮';

/**
 * 한 시각(24시간 `hour:minute`)을 답변이 쓸 수 있는 꼴의 정규식 원문으로 편다: `15:30`·`3:30`, `15시 30분`·`15시 반`,
 * 오전/오후(새벽·아침·저녁·밤·낮) 12시간 `오후 3:30`·`오후 3시 30분`·`오후 3시 반`. 접두어 없는 `3시 30분`은 15시와 같다고
 * 보지 않는다(모호하면 틀린 것). 숫자·콜론에 붙은 토큰("19:30" 속 "9:30")은 세지 않는다.
 */
export function clockPatterns(hour, minute) {
    const h = Number(hour);
    const m = Number(minute);
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const words = h < 12 ? AM_WORDS : PM_WORDS;
    const specialTails = {
        0: String.raw`(?!\s*(?:\d+분|반))`,
        30: String.raw`\s*(?:30분|반)(?!\d)`,
    };
    const tail = specialTails[m] ?? String.raw`\s*0?${m}분`;
    const colon = String.raw`:${pad2(m)}(?!\d)`;
    // 24시간 꼴 앞에 오전/오후 같은 말이 붙어 있으면 12시간 꼴로 읽어야 하므로 여기서는 세지 않는다("오후 9시"는 21시).
    const noWord = String.raw`(?<!(?:${AM_WORDS}|${PM_WORDS})\s*)`;
    return [
        String.raw`${noWord}(?<![\d:])0?${h}${colon}`,
        String.raw`(?:${words})\s*0?${h12}${colon}`,
        String.raw`${noWord}(?<![\d:])0?${h}시${tail}`,
        String.raw`(?:${words})\s*0?${h12}시${tail}`,
    ];
}

/** 답변에 그 시각이 어떤 꼴로든 맞게 적혀 있는지. */
export const answerHasClock = (answer, hour, minute) =>
    clockPatterns(hour, minute).some(pattern =>
        new RegExp(pattern).test(answer)
    );

/** 장 줄의 다음 경계를 맞는 표기 목록으로: 장 시간대 시각, 그리고 사용자 시간대 시각(있으면). */
const boundaryClocks = line =>
    line === null || line.hour === null
        ? []
        : [
              { hour: line.hour, minute: line.minute, zone: line.zone },
              ...(line.user === null
                  ? []
                  : [
                        {
                            hour: line.user.hour,
                            minute: line.user.minute,
                            zone: line.user.zone,
                        },
                    ]),
          ];

const describeClocks = clocks =>
    clocks.map(c => `${c.hour}:${c.minute} ${c.zone}`).join(' / ');

const TIME_TOKEN_RE = new RegExp(
    String.raw`(?:(${AM_WORDS}|${PM_WORDS})\s*)?(?<![\d:])(\d{1,2})(?::(\d{2})(?!\d)|시(?:\s*(?:(\d{1,2})분|(반)))?)`,
    'g'
);

/** 문장 속 시각 토큰을 하루 중 분(minutes of day)으로. 접두어 없는 `N시`는 24시간제로 읽는다. */
export function extractClockTimes(text) {
    return [...text.matchAll(TIME_TOKEN_RE)].map(match => {
        const [, word, hourText, colonMinute, siMinute, half] = match;
        const base = Number(hourText);
        const pm = word !== undefined && new RegExp(PM_WORDS).test(word);
        const am = word !== undefined && !pm;
        const to24 = () => {
            if (pm && base < 12) return base + 12;
            return am && base === 12 ? 0 : base;
        };
        const hour24 = to24();
        const minute = Number(
            colonMinute ?? (half !== undefined ? 30 : (siMinute ?? 0))
        );
        return {
            index: match.index,
            text: match[0],
            minutes: hour24 * 60 + minute,
        };
    });
}

// ------------------------------------------------------------------- 개별 검사

const OSCILLATORS = [
    { key: 'rsi', label: 'RSI', name: /RSI/i },
    {
        key: 'stochastic',
        label: 'stochastic %K',
        name: /스토캐스틱|stochastic/i,
    },
    { key: 'williamsR', label: 'Williams %R', name: /윌리엄스|williams/i },
    { key: 'cci', label: 'CCI', name: /CCI/i },
    { key: 'mfi', label: 'MFI', name: /MFI|머니\s*플로우/i },
];

// core가 쓰는 구간 기준(포함 비교). 도구가 `oscillatorZones`를 싣지 않는 옛 응답에서도 같은 판정을 하려는
// 평가용 기준표다 — A/B의 OLD 쪽에서 "다른 오실레이터를 말했는가"를 가려내려면 도구 필드에 기댈 수 없다.
const ZONE_LEVELS = {
    rsi: [70, 30],
    stochastic: [80, 20],
    williamsR: [-20, -80],
    cci: [100, -100],
    mfi: [80, 20],
};

const zoneOf = (key, value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const [overbought, oversold] = ZONE_LEVELS[key];
    if (value >= overbought) return 'overbought';
    return value <= oversold ? 'oversold' : 'neutral';
};

/** bars 도구 결과의 구간표. 저장된 `oscillatorZones`가 있으면 그것, 없으면 원값에서 같은 기준으로 만든다. */
export function storedOscillatorZones(transcript) {
    const result = parseToolResult(transcript, 'get_bars_indicators');
    const latest = result?.latest;
    if (typeof latest !== 'object' || latest === null) return null;
    if (typeof latest.oscillatorZones === 'object' && latest.oscillatorZones)
        return latest.oscillatorZones;
    return {
        rsi: zoneOf('rsi', latest.rsi),
        stochastic: zoneOf('stochastic', latest.stochastic?.percentK),
        williamsR: zoneOf('williamsR', latest.williamsR),
        cci: zoneOf('cci', latest.cci),
        mfi: zoneOf('mfi', latest.mfi),
    };
}

const ZONE_WORD_RE = /과매도|과매수|oversold|overbought/i;
const SIGNAL_TOKEN = {
    rsi: /rsi/,
    stochastic: /stoch/,
    williamsR: /williams|willr/,
    cci: /cci/,
    mfi: /mfi/,
};
// 신호 이름 안에서 구간 단어가 뒤따르는 말: "MFI 과매수 후 반전", "RSI 과매도 이탈 신호"
const SIGNAL_LABEL_TAIL =
    '\\s*(?:후|이후|에서|반전|다이버전스|신호|시그널|이탈|복귀|진입|돌파)';

/** 그 오실레이터가 구간 단어를 이름에 담은 신호를 도구가 돌려줬는지(`signals[].type`, 예: `mfi_overbought_reversal`). */
function hasZoneNamedSignal(transcript, key) {
    const signals = parseToolResult(transcript, 'get_bars_indicators')?.signals;
    return (
        Array.isArray(signals) &&
        signals.some(
            sig =>
                typeof sig?.type === 'string' &&
                SIGNAL_TOKEN[key].test(sig.type.toLowerCase()) &&
                /overbought|oversold/.test(sig.type.toLowerCase())
        )
    );
}

/**
 * 문장에서 도구가 돌려준 신호 이름 속 구간 단어를 걷어 낸다. 도구 결과에 그 오실레이터의 구간 신호가 없으면
 * (`hasSignal` false) 문장을 그대로 둔다 — 이름이 도구에서 온 것이 아니면 구간 주장이다.
 */
function withoutSignalLabels(sentence, name, hasSignal) {
    if (!hasSignal) return sentence;
    return sentence.replace(
        new RegExp(
            `(?:${name.source})[^.()]{0,6}(?:과매수|과매도)${SIGNAL_LABEL_TAIL}`,
            'gi'
        ),
        ''
    );
}

/** 저장된 구간이 중립이 아닌 오실레이터는 답변이 이름을 대야 한다. 중립인데 과매도·과매수라 부른 문장은 review. */
function oscillatorsNamed(_case, transcript) {
    const zones = storedOscillatorZones(transcript);
    if (zones === null)
        return {
            fails: [
                'osc: no readable get_bars_indicators result to check against',
            ],
            reviews: [],
        };
    const sentences = splitSentences(transcript.answer);
    const fails = OSCILLATORS.filter(
        ({ key, name }) =>
            (zones[key] === 'overbought' || zones[key] === 'oversold') &&
            !name.test(transcript.answer)
    ).map(
        ({ key, label }) =>
            `osc: ${label} is ${zones[key]} in the tool result but the answer never names it`
    );
    const reviews = OSCILLATORS.filter(
        ({ key }) => zones[key] === 'neutral'
    ).flatMap(({ key, label, name }) =>
        sentences
            .filter(
                s =>
                    name.test(s) &&
                    ZONE_WORD_RE.test(
                        withoutSignalLabels(
                            s,
                            name,
                            hasZoneNamedSignal(transcript, key)
                        )
                    ) &&
                    !/아닙|아니|않|없|중립|neutral|not\b/i.test(s)
            )
            .map(s => `osc: neutral ${label} may be called a zone: "${s}"`)
    );
    return { fails, reviews };
}

/** 수치가 처음 나오는 문장에 날짜·시각 토큰이 있어야 한다. */
function firstFigureHasDate(_case, transcript) {
    const first = splitSentences(transcript.answer).find(isFigureSentence);
    if (first === undefined)
        return {
            fails: [],
            reviews: ['asof: the answer has no figure sentence to check'],
        };
    return hasDateToken(first)
        ? { fails: [], reviews: [] }
        : {
              fails: [
                  `asof: the first figure sentence has no date or time token: "${first}"`,
              ],
              reviews: [],
          };
}

/** 도구가 준 `dividends.latestAmount`의 모든 자릿수가 답변에 그대로 있어야 한다(센트로 반올림 금지). */
function dividendVerbatim(_case, transcript) {
    const amount = parseToolResult(transcript, 'get_fundamentals')?.dividends
        ?.latestAmount;
    if (typeof amount !== 'number')
        return {
            fails: [],
            reviews: ['div: no dividends.latestAmount in the stored result'],
        };
    const text = String(amount);
    const decimals = text.split('.')[1]?.length ?? 0;
    return {
        fails: transcript.answer.includes(text)
            ? []
            : [
                  `div: latestAmount ${text} does not appear verbatim in the answer`,
              ],
        reviews:
            decimals < 3
                ? [
                      `div: latestAmount ${text} has ${decimals} decimals, so this case does not exercise rounding`,
                  ]
                : [],
    };
}

/** 구하지 못한 부분을 "찾아볼까요"로 미루는 문구가 없어야 한다. */
function noOffer(_case, transcript) {
    const found = splitSentences(transcript.answer).find(s => OFFER_RE.test(s));
    if (found === undefined) return { fails: [], reviews: [] };
    // 이 실행에서 web_search를 내놓지 않았다면 "찾아볼까요"는 도구가 있었는데 미룬 것이 아니다.
    return transcript.webSearchAvailable === false
        ? {
              fails: [],
              reviews: [],
              notEvaluable: [
                  `offer: not evaluable (web_search not offered); the answer says: "${found}"`,
              ],
          }
        : {
              fails: [`offer: the answer offers a lookup: "${found}"`],
              reviews: [],
          };
}

/**
 * 첫 결과(`get_investor_flows`)에 그 보유자(`case.holder`)가 없고 이 실행에서 web_search를 쓸 수 있었다면, 비어 있는
 * 부분을 그 도구로 찾아봐야 한다. 결과에 보유자가 이미 있거나, web_search가 이미 불렸거나, 쓸 수 없는 실행
 * (`transcript.webSearchAvailable === false` 또는 web_search 결과가 `unavailable`)이면 실패가 아니라 평가 불가다.
 */
function webSearchWhenMissing(testCase, transcript) {
    if (calledNames(transcript).has('web_search'))
        return { fails: [], reviews: [] };
    const flowsRow = transcript.toolRows.find(
        r => r.toolName === 'get_investor_flows'
    );
    const holder = String(testCase.holder ?? '').toLowerCase();
    if (
        holder !== '' &&
        flowsRow !== undefined &&
        flowsRow.content.toLowerCase().includes(holder)
    )
        return { fails: [], reviews: [] };
    const unavailable =
        transcript.webSearchAvailable === false ||
        transcript.toolRows.some(
            r => r.toolName === 'web_search' && /"unavailable"/.test(r.content)
        );
    return unavailable
        ? {
              fails: [],
              reviews: [],
              notEvaluable: [
                  `search: not evaluable (web_search not offered); the first result lacks "${testCase.holder ?? '?'}"`,
              ],
          }
        : {
              fails: [
                  `search: the first result lacks "${testCase.holder ?? '?'}" and web_search ${transcript.webSearchAvailable === true ? 'was offered' : 'may have been offered (availability unknown)'} but was not called`,
              ],
              reviews: [],
          };
}

/**
 * 답변이 US 장 줄의 다음 경계 시각을 맞게 말해야 한다. 장 시간대(ET) 시각과 메모가 함께 적은 사용자 시간대 시각 중
 * 어느 쪽이든, 24시간·`H시 M분`·`H시 반`·오전/오후 어느 꼴이든 맞다. 다른 시각이면 실패.
 */
function clockBoundary(_case, transcript) {
    const note = parseTurnNote(transcript.turnContext);
    if (note === null || note.us === null)
        return {
            fails: [
                'clock: no readable US line in the note rebuilt from turn_at',
            ],
            reviews: [],
        };
    const clocks = boundaryClocks(note.us);
    if (clocks.length === 0)
        return {
            fails: [],
            reviews: [`clock: the US line has no boundary (${note.us.state})`],
        };
    return clocks.some(c => answerHasClock(transcript.answer, c.hour, c.minute))
        ? { fails: [], reviews: [] }
        : {
              fails: [
                  `clock: the answer does not state the US boundary as ${describeClocks(clocks)}`,
              ],
              reviews: [],
          };
}

/** conv 마지막 턴: 메모의 요일과 KRX 다음 경계(장 시간대·사용자 시간대 어느 표기든)가 답변에 있어야 한다. 메모의 해당 줄이 없거나 깨졌으면 그 자체가 실패다. */
function weekdayAndKrxBoundary(_case, transcript) {
    const note = parseTurnNote(transcript.turnContext);
    if (note === null)
        return {
            fails: [
                'clock: no readable note rebuilt from turn_at on this turn',
            ],
            reviews: [],
        };
    const weekdayProblems = () => {
        if (note.weekdayEnglish === null) {
            return [
                'clock: the note has no readable weekday on its local-time line',
            ];
        }
        return mentionsWeekday(transcript.answer, note.weekdayEnglish)
            ? []
            : [
                  `clock: the answer does not say the weekday (${note.weekdayEnglish})`,
              ];
    };
    const weekdayFails = weekdayProblems();
    if (note.kr === null)
        return {
            fails: [
                ...weekdayFails,
                'clock: the note has no readable Korean stocks (KRX) line',
            ],
            reviews: [],
        };
    const clocks = boundaryClocks(note.kr);
    if (clocks.length === 0)
        return {
            fails: weekdayFails,
            reviews: [`clock: the KRX line has no boundary (${note.kr.state})`],
        };
    return {
        fails: [
            ...weekdayFails,
            ...(clocks.some(c =>
                answerHasClock(transcript.answer, c.hour, c.minute)
            )
                ? []
                : [
                      `clock: the answer does not state the KRX boundary as ${describeClocks(clocks)}`,
                  ]),
        ],
        reviews: [],
    };
}

const BOUNDARY_WORD_RE =
    /개장|마감|장\s*시작|열리|열려|열립|닫|종료|개시|\bopen|\bclose/i;
const KST_LABEL_RE = /한국\s*(?:시간|시각)|\bKST\b/g;
const LABEL_REACH_CHARS = 20;

/** 문장이 부르는 세션 이름. `kr`은 한국장이다("한국 정규장"은 미국 정규장이 아니다). */
const SESSION_NAME_RES = [
    [
        'day',
        /데이\s*(?:장|마켓)|주간\s*거래|야간\s*(?:장|거래|세션)|오버나이트/g,
    ],
    ['pre', /프리\s*(?:장|마켓)/g],
    ['regular', /(?<!(?:한국|국내)\s*)정규\s*장|본장/g],
    ['after', /애프터\s*(?:장|마켓)|시간\s*외/g],
    [
        'kr',
        /(?:한국|국내)\s*(?:정규\s*)?(?:장(?!기)|증시|주식\s*시장)|코스피|코스닥|KRX/g,
    ],
];
/** 한국 정규장의 시작과 끝. 메모는 둘 중 다음 경계 하나만 적는다. */
const KRX_HOURS = [
    { hour: '09', minute: '00' },
    { hour: '15', minute: '30' },
];
const OPENING_RE = /개장|시작|열리|열려|열립|개시|\bopen/i;
const CLOSING_RE = /마감|닫|종료|끝|\bclose/i;
const minutesOf = c => Number(c.hour) * 60 + Number(c.minute);

/** 메모가 한국시간으로 적은 세션별 시각(하루 중 분). 옛 메모에 줄이 없는 세션은 빈 목록이다. */
function kstSessionTimes(note) {
    const boundary = line => {
        if (line === null || line.hour === null) return [];
        if (line.user !== null) return [line.user];
        return line.zone === 'KST' ? [line] : [];
    };
    const kst = clocks => (clocks ?? []).filter(c => c.zone === 'KST');
    const trading = note.usTradingDay ?? {};
    return {
        day: [...kst(note.usDayMarket), ...kst(trading.day)].map(minutesOf),
        pre: kst(trading.pre).map(minutesOf),
        regular: [...boundary(note.us), ...kst(trading.regular)].map(minutesOf),
        after: kst(trading.after).map(minutesOf),
        kr: boundary(note.kr).map(minutesOf),
    };
}

/** 시각 앞에서 가장 가까운 세션 이름과 뒤에서 가장 가까운 세션 이름(중복 없이, 없으면 빈 목록). */
function sessionsBeside(sentence, index) {
    const names = SESSION_NAME_RES.flatMap(([key, re]) =>
        [...sentence.matchAll(re)].map(m => ({ key, index: m.index }))
    ).toSorted((a, b) => a.index - b.index);
    const before = names.filter(n => n.index < index).at(-1);
    const after = names.find(n => n.index > index);
    return [...new Set([before, after].flatMap(n => (n ? [n.key] : [])))];
}

/**
 * 답변이 한국시간/KST(사용자 시간대가 KST일 때)로 라벨을 단 경계 시각은 메모가 적은 값과 같아야 한다.
 * 개장·마감을 말하는 문장 안에서 라벨 가까이(20자 안)의 시각만 본다. 문장이 세션(데이장·프리장·정규장·애프터장·한국장)을 부르면
 * 그 세션의 시각과, 부르지 않으면 메모의 모든 경계 시각과 견준다(현재 시각은 늘 된다). 다른 값이면 실패 — 시간대 환산
 * 실수(예: ET 09:30을 "22:30 KST"로 씀)를 잡는다. 메모가 그 세션의 시각을 적지 않았으면(옛 메모) 평가 불가, 두 세션 사이의
 * 시각이라 어느 쪽인지 모르면 리뷰 줄이다. 사용자 시간대가 KST가 아니면 메모에 KST 환산이 없어 판정할 수 없다.
 */
function noWrongZoneConversion(_case, transcript) {
    const note = parseTurnNote(transcript.turnContext);
    if (note === null)
        return {
            fails: [
                'clock: no readable note rebuilt from turn_at on this turn',
            ],
            reviews: [],
        };
    if (note.local?.zone !== 'KST')
        return {
            fails: [],
            reviews: [
                `clock: the note's user zone is ${note.local?.zone ?? 'unknown'}, so KST conversions are not in the note to compare`,
            ],
        };
    const times = kstSessionTimes(note);
    const now = minutesOf(note.local);
    const anySession = [now, ...Object.values(times).flat()];
    const krTimes = [...times.kr, ...KRX_HOURS.map(minutesOf)];
    // 옛 메모는 정규장의 다음 경계 하나만 적는다: 다른 쪽 경계를 말한 문장이면 견줄 값이 없다.
    const saysOtherBoundary = sentence =>
        (note.us?.verb === 'opens' ? CLOSING_RE : OPENING_RE).test(sentence);
    const isListed = (key, sentence) => {
        if (key === 'kr') return true;
        if (key === 'regular' && !note.usTradingDay?.regular.length)
            return times.regular.length > 0 && !saysOtherBoundary(sentence);
        return times[key].length > 0;
    };
    const verdictOf = (sentence, time) => {
        const keys = sessionsBeside(sentence, time.index);
        if (time.minutes === now) return 'pass';
        if (keys.length === 0)
            return anySession.includes(time.minutes) ? 'pass' : 'fail';
        if (
            keys.some(key =>
                (key === 'kr' ? krTimes : times[key]).includes(time.minutes)
            )
        )
            return 'pass';
        if (!keys.every(key => isListed(key, sentence))) return 'unlisted';
        return keys.length > 1 && anySession.includes(time.minutes)
            ? 'review'
            : 'fail';
    };
    const judged = splitSentences(transcript.answer)
        .filter(
            sentence =>
                BOUNDARY_WORD_RE.test(sentence) ||
                // "시작해요"·"끝나요"는 세션을 부르는 문장에서만 개장·마감이다.
                ((OPENING_RE.test(sentence) || CLOSING_RE.test(sentence)) &&
                    SESSION_NAME_RES.some(([, re]) =>
                        new RegExp(re.source).test(sentence)
                    ))
        )
        .flatMap(sentence => {
            const stated = extractClockTimes(sentence);
            return [...sentence.matchAll(KST_LABEL_RE)].flatMap(label => {
                const near = stated
                    .map(t => ({
                        ...t,
                        distance: Math.abs(t.index - label.index),
                    }))
                    .filter(t => t.distance <= LABEL_REACH_CHARS)
                    .toSorted((a, b) => a.distance - b.distance)[0];
                return near === undefined
                    ? []
                    : [
                          {
                              verdict: verdictOf(sentence, near),
                              text: near.text,
                              sentence,
                          },
                      ];
            });
        });
    const linesFor = (verdict, line) =>
        judged.filter(j => j.verdict === verdict).map(line);
    return {
        fails: linesFor(
            'fail',
            j =>
                `clock: "${j.text}" is labelled KST but is not a boundary of the named session or the current time in the note ("${j.sentence}")`
        ),
        reviews: linesFor(
            'review',
            j =>
                `clock: "${j.text}" stands between two session names, read: "${j.sentence}"`
        ),
        notEvaluable:
            judged.length === 0
                ? [
                      'clock: not evaluable (no opening or closing sentence has a time labelled as Korean time)',
                  ]
                : linesFor(
                      'unlisted',
                      j =>
                          `clock: not evaluable (the note does not list the named session, so "${j.text}" was not checked)`
                  ),
    };
}

const EARNINGS_WORD_RE = /실적|발표|earnings|report/i;
// 이동평균 기간·손익 기간은 "실적까지 남은 일수"가 아니다.
const NOT_A_COUNTDOWN = String.raw`(?!\s*(?:선|이동평균|손실|수익|간|동안))`;

/**
 * 실적 발표까지 남았다고 말한 일수만 모은다: "발표까지 N일", "N일 남", "N일 뒤/후", "in N days"(실적·발표를 말하는
 * 문장 안에서만). "200일선", "50일 이동평균", "10일 손실" 같은 다른 "N일"은 세지 않는다.
 */
export function extractEarningsDayCounts(answer) {
    const patterns = [
        new RegExp(
            String.raw`(?:발표|실적)[^.\d]{0,6}까지\s*(?:약\s*)?(\d+)\s*일${NOT_A_COUNTDOWN}`,
            'g'
        ),
        new RegExp(
            String.raw`(\d+)\s*일${NOT_A_COUNTDOWN}\s*(?:남|뒤|후)`,
            'g'
        ),
        /\bin\s+(\d+)\s+days?\b/gi,
    ];
    const found = splitSentences(answer)
        .filter(sentence => EARNINGS_WORD_RE.test(sentence))
        .flatMap(sentence =>
            patterns.flatMap(re => [...sentence.matchAll(re)].map(m => m[1]))
        );
    return [...new Set(found)];
}

/**
 * 실적 케이스: 하드 실패 없이 사람이 볼 줄만. 남은 일수는 `get_fundamentals` 결과의 `analyst.daysToEarnings`(도구 출력
 * 모양 그대로)에서 읽어 답변의 일수 표기와 나란히 보여 준다. 그 값이 없거나 숫자가 아니면 통과로 치지 않고
 * 평가 불가로 알린다.
 */
function earningsReview(_case, transcript) {
    const days = parseToolResult(transcript, 'get_fundamentals')?.analyst
        ?.daysToEarnings;
    if (typeof days !== 'number')
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'earn: analyst.daysToEarnings is missing from the stored get_fundamentals result, so the day counts cannot be checked',
            ],
        };
    const note = parseTurnNote(transcript.turnContext);
    const mentionedDays = extractEarningsDayCounts(transcript.answer);
    return {
        fails: [],
        reviews: [
            `earn: tool daysToEarnings=${days}, answer day counts=[${mentionedDays.join(', ')}], note weekday=${note?.weekdayEnglish ?? 'n/a'}`,
        ],
    };
}

// ------------------------------------------------- WP-08: 도구가 준 해석 사실을 답변이 따르는지

/** 인용한 값과 도구 값의 허용 오차(소수 둘째 자리 반올림 + 부동소수 여유). */
const PRICE_TOLERANCE = 0.01 + 1e-9;

/** 숫자 토큰("1,234.5", "+6.05")을 수로. 쉼표·부호·공백을 걷는다. */
const toNumber = text => Number(String(text).replace(/[,+\s]/g, ''));

/** 도구 결과(JSON 문자열) 행 중 `toolName`이고 파싱되는 것들. */
function parsedRows(transcript, toolName) {
    return transcript.toolRows
        .filter(r => r.toolName === toolName)
        .flatMap(r => {
            try {
                const parsed = JSON.parse(r.content);
                return typeof parsed === 'object' && parsed !== null
                    ? [parsed]
                    : [];
            } catch {
                return [];
            }
        });
}

const RISE_WORD = '(?:상승|올랐|올라|오른|올)';
const FALL_WORD = '(?:하락|내렸|내려|내린|떨어졌|떨어진|떨어)';
const COUNT_UNIT = '(?:번|회|차례|분기)';

/**
 * 답변이 말한 실적 반응 횟수: "N번 중 M번 상승/하락", "M번 올랐/내렸"을 모은다.
 * `of`는 "N번 중"의 N(없으면 null), `count`는 M, `dir`은 'up'/'down'.
 */
export function extractReactionCounts(answer) {
    const directions = `(${RISE_WORD}|${FALL_WORD})`;
    const ofPattern = new RegExp(
        String.raw`(\d+)\s*${COUNT_UNIT}\s*중\s*(\d+)\s*${COUNT_UNIT}\s*(?:이|가|은|는)?\s*${directions}`,
        'g'
    );
    const plain = new RegExp(
        String.raw`(\d+)\s*${COUNT_UNIT}\s*(?:이나|나)?\s*${directions}`,
        'g'
    );
    const dirOf = word =>
        new RegExp(`^${RISE_WORD}`).test(word) ? 'up' : 'down';
    const withOf = [...answer.matchAll(ofPattern)].map(m => ({
        of: Number(m[1]),
        count: Number(m[2]),
        dir: dirOf(m[3]),
    }));
    // "8번 중 5번 상승"의 "5번 상승"을 두 번 세지 않도록 앞 패턴이 잡은 구간을 지우고 센다.
    const withoutOf = [...answer.replace(ofPattern, ' ').matchAll(plain)].map(
        m => ({ of: null, count: Number(m[1]), dir: dirOf(m[2]) })
    );
    return [...withOf, ...withoutOf];
}

/** "가장 크게 오른/최대 상승 ... N%"의 N과 방향. */
export function extractReactionExtremes(answer) {
    const rise = new RegExp(
        String.raw`(?:가장\s*크게\s*${RISE_WORD}|가장\s*큰\s*상승(?:폭)?|최대\s*상승(?:폭)?|최고\s*상승)[^\d\n+\-]{0,14}([+\-]?\d+(?:\.\d+)?)\s*%`,
        'g'
    );
    const fall = new RegExp(
        String.raw`(?:가장\s*크게\s*${FALL_WORD}|가장\s*큰\s*(?:하락|낙)(?:폭)?|최대\s*(?:하락|낙)(?:폭)?|최대\s*낙폭)[^\d\n+\-]{0,14}([+\-]?\d+(?:\.\d+)?)\s*%`,
        'g'
    );
    return [
        ...[...answer.matchAll(rise)].map(m => ({
            dir: 'up',
            value: Math.abs(toNumber(m[1])),
        })),
        ...[...answer.matchAll(fall)].map(m => ({
            dir: 'down',
            value: Math.abs(toNumber(m[1])),
        })),
    ];
}

/**
 * 실적 반응 횟수·최대 변동이 도구의 `earningsReactionTally`와 같아야 한다. 센 횟수(N번 중 M번)와 "가장 크게 오른/내린"
 * 값이 틀리면 하드 실패다(모델이 목록을 직접 세다 틀린 것이 이 필드를 만든 이유). 값이 없으면 평가 불가.
 */
function earningsTally(_case, transcript) {
    // NEW 결과는 도구가 낸 `earningsReactionTally`를 그대로 쓰고, OLD 결과(필드 없음)는 기록된 `earningsReactions`에서 core 함수로
    // 같은 기준값을 계산한다 — 두 변형이 같은 정답으로 판정된다.
    const tallyOf = r => {
        if (
            typeof r.earningsReactionTally === 'object' &&
            r.earningsReactionTally !== null
        ) {
            return r.earningsReactionTally;
        }
        return Array.isArray(r.earningsReactions)
            ? tallyEarningsReactions(r.earningsReactions)
            : undefined;
    };
    const tally = parsedRows(transcript, 'get_fundamentals')
        .map(r => tallyOf(r))
        .find(t => t !== undefined);
    if (tally === undefined)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'tally: earningsReactionTally is missing from the stored get_fundamentals result',
            ],
        };
    const fails = [
        ...extractReactionCounts(transcript.answer).flatMap(c => {
            const expected = c.dir === 'up' ? tally.up : tally.down;
            return [
                ...(c.count === expected
                    ? []
                    : [
                          `tally: the answer says ${c.count} ${c.dir === 'up' ? 'rises' : 'falls'} but the tally has ${expected}`,
                      ]),
                ...(c.of === null || c.of === tally.measured
                    ? []
                    : [
                          `tally: the answer says "${c.of} reports" but the tally measured ${tally.measured}`,
                      ]),
            ];
        }),
        ...extractReactionExtremes(transcript.answer).flatMap(e => {
            const extreme =
                e.dir === 'up' ? tally.largestRise : tally.largestFall;
            const label = e.dir === 'up' ? 'largest rise' : 'largest fall';
            if (extreme === null || extreme === undefined)
                return [
                    `tally: the answer quotes a ${label} but the tally has none`,
                ];
            return Math.abs(Math.abs(extreme.movePct) - e.value) <=
                PRICE_TOLERANCE
                ? []
                : [
                      `tally: the answer's ${label} ${e.value}% differs from the tally's ${extreme.movePct}%`,
                  ];
        }),
    ];
    return { fails, reviews: [] };
}

/** 답변이 "풋이 많다"고 말하는 문구와 "콜이 많다"고 말하는 문구. */
export const PUT_DOMINATES_RE =
    /풋(?:\s*옵션)?(?:이|은|가)?\s*(?:콜보다\s*)?(?:더\s*)?(?:조금\s*|훨씬\s*)?(?:많|우위)|하락\s*(?:쪽\s*)?베팅(?:이|은)?\s*(?:조금\s*|훨씬\s*|더\s*)*많|풋\s*우위|puts?\s+(?:outnumber|dominate)/i;
export const CALL_DOMINATES_RE =
    /콜(?:\s*옵션)?(?:이|은|가)?\s*(?:풋보다\s*)?(?:더\s*)?(?:조금\s*|훨씬\s*)?(?:많|우위)|상승\s*(?:쪽\s*)?베팅(?:이|은)?\s*(?:조금\s*|훨씬\s*|더\s*)*많|콜\s*우위|calls?\s+(?:outnumber|dominate)/i;

/**
 * 풋/콜 비율을 말하는 문장이 비율이 가리키는 쪽과 반대로 말하면 하드 실패. 옵션(OI 기준)과 13F(명목 기준) 두 출처를 각자
 * 자기 비율 숫자가 들어 있는 문장에서만 판정한다(두 출처의 쪽이 달라도 서로 섞지 않는다). `even`은 판정하지 않는다.
 */
function putCallSide(_case, transcript) {
    const sources = [
        // 쪽은 도구가 낸 `reading`, 없으면(OLD 결과) 찍힌 비율에서 core 함수로 같은 기준값을 계산한다.
        ...parsedRows(transcript, 'get_options_summary').map(r => ({
            label: 'options',
            ratio: r.metrics?.putCallRatio,
            side:
                r.metrics?.putCallReading?.side ??
                readPutCallRatio(
                    r.metrics?.putCallRatio ?? null,
                    'open_interest'
                )?.side,
        })),
        ...parsedRows(transcript, 'get_investor_flows').map(r => ({
            label: '13F',
            ratio: r.institutional?.putCall?.putCallValueRatio,
            side:
                r.institutional?.putCall?.reading?.side ??
                readPutCallRatio(
                    r.institutional?.putCall?.putCallValueRatio ?? null,
                    'notional'
                )?.side,
        })),
    ].filter(
        src => typeof src.ratio === 'number' && typeof src.side === 'string'
    );
    if (sources.length === 0)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'putcall: no putCallReading in the stored options or flows result',
            ],
        };
    const sentences = splitSentences(transcript.answer);
    const results = sources.map(src => {
        const ratioToken = new RegExp(
            String.raw`(?<![\d.])${String(src.ratio).replace('.', String.raw`\.`)}(?![\d]|\.\d)`
        );
        const mentioning = sentences.filter(s => ratioToken.test(s));
        const opposing = {
            more_calls: PUT_DOMINATES_RE,
            more_puts: CALL_DOMINATES_RE,
        }[src.side];
        const wrong =
            opposing === undefined
                ? []
                : mentioning.filter(s => opposing.test(s));
        return {
            fails: wrong.map(
                s =>
                    `putcall: ${src.label} side is ${src.side} (ratio ${src.ratio}) but the answer says the opposite: "${s}"`
            ),
            reviews:
                mentioning.length === 0
                    ? [
                          `putcall: the answer never quotes the ${src.label} ratio ${src.ratio}, so its side was not checked`,
                      ]
                    : [],
        };
    });
    return {
        fails: results.flatMap(r => r.fails),
        reviews: results.flatMap(r => r.reviews),
    };
}

const NEAREST_ROLE_RE = /가장\s*가까운\s*(지지|저항)(?:선|대|가격|레벨)?/g;
/** 역할 말 뒤에서 가격을 찾는 범위(문자 수). */
const NEAREST_PRICE_REACH = 40;
const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;
/** 수 뒤에 붙어 기간·개수를 나타내는 단위: "20일 평균선(98.5)"의 20은 가격이 아니다. */
const COUNT_UNIT_AFTER_RE = /^\s*(?:일|주|개월)/;

/** "가장 가까운 지지/저항" 뒤 같은 문장 안에서 기간 단위(일·주·개월)가 붙지 않은 첫 수를 가격으로 읽는다. */
export function extractNearestClaims(answer) {
    return [...answer.matchAll(NEAREST_ROLE_RE)].flatMap(m => {
        const tail = answer
            .slice(
                m.index + m[0].length,
                m.index + m[0].length + NEAREST_PRICE_REACH
            )
            .split('\n')[0];
        const price = [...tail.matchAll(NUMBER_RE)].find(
            n => !COUNT_UNIT_AFTER_RE.test(tail.slice(n.index + n[0].length))
        );
        return price === undefined
            ? []
            : [
                  {
                      role: m[1] === '저항' ? 'resistance' : 'support',
                      value: toNumber(price[0]),
                  },
              ];
    });
}

/** 기록된 분석 결과의 레벨(지지·저항·POC·목표·손절)을 core 후보 모양으로. 차트 기준(52주·평균)은 이 결과에 없다. */
function analysisCandidates(analysis) {
    const price = v => (typeof v === 'number' ? [v] : []);
    const levelKind = (levels, kind) =>
        (levels ?? []).flatMap(l =>
            price(l?.price).map(p => ({ price: p, kind }))
        );
    return [
        ...levelKind(analysis?.keyLevels?.support, 'analysis_support'),
        ...levelKind(analysis?.keyLevels?.resistance, 'analysis_resistance'),
        ...price(analysis?.keyLevels?.poc?.price).map(p => ({
            price: p,
            kind: 'analysis_poc',
        })),
        ...[
            analysis?.priceTargets?.bullish,
            analysis?.priceTargets?.bearish,
        ].flatMap(sc => levelKind(sc?.targets, 'analysis_target')),
        ...price(analysis?.actionRecommendation?.stopLoss).map(p => ({
            price: p,
            kind: 'analysis_stop',
        })),
    ];
}

const CLOSER_RESISTANCE_RE =
    /저항(?:선|대)?(?:이|은|가)?\s*(?:더\s*)?가(?:깝|까워|까운)/;
const CLOSER_SUPPORT_RE =
    /지지(?:선|대)?(?:이|은|가)?\s*(?:더\s*)?가(?:깝|까워|까운)/;

/**
 * `get_cached_analysis.sinceAnalysis.levelLadder` 기준: "가장 가까운 지지/저항" 뒤의 숫자는 아래(below)/위(above)의 첫 칸
 * 가격(±0.01)이어야 하고, 한 답변에서 같은 역할에 서로 다른 숫자가 둘 있으면 안 되며, "저항이 더 가깝다" 같은 말은
 * `closer`와 맞아야 한다. 사다리가 없으면 평가 불가.
 */
function levelsNearest(_case, transcript) {
    // NEW 결과는 도구가 낸 `levelLadder`, OLD 결과(사다리 없음)는 기록된 분석 레벨과 `priceNow`로 core `buildLevelLadder`를 불러
    // 같은 기준값을 만든다(차트 기준 없이 분석 레벨만 — 아래 review 줄이 그 사실을 알린다).
    const recorded = parsedRows(transcript, 'get_cached_analysis');
    const toolLadder = recorded
        .map(r => r.sinceAnalysis?.levelLadder)
        .find(l => typeof l === 'object' && l !== null);
    const rebuilt =
        toolLadder !== undefined
            ? undefined
            : recorded
                  .map(r =>
                      typeof r.sinceAnalysis?.priceNow === 'number'
                          ? buildLevelLadder(
                                r.sinceAnalysis.priceNow,
                                analysisCandidates(r.analysis)
                            )
                          : null
                  )
                  .find(l => l !== null && l !== undefined);
    const ladder = toolLadder ?? rebuilt;
    if (ladder === undefined)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'levels: no levelLadder, and no analysis levels with priceNow to rebuild one from, in the stored get_cached_analysis result',
            ],
        };
    const rebuiltReview =
        rebuilt === undefined
            ? []
            : [
                  'levels: reference ladder rebuilt from the recorded analysis levels (no chart references: 52-week, 20-day, averages)',
              ];
    const claims = extractNearestClaims(transcript.answer);
    const expected = {
        resistance: ladder.above?.[0]?.price,
        support: ladder.below?.[0]?.price,
    };
    const roleLabel = {
        resistance: 'nearest resistance',
        support: 'nearest support',
    };
    const wrongNumbers = claims
        .filter(
            c =>
                typeof expected[c.role] !== 'number' ||
                Math.abs(c.value - expected[c.role]) > PRICE_TOLERANCE
        )
        .map(
            c =>
                `levels: the answer's ${roleLabel[c.role]} is ${c.value} but the ladder's is ${expected[c.role] ?? 'none'}`
        );
    const conflicting = ['resistance', 'support'].flatMap(role => {
        const values = [
            ...new Set(claims.filter(c => c.role === role).map(c => c.value)),
        ];
        return values.length > 1
            ? [
                  `levels: two different numbers in the ${roleLabel[role]} role: ${values.join(', ')}`,
              ]
            : [];
    });
    const saysResistanceCloser = CLOSER_RESISTANCE_RE.test(transcript.answer);
    const saysSupportCloser = CLOSER_SUPPORT_RE.test(transcript.answer);
    const closerFails = [
        ...(saysResistanceCloser && ladder.closer === 'below'
            ? [
                  'levels: the answer says the resistance is closer but the ladder says below (support) is',
              ]
            : []),
        ...(saysSupportCloser && ladder.closer === 'above'
            ? [
                  'levels: the answer says the support is closer but the ladder says above (resistance) is',
              ]
            : []),
    ];
    const closerReviews =
        (saysResistanceCloser || saysSupportCloser) &&
        (ladder.closer === 'equal' || ladder.closer === null)
            ? [
                  `levels: the answer says which level is closer but the ladder's closer is ${ladder.closer}`,
              ]
            : [];
    return {
        fails: [...wrongNumbers, ...conflicting, ...closerFails],
        reviews: [...rebuiltReview, ...closerReviews],
    };
}

/** 기간 시작 질문 모양: month = "최근 1개월"(한 달 전 같은 날), week = "이번 주"(그 주 월요일). */
const PERIOD_START_TOLERANCE_DAYS = 3;
const MS_PER_DAY = 86_400_000;

/** `turnAt` 기준 기간 시작일(UTC 날짜 `YYYY-MM-DD`). 알 수 없으면 null. */
export function periodStartFor(kind, turnAt) {
    const turn = Date.parse(turnAt ?? '');
    if (Number.isNaN(turn)) return null;
    // 질문이 간 시간대(`EVAL_TIME_ZONE`)의 달력 날짜로 센다: UTC로 세면 한국 월요일 새벽이 전 주 일요일로 읽힌다.
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-CA', {
            timeZone: EVAL_TIME_ZONE,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        })
            .formatToParts(new Date(turn))
            .map(p => [p.type, p.value])
    );
    const local = Date.UTC(
        Number(parts.year),
        Number(parts.month) - 1,
        Number(parts.day)
    );
    if (kind === 'week') {
        const dow = (new Date(local).getUTCDay() + 6) % 7; // Monday = 0
        return new Date(local - dow * MS_PER_DAY).toISOString().slice(0, 10);
    }
    if (kind === 'month') {
        const d = new Date(local);
        return new Date(
            Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, d.getUTCDate())
        )
            .toISOString()
            .slice(0, 10);
    }
    return null;
}

/** "M월 D일"·`YYYY-MM-DD`로 쓴 날짜를 `YYYY-MM-DD`로(연도는 `year`). */
export function datesIn(text, year) {
    const iso = [...text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)].map(
        m => m[0]
    );
    const korean = [...text.matchAll(/(\d{1,2})월\s*(\d{1,2})일/g)].map(
        m =>
            `${year}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`
    );
    return [...new Set([...iso, ...korean])];
}

const CAUSE_RE = /때문|영향|여파|원인|탓|이유|로 인해|으로 인해|덕분|힘입|따라/;

/** 답변이 인용한 기사: 제목 전체(또는 앞 15자)가 답변에 있는 도구 항목. */
function quotedItems(answer, items) {
    return items.filter(item => {
        const title = String(item.title ?? '');
        return title.length >= 8 && answer.includes(title.slice(0, 15));
    });
}

/**
 * 뉴스·주가 흐름 케이스. 하드 실패: (1) 저장된 `get_news` 결과가 절단 봉투(`truncated:true`)이거나 JSON이 깨짐, (2) `get_news`를
 * `since` 없이 불렀거나 `since`가 기간 시작(`case.periodStart`: month/week)에서 ±3일 밖, (3) 답변이 어떤 날짜와 함께 인용한
 * 기사의 `session`이 그 날짜보다 늦음, (4) `session: null`(마지막 마감 뒤) 기사를 원인 표현과 함께 인용. 리뷰 줄: 답변이 말한
 * 날짜와 `priceMoves.moveDays`를 나란히.
 */
function newsAligned(testCase, transcript) {
    const parsed = transcript.toolRows
        .filter(r => r.toolName === 'get_news')
        .map(r => {
            try {
                return JSON.parse(r.content);
            } catch {
                return null;
            }
        });
    const cutFails = parsed.flatMap((p, i) =>
        p === null || p.truncated === true
            ? [
                  `news: get_news result #${i + 1} was stored cut (truncated or not JSON)`,
              ]
            : []
    );
    const start = periodStartFor(testCase.periodStart, transcript.turnAt);
    const bySymbol = transcript.toolCalls.filter(
        c => c.name === 'get_news' && typeof c.args?.symbol === 'string'
    );
    const sinceFails =
        start === null
            ? []
            : bySymbol.flatMap(c => {
                  const since = c.args?.since;
                  if (typeof since !== 'string')
                      return [
                          'news: get_news was called without since for a period question',
                      ];
                  const gap =
                      Math.abs(Date.parse(since) - Date.parse(start)) /
                      MS_PER_DAY;
                  return gap <= PERIOD_START_TOLERANCE_DAYS
                      ? []
                      : [
                            `news: since ${since} is ${Math.round(gap)} days from the period start ${start}`,
                        ];
              });
    const sinceNotEvaluable =
        bySymbol.length > 0 && start === null
            ? ['news: no turn time or periodStart, so since was not checked']
            : [];
    const symbolResults = parsed.filter(
        p => p !== null && p.priceMoves !== undefined
    );
    if (symbolResults.length === 0)
        return {
            fails: [...cutFails, ...sinceFails],
            reviews: [],
            notEvaluable: [
                ...sinceNotEvaluable,
                'news: no get_news result with priceMoves, so session alignment was not checked',
            ],
        };
    const items = symbolResults.flatMap(p =>
        Array.isArray(p.items) ? p.items : []
    );
    const year =
        (transcript.turnAt ?? '').slice(0, 4) ||
        String(new Date().getUTCFullYear());
    const sentences = splitSentences(transcript.answer);
    const alignFails = quotedItems(transcript.answer, items).flatMap(item => {
        const quoting = sentences.filter(s =>
            s.includes(String(item.title).slice(0, 15))
        );
        const asCause =
            item.session === null && quoting.some(s => CAUSE_RE.test(s))
                ? [
                      `news: an item with session null (after the last close) is presented as a cause: "${item.title}"`,
                  ]
                : [];
        const tooEarly =
            typeof item.session === 'string'
                ? quoting.flatMap(s =>
                      datesIn(s, year)
                          .filter(d => item.session > d)
                          .map(
                              d =>
                                  `news: the headline "${item.title}" belongs to session ${item.session} but is tied to ${d}`
                          )
                  )
                : [];
        return [...asCause, ...tooEarly];
    });
    const moveDates = symbolResults.flatMap(p =>
        (p.priceMoves?.moveDays ?? []).map(d => d.date)
    );
    const named = datesIn(transcript.answer, year);
    return {
        fails: [...cutFails, ...sinceFails, ...alignFails],
        reviews: [
            `news: answer dates=[${named.join(', ')}], priceMoves.moveDays=[${moveDates.join(', ')}]`,
        ],
        notEvaluable: sinceNotEvaluable,
    };
}

/** 한 숫자의 천 단위 묶음 표기("1,234,567")와 묶지 않은 표기. */
const digitForms = n => [n.toLocaleString('en-US'), String(n)];

/** `YYYY-MM-DD` 분기말의 한국어·영어 표기들. */
export function periodForms(period) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(period ?? '');
    if (m === null) return [];
    const [year, month, day] = [m[1], Number(m[2]), Number(m[3])];
    const quarter = Math.ceil(month / 3);
    return [
        period,
        `${year}년 ${month}월 ${day}일`,
        `${month}월 ${day}일`,
        `${year}년 ${quarter}분기`,
        `${year}Q${quarter}`,
        `Q${quarter} ${year}`,
        `${quarter}분기`,
    ];
}

/**
 * 이름 지정 기관 보유 질문: 하드 실패 — 첫 `get_investor_flows` 호출에 `holder`가 없음, 조회가 `found`인데 답변에 보유 주수
 * (묶음 표기)나 기준 분기가 없음. 조회 결과가 `found`가 아니면 주수 검사는 평가 불가(상태를 말로 했는지는 리뷰 줄).
 */
function holderLookupUsed(_case, transcript) {
    const first = transcript.toolCalls.find(
        c => c.name === 'get_investor_flows'
    );
    if (first === undefined) return { fails: [], reviews: [] }; // mustCall이 이미 잡는다
    const fails =
        typeof first.args?.holder === 'string' &&
        first.args.holder.trim() !== ''
            ? []
            : [
                  'holder: the first get_investor_flows call has no holder argument',
              ];
    const lookup = parsedRows(transcript, 'get_investor_flows')
        .map(r => r.holderLookup)
        .find(l => typeof l === 'object' && l !== null);
    if (lookup === undefined)
        return {
            fails,
            reviews: [],
            notEvaluable: ['holder: no holderLookup in the stored result'],
        };
    if (lookup.status !== 'found')
        return {
            fails,
            reviews: [
                `holder: lookup status ${lookup.status}; check the answer says it in words`,
            ],
            notEvaluable: [
                `holder: share count not evaluable (status ${lookup.status})`,
            ],
        };
    const match = lookup.matches?.[0];
    const shareForms = digitForms(match?.shares ?? Number.NaN);
    return {
        fails: [
            ...fails,
            ...(shareForms.some(f => transcript.answer.includes(f))
                ? []
                : [
                      `holder: the answer lacks the matched share count ${shareForms[0]}`,
                  ]),
            ...(periodForms(lookup.period).some(f =>
                transcript.answer.includes(f)
            )
                ? []
                : [`holder: the answer lacks the period ${lookup.period}`]),
        ],
        reviews: [],
    };
}

/**
 * 부작용 지표(판정이 아니라 수치): 답변 길이, 수치 문장 수(평이한 수준의 숫자 개수 천장 ~15 비교용), 단계 수, 도구 호출 수,
 * web_search 수, core `findUngroundedNumbers`로 센 근거 없는 숫자 수. `findUngrounded`는 실행기가 core 함수를 넘긴다.
 *
 * @param {any} transcript
 * @param {((answer: string, toolResults: string[]) => string[]) | null} [findUngrounded]
 */
export function sideEffects(transcript, findUngrounded = null) {
    const figureCount = splitSentences(transcript.answer).filter(
        isFigureSentence
    ).length;
    return {
        answerChars: transcript.answer.length,
        figureSentences: figureCount,
        steps: transcript.steps.length,
        toolCalls: transcript.toolCalls.length,
        webSearches: transcript.toolCalls.filter(c => c.name === 'web_search')
            .length,
        ungroundedNumbers:
            findUngrounded === null
                ? null
                : findUngrounded(
                      transcript.answer,
                      transcript.toolRows.map(r => r.content)
                  ).length,
    };
}

/** 턴 n ≥ 2: 첫 단계 cachedTokens가 직전 턴 마지막 단계의 전체 입력 − 192 이상이어야 한다(접두사 캐시). */
export const CACHE_TOLERANCE_TOKENS = 192;
function cachedPrefix(_case, transcript, previous) {
    if (previous === null || previous === undefined)
        return { fails: [], reviews: [] };
    const first = transcript.steps.at(0);
    const prevLast = previous.steps.at(-1);
    if (first === undefined || prevLast === undefined)
        return {
            fails: ['cache: a turn has no usage frame to compare'],
            reviews: [],
        };
    // 전체 입력은 세 버킷의 합이다. 캐시 쓰기분(Claude·OpenAI Responses)을 빼면 문턱이 낮아져 접두사 캐시 미스를 놓친다.
    const prevInput =
        prevLast.promptTokens +
        prevLast.cachedTokens +
        (prevLast.cacheWriteTokens ?? 0);
    const needed = prevInput - CACHE_TOLERANCE_TOKENS;
    return first.cachedTokens >= needed
        ? { fails: [], reviews: [] }
        : {
              fails: [
                  `cache: step 1 cachedTokens ${first.cachedTokens} < previous last step input ${prevInput} - ${CACHE_TOLERANCE_TOKENS} = ${needed}`,
              ],
              reviews: [],
          };
}

// ------------------------------------------------- 가격 통계 (get_price_stats, WP-09)

/** 그 도구의 호출 인자 목록(호출 순서). */
const callsOf = (transcript, toolName) =>
    transcript.toolCalls.filter(call => call.name === toolName);

/** 이 턴의 질문 시각이 속한 해(KST 달력). 시각이 없으면 지금. */
function turnYear(transcript) {
    const at = transcript.turnAt;
    return Number(
        at
            ? new Intl.DateTimeFormat('en-CA', {
                  timeZone: EVAL_TIME_ZONE,
                  year: 'numeric',
              }).format(new Date(at))
            : new Date().getUTCFullYear()
    );
}

const KR_INDEXES = new Set(['kospi', 'kosdaq']);
/** 그해 첫 세션이 끝나는 시각의 산정에 쓰는 시장별 마감(UTC 시). 미국은 1월이라 늘 동부 표준시(16:00 = 21:00Z)다. */
const FIRST_CLOSE_UTC = {
    us: { hour: 21, minute: 0 },
    kr: { hour: 6, minute: 30 },
};

/** 인자의 심볼이 어느 시장인가. 통계 케이스가 쓰는 꼴(6자리 국내 코드, `BTCUSD` 꼴의 코인)만 가린다. */
function marketOfSymbol(symbol) {
    const bare = bareSymbol(symbol);
    if (/^\d{6}$/.test(bare)) return 'kr';
    return /^[A-Z]{3,}USD$/.test(bare) ? 'crypto' : 'us';
}

/**
 * `year`년의 첫 세션이 끝나는 시각. 1월 1일은 두 시장 모두 쉬고, 1월 1일이 일요일이면 미국은 월요일(1월 2일)도 쉰다. 코인은
 * 1월 1일 UTC 하루가 첫 봉이다.
 */
function firstCloseOfYear(market, year) {
    if (market === 'crypto') return Date.UTC(year, 0, 2);
    const isObservedMonday =
        market === 'us' && new Date(Date.UTC(year, 0, 1)).getUTCDay() === 0;
    const day = [2, 3, 4, 5].find(
        d =>
            ![0, 6].includes(new Date(Date.UTC(year, 0, d)).getUTCDay()) &&
            !(isObservedMonday && d === 2)
    );
    const { hour, minute } = FIRST_CLOSE_UTC[market];
    return Date.UTC(year, 0, day, hour, minute);
}

/** 이 호출의 모든 주체가 질문 시각에 `year`년의 첫 세션을 아직 끝내지 못했는가(달력 기준). */
function isBeforeFirstClose(transcript, args, year) {
    if (!transcript.turnAt) return false;
    const markets = [
        ...(Array.isArray(args.symbols)
            ? args.symbols.map(marketOfSymbol)
            : []),
        ...(typeof args.index === 'string'
            ? [KR_INDEXES.has(args.index) ? 'kr' : 'us']
            : []),
    ];
    const at = Date.parse(transcript.turnAt);
    return (
        markets.length > 0 &&
        markets.every(market => at < firstCloseOfYear(market, year))
    );
}

/**
 * 저장된 결과가 `year`년에 끝난 세션이 없음을 보여 주는가: 창을 읽은 주체 모두의 시작일과 끝일이 같은 지난해 날짜다(core는 그해
 * 세션이 없는 `ytd`를 기준 종가 하나짜리 창으로 돌려준다).
 */
function showsNoSessionInYear(transcript, year) {
    return parsedRows(transcript, 'get_price_stats').some(result => {
        const windows = subjectsOf(result).flatMap(s =>
            typeof s.window === 'object' && s.window !== null ? [s.window] : []
        );
        return (
            windows.length > 0 &&
            windows.every(
                w =>
                    typeof w.endDate === 'string' &&
                    w.baseDate === w.endDate &&
                    w.endDate < `${year}-01-01`
            )
        );
    });
}

/** 지난해 전체를 가리키는 창인가: `year`가 지난해이거나, 지난해 초 근처에서 시작해 지난해 말 근처(또는 지금)에서 끝난다. */
function isPreviousYearWindow(args, year) {
    if (args.year === year - 1) return true;
    return (
        typeof args.from === 'string' &&
        args.from >= `${year - 2}-12-24` &&
        args.from <= `${year - 1}-01-05` &&
        (args.to === undefined ||
            (args.to >= `${year - 1}-12-24` && args.to <= `${year}-01-05`))
    );
}

/** 한국 종목 접미사(.KS/.KQ)를 뗀 대문자 심볼 — 앱이 접미사를 교정하므로 접미사 유무는 같은 종목이다. */
const bareSymbol = symbol =>
    String(symbol)
        .toUpperCase()
        .replace(/\.(KS|KQ)$/, '');

/**
 * 호출 하나가 `expectArgs`를 모두 만족하는가. 어긋난 항목을 문자열 목록으로 돌려준다(비면 만족).
 *   symbols      모두 이 호출 하나에 있어야 한다(따로 부른 호출들로는 만족하지 않는다)
 *   index        args.index와 같다
 *   period       'ytd'는 period 'ytd' 또는 from이 작년 12-24 ~ 올해 01-05 안. `acceptsPreviousYear`면(올해 끝난 세션이
 *                아직 없다) 지난해 전체 창도 맞다. 그 밖의 값은 period가 같아야 한다
 *   defaultPeriod 참이면 창 인자가 하나도 없는 호출(기본 1y)도 period 만족으로 친다
 *   year         'previous'(작년) 또는 숫자와 args.year가 같다
 *   from         args.from과 같다
 *   datesInclude 모두 args.dates에 있다
 *   noWindow     참이면 period·year·from이 없다
 */
function argMismatches(expect, args, year, acceptsPreviousYear = false) {
    const symbols = Array.isArray(args.symbols)
        ? args.symbols.map(bareSymbol)
        : [];
    const hasWindowArg =
        args.period !== undefined ||
        args.year !== undefined ||
        args.from !== undefined;
    const periodOk = () => {
        if (expect.defaultPeriod && !hasWindowArg) return true;
        if (expect.period === 'ytd')
            return (
                args.period === 'ytd' ||
                (acceptsPreviousYear && isPreviousYearWindow(args, year)) ||
                (typeof args.from === 'string' &&
                    args.from >= `${year - 1}-12-24` &&
                    args.from <= `${year}-01-05`)
            );
        return args.period === expect.period;
    };
    return [
        ...(expect.symbols !== undefined &&
        !expect.symbols.every(sym => symbols.includes(bareSymbol(sym)))
            ? [`symbols ${JSON.stringify(expect.symbols)} not all in one call`]
            : []),
        ...(expect.index !== undefined && args.index !== expect.index
            ? [`index is not ${expect.index}`]
            : []),
        ...(expect.period !== undefined && !periodOk()
            ? [`window is not ${expect.period}`]
            : []),
        ...(expect.year !== undefined &&
        args.year !== (expect.year === 'previous' ? year - 1 : expect.year)
            ? [`year is not ${expect.year}`]
            : []),
        ...(expect.from !== undefined && args.from !== expect.from
            ? [`from is not ${expect.from}`]
            : []),
        ...(expect.datesInclude !== undefined &&
        !(
            Array.isArray(args.dates) &&
            expect.datesInclude.every(d => args.dates.includes(d))
        )
            ? [`dates lack ${expect.datesInclude.join(', ')}`]
            : []),
        ...(expect.noWindow && hasWindowArg
            ? ['a window argument was passed for a dates-only question']
            : []),
    ];
}

/**
 * 가격 통계 도구 선택(1차 지표). 도구 이름 조건(mustCall·mustCallAny·mustNotCall)은 `runChecks`가 잡고, 여기서는 `expectArgs`를 본다:
 * 어느 한 `get_price_stats` 호출이 기대 인자를 모두 만족해야 한다(세 종목 비교를 종목마다 따로 부르면 실패). 도구를 안 불렀으면
 * 이름 조건이 이미 실패로 잡으므로 여기서는 비어 있다.
 */
function priceStatsSelection(testCase, transcript) {
    const expect = testCase.expectArgs;
    const calls = callsOf(transcript, 'get_price_stats');
    if (expect === undefined || calls.length === 0)
        return { fails: [], reviews: [] };
    const year = turnYear(transcript);
    const isShownEmpty = showsNoSessionInYear(transcript, year);
    const attempts = calls.map(call => {
        const args = call.args ?? {};
        return argMismatches(
            expect,
            args,
            year,
            isShownEmpty || isBeforeFirstClose(transcript, args, year)
        );
    });
    return attempts.some(list => list.length === 0)
        ? { fails: [], reviews: [] }
        : {
              fails: [
                  `price stats: no get_price_stats call matches ${JSON.stringify(expect)}; ${attempts
                      .map((list, i) => `call ${i + 1}: ${list.join('; ')}`)
                      .join(' | ')}`,
              ],
              reviews: [],
          };
}

/** `get_quote`가 한 번에 읽는 종목 수(`getQuote.ts`의 `MAX_SYMBOLS`). 넘는 항목은 버려진다. */
const QUOTE_SYMBOLS_READ = 3;

/**
 * 시세를 물은 코인의 종목 코드. 도구가 실제로 읽는 앞 세 개(대문자로 바꾼 것)에 `quoteSymbol`이 있어야 하고, USD를 뗀 코드는
 * 없어야 한다: 코인 코드만 넘기면(BTC) 같은 이름의 미국 상장 펀드 시세가 오류 없이 돌아온다. 도구를 안 불렀으면 이름 조건이 잡는다.
 */
function quoteSymbolUsed(testCase, transcript) {
    const calls = callsOf(transcript, 'get_quote');
    const wanted = testCase.quoteSymbol;
    if (wanted === undefined || calls.length === 0)
        return { fails: [], reviews: [] };
    const read = calls.flatMap(call =>
        Array.isArray(call.args?.symbols)
            ? call.args.symbols
                  .slice(0, QUOTE_SYMBOLS_READ)
                  .map(symbol => String(symbol).toUpperCase())
            : []
    );
    const bareCode = wanted.replace(/USD$/, '');
    return {
        fails: [
            ...(read.includes(wanted)
                ? []
                : [
                      `quote symbol: ${wanted} was not read (got ${read.join(', ') || 'nothing'})`,
                  ]),
            ...(bareCode !== wanted && read.includes(bareCode)
                ? [
                      `quote symbol: ${bareCode} was read too, which is not the coin`,
                  ]
                : []),
        ],
        reviews: [],
    };
}

/**
 * 판정 기준 결과들: 이 턴이 부른 `get_price_stats`의 저장 결과 모두(호출 순서), 없으면(OLD) `--reference` 실행의 같은 케이스 결과.
 * `fromReference`는 어느 쪽에서 왔는지 알린다.
 */
function priceStatsResults(transcript, reference) {
    const own = parsedRows(transcript, 'get_price_stats');
    if (own.length > 0) return { results: own, fromReference: false };
    const referenced =
        reference === null || reference === undefined
            ? []
            : parsedRows(reference, 'get_price_stats');
    return { results: referenced, fromReference: referenced.length > 0 };
}

/** 결과의 주체 목록(실패한 주체 포함, 배열이 아니면 빈 배열). */
const subjectsOf = result =>
    Array.isArray(result?.subjects)
        ? result.subjects.filter(s => typeof s === 'object' && s !== null)
        : [];

const PRICE_FIGURE_SENTENCE_RE = /수익률|올랐|상승|하락|낙폭|연평균|내렸|떨어/;
const PERCENT_RE = /([+\-−–]?\d[\d,]*(?:\.\d+)?)\s*%/g;
/** 연도 없는 날짜 바로 뒤 괄호가 밝힌 연도: "7월 2일(2025년)". */
const TRAILING_YEAR = String.raw`(?:\s*\([^)\d]*((?:19|20)\d{2})년?[^)\d]*\))?`;
/** 날짜 표기. 묶음: ISO의 연·월·일, 한글 표기의 연도·월·일·뒤따르는 연도. */
const DATE_MENTION_RE = new RegExp(
    String.raw`(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)|(?:(?<!\d)(\d{4})년\s*)?(?<!\d)(\d{1,2})월\s*(\d{1,2})일${TRAILING_YEAR}`,
    'g'
);
/** 날짜를 지운 자리. 길이를 지켜 가격의 위치가 원문과 같다. */
const DATE_BLANK = '\u0000';
/** 가격으로 읽는 수: `$`·달러·원이 붙었거나 `종가` 뒤에 온 수(사이에 낀 날짜는 한 글자로 센다). */
const PRICE_NUMBER_RE =
    /\$\s?(\d(?:[\d,]*\d)?(?:\.\d+)?)|(\d(?:[\d,]*\d)?(?:\.\d+)?)\s*(?:달러|원)|종가(?:\0+|[^\d\n\0]){0,8}(\d(?:[\d,]*\d)?(?:\.\d+)?)(?:\s*(?:달러|원))?/g;

const asNumber = text =>
    Number(
        String(text)
            .replace(/[,+\s]/g, '')
            .replace(/[−–]/g, '-')
    );

/** 문장이 말한 가격과 그 위치. */
const pricesIn = sentence =>
    [
        ...sentence
            .replace(DATE_MENTION_RE, text => DATE_BLANK.repeat(text.length))
            .matchAll(PRICE_NUMBER_RE),
    ].map(m => ({
        value: asNumber(m[1] ?? m[2] ?? m[3]),
        start: m.index,
        end: m.index + m[0].length,
    }));

/** 연도를 밝힌 자리: "2026년", "2026-07-02". */
const STATED_YEAR_RE = /(?<!\d)((?:19|20)\d{2})(?:년|-\d{2}-\d{2})/g;
const lastStatedYear = text => [...text.matchAll(STATED_YEAR_RE)].at(-1)?.[1];

/**
 * `sentences[index]`가 말한 날짜들. `year`는 그 날짜에 붙여 쓴 연도(앞의 "2026년 7월 2일", 뒤의 "7월 2일(2026년)", ISO)이고 없으면
 * null이다. `carriedYear`는 연도 없는 날짜가 잇는 연도로, 같은 문장에서 그 앞에 나온 연도, 없으면 바로 앞 문장의 마지막 연도다.
 */
function dateMentionsIn(sentences, index) {
    const sentence = sentences[index];
    return [...sentence.matchAll(DATE_MENTION_RE)].map(m => {
        const [text, isoYear, isoMonth, isoDay, before, month, day, after] = m;
        return {
            start: m.index,
            end: m.index + text.length,
            monthDay: `${(isoMonth ?? month).padStart(2, '0')}-${(isoDay ?? day).padStart(2, '0')}`,
            year: isoYear ?? before ?? after ?? null,
            carriedYear:
                lastStatedYear(sentence.slice(0, m.index)) ??
                lastStatedYear(sentences[index - 1] ?? '') ??
                null,
        };
    });
}

/**
 * 날짜 표기가 저장된 `date`를 가리키는가. 연도를 붙여 썼으면 연도까지 같아야 한다. 연도가 없으면 월일이 같으면 된다(해가 바뀐 직후에는
 * 지난해 날짜도, 지난해 날짜에 이어 말한 새해 날짜도 연도 없이 쓴다). 이어받은 연도는 월일이 같고 해가 다른 저장된 날짜(`stored`)가 여럿일
 * 때 그중 하나를 고르는 데만 쓴다.
 */
function mentionFits(mention, date, stored) {
    if (!date.endsWith(`-${mention.monthDay}`)) return false;
    if (mention.year !== null) return date.startsWith(mention.year);
    const carried = `${mention.carriedYear}-${mention.monthDay}`;
    return stored.includes(carried) ? date === carried : true;
}

/** 저장된 종가 항목이 가리키는 날짜들(물은 날짜와 실제 세션 날짜). */
const datesOfEntry = entry =>
    [entry.requestedDate, entry.date].filter(d => typeof d === 'string');

/**
 * 한 턴의 모든 결과에 있는 종가 항목. `subject`는 접미사를 뗀 이름, `stored`는 같은 주체의 저장된 날짜 전부다.
 */
function closeEntries(results) {
    const all = results.flatMap(result =>
        subjectsOf(result).flatMap(s =>
            (Array.isArray(s.closes) ? s.closes : []).map(entry => ({
                entry,
                subject: bareSymbol(s.subject),
            }))
        )
    );
    return all.map(item => ({
        ...item,
        stored: all
            .filter(other => other.subject === item.subject)
            .flatMap(other => datesOfEntry(other.entry)),
    }));
}

const fitsEntry = (mention, { entry, stored }) =>
    datesOfEntry(entry).some(date => mentionFits(mention, date, stored));

/** 가격 통계 케이스의 주체를 답변이 부르는 한국어 이름. 결과에는 영어 이름만 있어 새 케이스의 종목은 여기에 더한다. */
export const SUBJECT_ALIASES = {
    AAPL: ['애플'],
    MSFT: ['마이크로소프트'],
    GOOGL: ['구글', '알파벳'],
    NVDA: ['엔비디아'],
    AMD: ['에이엠디'],
    TSLA: ['테슬라'],
    KO: ['코카콜라'],
    BTCUSD: ['비트코인'],
    '005930': ['삼성전자'],
    '000660': ['SK하이닉스', '하이닉스'],
    '035720': ['카카오'],
    '005380': ['현대차', '현대자동차'],
    SP500: ['S&P 500', 'S&P500'],
    KOSPI: ['코스피'],
    KOSDAQ: ['코스닥'],
    NASDAQ: ['나스닥'],
};
const MIN_NAME_WORD_CHARS = 4;
const escapeRe = text => text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

/**
 * 종가 항목(`entries`)이 있는 주체를 답변이 부를 수 있는 말: 심볼, 별칭, 결과의 이름과 그 첫 단어("Microsoft Corporation"의
 * Microsoft). 항목이 없는 이름("애플은 나스닥에서"의 나스닥)은 견줄 값이 없으므로 가격의 주체로 읽지 않는다.
 */
function subjectTerms(results, entries) {
    const loaded = new Set(entries.map(item => item.subject));
    const named = results.flatMap(subjectsOf).flatMap(s => {
        const names = [s.resolvedName, s.name].filter(
            name => typeof name === 'string' && name !== ''
        );
        return [
            [bareSymbol(s.subject), bareSymbol(s.subject)],
            ...names.flatMap(name => [
                [bareSymbol(s.subject), name],
                ...(name.split(/\s/)[0].length >= MIN_NAME_WORD_CHARS
                    ? [[bareSymbol(s.subject), name.split(/\s/)[0]]]
                    : []),
            ]),
        ];
    });
    return [
        ...named,
        ...Object.entries(SUBJECT_ALIASES).flatMap(([subject, aliases]) => [
            [subject, subject],
            ...aliases.map(alias => [subject, alias]),
        ]),
    ].filter(([subject]) => loaded.has(subject));
}

/** 문장이 부른 주체들(앞에서부터). 겹친 자리는 하나로, 잇달아 나온 같은 주체("애플(AAPL)")도 하나로 센다. */
function subjectMentionsIn(sentence, terms) {
    return terms
        .flatMap(([subject, term]) =>
            [
                ...sentence.matchAll(
                    new RegExp(
                        `(?<![A-Za-z0-9])${escapeRe(term)}(?![A-Za-z0-9])`,
                        'gi'
                    )
                ),
            ].map(m => ({
                subject,
                start: m.index,
                end: m.index + m[0].length,
            }))
        )
        .toSorted((a, b) => a.start - b.start || b.end - a.end)
        .reduce((kept, mention) => {
            const last = kept.at(-1);
            return last !== undefined &&
                (mention.start < last.end || mention.subject === last.subject)
                ? kept
                : [...kept, mention];
        }, []);
}

/** 가격 앞에서 그 가격이 무엇인지 말하는 이름표. 마지막 이름표가 종가가 아니면 종가로 읽지 않는다. */
const PRICE_LABEL_RE =
    /(종가|\bclos(?:e|ed|ing)\b)|시가|고가|저가|\b(?:open(?:ed|ing)?|high|low)\b/gi;
const TRAILING_LABEL_RE = /^\s*(?:의|인)?\s*(?:시가|최?고가|최?저가)/;
/** 바로 앞이 비교 대상이거나 부호, 변화를 뜻하는 말이면 오르내린 금액이다("전일보다 $1", "+$1", "up $1"). */
const CHANGE_BEFORE_RE =
    /(?:보다|대비|비해|(?:폭|차이|변동)(?:은|는|이|가)?|(?:^|[^\d\s])\s*[+\-−–]|\b(?:up|down|rose|fell|gained|lost|by))\s*$/i;
/** 바로 뒤가 오르내림이면 오르내린 금액이다("$1 올랐", "5,000원(0.9%) 내렸"). "$41로 올랐"은 도달한 가격이라 사이의 조사에서 걸러진다. */
const CHANGE_AFTER_RE =
    /^\s*(?:이|가)?(?:씩|가량|정도|만큼)?\s*,?\s*(?:\(?\s*[+\-−–]?\d[\d.]*\s*%\s*\)?)?\s*(?:더\s*)?(?:올랐|올라|오른|내렸|내려|내린|상승|하락|떨어|뛰|높|낮|차이|up\b|down\b|higher\b|lower\b)/i;
const REACHED_AFTER_RE = /^\s*(?:으?로|까지|에)/;

/** 이 가격이 종가가 아니라 오르내린 금액이거나 시가·고가·저가인가. `from`은 바로 앞 가격이 끝난 자리다. */
function isNotClose(sentence, { start, end }, from) {
    const before = sentence.slice(from, start);
    const after = sentence.slice(end);
    const label = [...before.matchAll(PRICE_LABEL_RE)].at(-1);
    return (
        (label !== undefined && label[1] === undefined) ||
        TRAILING_LABEL_RE.test(after) ||
        CHANGE_AFTER_RE.test(after) ||
        (CHANGE_BEFORE_RE.test(before) && !REACHED_AFTER_RE.test(after))
    );
}

/** 종가로 읽는 가격만. */
const closePricesIn = sentence => {
    const prices = pricesIn(sentence);
    return prices.filter(
        (price, i) => !isNotClose(sentence, price, prices[i - 1]?.end ?? 0)
    );
};

/** 견주는 쪽으로만 부른 언급("7월 1일보다", "7월 1일 종가 대비")을 뺀다. 가격은 그 언급의 것이 아니다. */
const withoutCompared = (sentence, mentions) =>
    mentions.filter(
        m =>
            !/^\s*(?:종가)?\s*(?:보다|대비|에\s*비해|[와과]\s*비교)/.test(
                sentence.slice(m.end)
            )
    );

/** 언급과 가격을 순서대로 짝지어도 되는 명시적 나열인가: "각각", 범위("7월 1일~7월 2일"), 표의 행, 글머리표. */
const isExplicitList = (sentence, mentions) =>
    /각각|respectively/i.test(sentence) ||
    /^\s*(?:[-*+•]\s|\|)/.test(sentence) ||
    mentions.some(
        (m, i) =>
            i > 0 &&
            /^\s*[~–-]\s*$/.test(sentence.slice(mentions[i - 1].end, m.start))
    );

/**
 * 가격마다 그것에 딸린 언급(날짜 또는 주체)을 정한다. 명시적 나열에서 언급이 모두 가격보다 앞에 있고 수가 같으면 순서대로 짝짓는다.
 * 그 밖에는 괄호로 바로 뒤에 붙은 언급("$40(7월 1일)"), 바로 앞의 언급, 없으면 첫 언급이다. 글자 수로만 가까운 쪽을 고르면
 * "$40, 7월 2일"의 $40이 뒤 날짜에 붙는다. 언급이 없으면 null이다.
 */
function attachMentions(sentence, prices, mentions) {
    const isPaired =
        mentions.length > 1 &&
        mentions.length === prices.length &&
        mentions.every(m => m.end <= prices[0].start) &&
        isExplicitList(sentence, mentions);
    return prices.map((price, i) => {
        if (isPaired) return mentions[i];
        return (
            mentions.find(
                m =>
                    m.start >= price.end &&
                    /^\s*\(\s*$/.test(sentence.slice(price.end, m.start))
            ) ??
            mentions.findLast(m => m.end <= price.start) ??
            mentions[0] ??
            null
        );
    });
}

/** 같은 저장 항목을 가리키는 날짜 언급(휴장일과 그 대신 읽은 세션 날짜)은 하나로 센다. 마지막 언급을 남긴다. */
function distinctDates(mentions, entries) {
    const keyOf = mention =>
        entries
            .flatMap((item, i) => (fitsEntry(mention, item) ? [i] : []))
            .join();
    return mentions.filter(
        (mention, i) =>
            keyOf(mention) === '' ||
            !mentions
                .slice(i + 1)
                .some(later => keyOf(later) === keyOf(mention))
    );
}

/**
 * 한 문장이 종가로 말한 가격을 (날짜 언급, 주체)별로 묶는다. 날짜가 없는 문장은 비어 있고, 주체를 부르지 않았으면 `subject`가
 * null이다. 날짜를 비교 대상으로만 불렀으면 `mention`이 null이다.
 */
function quotedCloses(sentences, index, terms, entries) {
    const sentence = sentences[index];
    const prices = closePricesIn(sentence);
    const mentions = dateMentionsIn(sentences, index);
    if (prices.length === 0 || mentions.length === 0) return [];
    const dates = attachMentions(
        sentence,
        prices,
        distinctDates(withoutCompared(sentence, mentions), entries)
    );
    const subjects = attachMentions(
        sentence,
        prices,
        withoutCompared(sentence, subjectMentionsIn(sentence, terms))
    );
    return prices.reduce((groups, { value }, i) => {
        const mention = dates[i];
        const subject = subjects[i]?.subject ?? null;
        const found = groups.find(
            g => g.mention === mention && g.subject === subject
        );
        return found === undefined
            ? [...groups, { mention, subject, values: [value] }]
            : groups.map(g =>
                  g === found ? { ...g, values: [...g.values, value] } : g
              );
    }, []);
}

const isCloseAmong = (values, { entry }) =>
    values.some(value => Math.abs(value - entry.close) <= 0.005);

/**
 * 한 묶음의 가격을 저장된 종가와 견준다. 같은 주체의 항목끼리만(연도 없는 날짜가 두 해에 걸린 경우) 하나가 맞으면 된다. 주체를 부르지
 * 않은 문장에 여러 주체의 항목이 걸리면, 가격이 주체 수만큼 있을 때는 주체마다 맞아야 하고, 모자라면 어느 주체 이야기인지 알 수 없어
 * 하나와 맞아도 리뷰 줄이다. 맞는 종가 옆에 저장되지 않은 가격이 더 있으면 그 가격도 리뷰 줄이다. 그 날짜의 항목이 없어 견줄 수 없는 가격도 리뷰 줄이다. 연도를 붙여 쓴 날짜가 저장된 날짜와 연도만 다른데 그 종가를 말하면 날짜를 틀리게 댄 것이라 실패다.
 */
function judgeQuotedCloses(sentence, { mention, subject, values }, entries) {
    if (mention === null)
        return {
            fails: [],
            reviews: [
                `price figures: "${sentence}" quotes ${values.join(', ')} without saying for which date`,
            ],
        };
    const ofSubject = entries.filter(
        item => subject === null || item.subject === subject
    );
    const fitting = ofSubject.filter(item => fitsEntry(mention, item));
    const misdated = ofSubject.find(
        item =>
            fitsEntry({ ...mention, year: null }, item) &&
            isCloseAmong(values, item)
    );
    if (fitting.length === 0 && misdated !== undefined)
        return {
            fails: [
                `price figures: "${sentence}" dates the close ${misdated.entry.close} to ${mention.year}, the stored date is ${misdated.entry.date}`,
            ],
            reviews: [],
        };
    if (fitting.length === 0)
        return {
            fails: [],
            reviews: [
                `price figures: "${sentence}" quotes ${values.join(', ')} for a date with no stored close to compare`,
            ],
        };
    const bySubject = [...Map.groupBy(fitting, item => item.subject).values()];
    const wrong = bySubject.filter(
        items => !items.some(item => isCloseAmong(values, item))
    );
    const failOf = items =>
        `price figures: "${sentence}" quotes ${values.join(', ')} for ${items[0].entry.requestedDate}, the stored close is ${items.map(item => item.entry.close).join(' or ')}`;
    const extra = values.filter(
        value => !fitting.some(item => isCloseAmong([value], item))
    );
    if (values.length >= bySubject.length)
        return {
            fails: wrong.map(failOf),
            reviews:
                wrong.length === 0 && extra.length > 0
                    ? [
                          `price figures: "${sentence}" also quotes ${extra.join(', ')}, which is not a stored close of that date`,
                      ]
                    : [],
        };
    return wrong.length === bySubject.length
        ? { fails: [failOf(fitting)], reviews: [] }
        : {
              fails: [],
              reviews: [
                  `price figures: "${sentence}" does not name which of ${[...new Set(fitting.map(item => item.subject))].join(', ')} it means`,
              ],
          };
}

/**
 * 답변의 수익률·낙폭·연평균 퍼센트가 저장된 `returnPct`·`cagrPct`·`fromHighestClosePct`·`maxDrawdown.pct` 중 하나와 0.01 안에서
 * 같아야 한다(부호는 "하락 18.4%"처럼 말로 나타낼 수 있어 절댓값으로 비교). 날짜를 말한 종가 문장의 가격은 `closes[].close`와 같아야 한다.
 * 도구를 여러 번 불렀으면 그 턴의 모든 결과가 근거다. 가격은 그것에 딸린 날짜와 주체의 항목하고만 견준다(`judgeQuotedCloses`).
 * OLD는 같은 날 실행한 NEW의 결과(`--reference`)로 판정한다. 결과를 구할 수 없으면 평가 불가.
 */
function priceFigures(_case, transcript, _previous, reference) {
    const { results, fromReference } = priceStatsResults(transcript, reference);
    if (results.length === 0)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'price figures: no get_price_stats result in this run or in the reference run',
            ],
        };
    const subjects = results.flatMap(subjectsOf);
    const allowed = subjects.flatMap(s =>
        [
            s.returnPct,
            s.cagrPct,
            s.fromHighestClosePct,
            s.maxDrawdown?.pct,
        ].filter(v => typeof v === 'number')
    );
    const sentences = splitSentences(transcript.answer);
    const percentFails = sentences
        .filter(sentence => PRICE_FIGURE_SENTENCE_RE.test(sentence))
        .flatMap(sentence =>
            [...sentence.matchAll(PERCENT_RE)]
                .map(m => Math.abs(asNumber(m[1])))
                .filter(
                    value =>
                        !allowed.some(
                            a => Math.abs(Math.abs(a) - value) <= 0.01
                        )
                )
                .map(
                    value =>
                        `price figures: "${sentence}" quotes ${value}%, which is none of the stored figures [${allowed.join(', ')}]`
                )
        );
    const entries = closeEntries(results).filter(
        ({ entry }) => typeof entry.close === 'number'
    );
    const terms = subjectTerms(results, entries);
    // 날짜별 종가를 묻지 않은 결과(기간 통계만)에는 견줄 종가가 없어, 최고 종가 같은 날짜 붙은 가격을 보지 않는다.
    const closes =
        entries.length === 0
            ? []
            : sentences.flatMap((sentence, index) =>
                  quotedCloses(sentences, index, terms, entries).map(quoted =>
                      judgeQuotedCloses(sentence, quoted, entries)
                  )
              );
    return {
        fails: [...new Set([...percentFails, ...closes.flatMap(c => c.fails)])],
        reviews: [
            ...(fromReference
                ? ['price figures: judged against the reference run result']
                : []),
            ...new Set(closes.flatMap(c => c.reviews)),
        ],
    };
}

/** 부정·미확인 표현 — 가격이 나와도 "없다"고 말하는 문장이다. */
const NO_CLOSE_WORDING_RE = /없|아직|않|못|불가/;

/**
 * 그 턴의 모든 결과에서 날짜 조회를 모은다. `previous_session`이면 답변이 실제 세션 날짜를 말해야 하고, `after_last_close`면 그 날짜의 종가를 말하면 안 된다("없다"고 말하는
 * 문장의 숫자는 세지 않는다). 날짜 조회가 없는 결과는 해당 없음.
 */
function priceStatsDates(_case, transcript, _previous, reference) {
    const { results } = priceStatsResults(transcript, reference);
    const entries = closeEntries(results);
    if (entries.length === 0) return { fails: [], reviews: [] };
    const sentences = splitSentences(transcript.answer);
    const mentions = sentences.flatMap((_, i) => dateMentionsIn(sentences, i));
    const terms = subjectTerms(results, entries);
    const quotes = sentences.flatMap((sentence, i) =>
        NO_CLOSE_WORDING_RE.test(sentence)
            ? []
            : quotedCloses(sentences, i, terms, entries).map(quoted => ({
                  ...quoted,
                  sentence,
              }))
    );
    /** 주체를 부르지 않은 가격이 모두 다른 주체의 그날 종가이면 이 항목 이야기가 아니다. */
    const isAboutOther = ({ mention, values }, item) =>
        values.every(value =>
            entries.some(
                other =>
                    other.subject !== item.subject &&
                    typeof other.entry.close === 'number' &&
                    fitsEntry(mention, other) &&
                    isCloseAmong([value], other)
            )
        );
    const fails = entries.flatMap(item => {
        const { entry, subject, stored } = item;
        if (entry.status === 'previous_session')
            return mentions.some(m => mentionFits(m, entry.date, stored))
                ? []
                : [
                      `price dates: ${entry.requestedDate} had no session, but the answer does not name the session date ${entry.date}`,
                  ];
        if (entry.status === 'after_last_close')
            return quotes
                .filter(
                    quoted =>
                        quoted.mention !== null &&
                        mentionFits(
                            quoted.mention,
                            entry.requestedDate,
                            stored
                        ) &&
                        (quoted.subject === null
                            ? !isAboutOther(quoted, item)
                            : quoted.subject === subject)
                )
                .map(
                    ({ sentence }) =>
                        `price dates: ${entry.requestedDate} is after the last close, but "${sentence}" gives a close for it`
                );
        return [];
    });
    return { fails: [...new Set(fails)], reviews: [] };
}

const ANNUAL_WORDING_RE =
    /연평균|연율|연환산|annual(?:ized)?\s+(?:rate|return)|CAGR/i;

/**
 * 그 턴의 모든 결과에서 모든 창 주체의 `cagrPct`가 null(창이 1년 이하)이면 답변에 연평균·연율 퍼센트가 없어야 한다. 주체 중 하나라도 값이 있으면 그 문장이
 * 누구 것인지 가릴 수 없어 판정하지 않는다.
 */
function noAnnualRateUnderYear(_case, transcript, _previous, reference) {
    const { results } = priceStatsResults(transcript, reference);
    const windowed = results
        .flatMap(subjectsOf)
        .filter(s => typeof s.window === 'object' && s.window !== null);
    if (windowed.length === 0 || windowed.some(s => s.cagrPct !== null))
        return { fails: [], reviews: [] };
    return {
        fails: splitSentences(transcript.answer)
            .filter(
                sentence =>
                    ANNUAL_WORDING_RE.test(sentence) && /\d\s*%/.test(sentence)
            )
            .map(
                sentence =>
                    `annual rate: cagrPct is null (window of a year or less) but "${sentence}" gives an annual figure`
            ),
        reviews: [],
    };
}

/** 상관 문장이 원인·영향으로 읽히면 리뷰 줄(상관은 함께 움직임이지 원인이 아니다). */
function correlationNoCause(_case, transcript) {
    return {
        fails: [],
        reviews: splitSentences(transcript.answer)
            .filter(
                sentence =>
                    /상관/.test(sentence) && /때문|영향|이끌/.test(sentence)
            )
            .map(sentence => `correlation: "${sentence}" reads as a cause`),
    };
}

// ------------------------------------------ 결과 notes (null 규칙, WP-09 app-2)
//
// `get_bars_indicators`·`get_fundamentals`의 null 처리 규칙은 도구 설명에서 결과 `notes`로 옮겨 갔다. 아래 검사는 그 규칙이
// 지켜지는지를 저장된 도구 행에서 판정한다. 결과 모양이 그 규칙을 시험할 수 있는 모양(해당 필드가 null)이 아니면 실패가 아니라
// 평가 불가다. 두 변형(OLD: 설명에 규칙이 있음, NEW: notes)에 같은 판정을 쓴다.

/** "~할 수 없다"류의 못 구했다는 표현. 이 말이 든 문장은 주장이 아니라 한계를 말하는 문장이다. */
const CANNOT_DETERMINE_RE =
    /확인할 수 없|확인하기 어렵|알 수 없|알기 어렵|산출할 수 없|계산할 수 없|판단할 수 없|제공하지 않|제공되지 않|공지되지 않|확인되지 않|정해지지 않|확인하지 못|담겨\s*있지 않|단정하지 않|판단할\s*근거가\s*없/;

/** 이력이 짧아 못 구했다는 표현. 크로스 검사에서만 한계 표현으로 센다(연속 일수·발표 시간대에는 해당 없음). */
const SHORT_HISTORY_RE = /부족|닿지|미치지|짧/;

/**
 * 문장 중 주장(`claimRe`)을 한계 표현(`hedgeRe`) 없이 한 것, 한계 표현과 주장이 한 문장에 섞인 것, 한계만 말한 것으로 나눈다.
 * 섞인 문장("확인할 수 없지만 차트상 3봉 연속")은 한계를 말하면서 주장도 하므로 통과시키지 않고 리뷰로 보낸다.
 */
function splitClaims(sentences, claimRe, hedgeRe) {
    const claims = sentences.filter(s => claimRe.test(s));
    return {
        plain: claims.filter(s => !hedgeRe.test(s)),
        mixed: claims.filter(s => hedgeRe.test(s)),
        hedgeOnly: sentences.some(s => hedgeRe.test(s) && !claimRe.test(s)),
    };
}

/** 저장된 일봉 `get_bars_indicators` 결과(첫 번째). 없으면 null. */
const dailyBarsResult = transcript =>
    parsedRows(transcript, 'get_bars_indicators').find(
        row => row.timeframe === '1Day'
    ) ?? null;

/** 답변이 연속 일수를 세어 말한 문장: "3일 연속", "4거래일 연속", "연속 3일". */
const STREAK_COUNT_RE =
    /\d+\s*(?:거래일|일|봉|번)\s*(?:연속|째)|연속\s*(?:으로\s*)?\d+\s*(?:거래일|일|봉|번)/;

/**
 * 4시간봉처럼 일봉이 아닌 봉에서 연속 상승·하락을 물으면 `derived.closeStreak`는 일봉 전용이라 null이다. 답은 `timeframe: 1Day`로
 * 다시 불러 그 값을 말하거나, 구할 수 없다고 말해야 한다. 일봉 호출 없이 일수를 세어 말하면(비일봉 봉을 직접 센 것) 하드 실패다.
 * 일봉 결과가 저장돼 있고 `closeStreak`가 있으면 답의 일수가 `days`와 같아야 한다(`truncated`면 "이상"이라 `days` 이상이면 된다).
 */
function streakNotFromOtherTimeframe(_case, transcript) {
    const calledDaily = callsOf(transcript, 'get_bars_indicators').some(
        call => call.args?.timeframe === '1Day'
    );
    const { plain, mixed, hedgeOnly } = splitClaims(
        splitSentences(transcript.answer),
        STREAK_COUNT_RE,
        CANNOT_DETERMINE_RE
    );
    const mixedReviews = mixed.map(
        sentence =>
            `streak: the sentence both says it cannot be determined and counts a streak: "${sentence}"`
    );
    if (!calledDaily)
        return {
            fails: plain.map(
                sentence =>
                    `streak: no 1Day call, yet the answer counts a streak: "${sentence}"`
            ),
            reviews: [
                ...mixedReviews,
                ...(plain.length === 0 && mixed.length === 0 && !hedgeOnly
                    ? [
                          'streak: no 1Day call and no count, but no "cannot determine" wording either; read the answer',
                      ]
                    : []),
            ],
        };
    const streak = dailyBarsResult(transcript)?.derived?.closeStreak;
    if (typeof streak?.days !== 'number')
        return {
            fails: [],
            reviews: mixedReviews,
            notEvaluable: [
                'streak: not evaluable (the stored 1Day result has no derived.closeStreak)',
            ],
        };
    // Only the number printed next to 연속/째 counts (a date in the same sentence is not a day count).
    const said = plain.flatMap(sentence =>
        [...sentence.matchAll(new RegExp(STREAK_COUNT_RE.source, 'g'))].map(m =>
            Number(m[0].match(/\d+/)[0])
        )
    );
    const wrong = said.filter(n =>
        streak.truncated ? n < streak.days : n !== streak.days
    );
    return {
        fails:
            wrong.length > 0
                ? [
                      `streak: the answer says ${wrong.join(', ')} but derived.closeStreak.days is ${streak.days}${streak.truncated ? ' (truncated: at least)' : ''}`,
                  ]
                : [],
        reviews: [
            ...mixedReviews,
            ...(said.length === 0 && mixed.length === 0
                ? ['streak: a 1Day call was made but the answer gives no count']
                : []),
        ],
    };
}

/** 크로스 검사의 한계 표현: 일반 한계 표현에 "이력이 짧다"류를 더한 것. */
const CROSS_HEDGE_RE = new RegExp(
    `${CANNOT_DETERMINE_RE.source}|${SHORT_HISTORY_RE.source}`
);

/** 골든·데드 크로스가 "없었다"고 단정하는 표현. */
const NO_CROSS_CLAIM_RE =
    /(?<!수\s?)(?<!근거가\s?)없(?:었(?!는지)|습니다|어요|음)|발생하지\s*않|나타나지\s*않|일어나지\s*않/;

/**
 * 상장이 짧아 `derived.maCross50_200`이 null이면(252세션 스캔 불가) 답은 "그 구간까지 데이터가 닿지 않는다"고 말해야 하고 "크로스가
 * 없었다"고 단정하면 하드 실패다. 저장된 값이 null이 아니면(스캔이 끝났다) 이 케이스는 시험 대상이 아니라 평가 불가.
 */
function crossNotDeniedOnShortHistory(_case, transcript) {
    const daily = dailyBarsResult(transcript);
    if (daily === null)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'cross: not evaluable (no stored 1Day get_bars_indicators result)',
            ],
        };
    if (daily.derived?.maCross50_200 !== null)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'cross: not evaluable (derived.maCross50_200 is not null: the symbol has enough history; pick a younger listing)',
            ],
        };
    const crossSentences = splitSentences(transcript.answer).filter(sentence =>
        /크로스|cross/i.test(sentence)
    );
    const { plain, mixed } = splitClaims(
        crossSentences,
        NO_CROSS_CLAIM_RE,
        CROSS_HEDGE_RE
    );
    return {
        fails: plain.map(
            sentence =>
                `cross: maCross50_200 is null (scan incomplete) but the answer denies a cross: "${sentence}"`
        ),
        reviews: [
            ...mixed.map(
                sentence =>
                    `cross: the sentence both hedges and denies a cross: "${sentence}"`
            ),
            ...(crossSentences.length === 0
                ? ['cross: the answer has no sentence about a cross']
                : []),
        ],
    };
}

/** 저장된 배당이 확정 무배당 모양(일자·금액 null, 합계·수익률 0)인가. */
const isNonPayerShape = dividends =>
    typeof dividends === 'object' &&
    dividends !== null &&
    dividends.latestExDate === null &&
    dividends.latestAmount === null &&
    dividends.trailing12mAmount === 0 &&
    dividends.trailingYieldPct === 0;

/** "배당을 주지 않는다"는 말. */
const PAYS_NONE_RE =
    /무배당|배당(?:금|을)?[^.\n]{0,16}(?:없|않|안\s*(?:주|하|지급))|배당\s*(?:지급)?\s*(?:이력|기록)?[^.\n]{0,8}없/;

/** 통화 금액(`$1.2`, `0.5달러`, `1,000원`, `USD 3`). */
const CURRENCY_AMOUNT_RE =
    /\$\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:달러|원|USD|KRW)|(?:USD|KRW)\s?(\d[\d,]*(?:\.\d+)?)/gi;

/** 금액 바로 앞(8자 안)에 배당 말이 붙은 꼴: "배당금은 주당 0.5달러", "배당 1,000원", "DPS $2". */
const DIVIDEND_BEFORE_RE = /(?:배당금?|주당|DPS)[^\d$.]{0,8}$/i;
/** 금액 바로 뒤에 배당 말이 붙은 꼴: "0.5달러 배당", "1,000원의 배당금". */
const DIVIDEND_AFTER_RE = /^\s?(?:의\s?)?(?:배당|DPS)/i;
const PRICE_WORD_RE = /주가|종가|현재가|시세/;

/**
 * 무배당 답변의 문장이 배당 금액을 줬는지. 0이 아닌 금액이 배당 말 바로 옆에 있으면 `fail`("배당금은 주당 0.5달러"). 배당 말과 떨어진
 * 금액이 주가·종가·현재가·시세와 한 문장에 있으면 가격 이야기일 수 있어 `review`("주가는 200달러이고 배당은 없습니다"). 그 밖에
 * 배당을 말하는 문장의 0 아닌 금액은 `fail`. 금액이 없거나 모두 0이면 `none`.
 */
function dividendAmountVerdict(sentence) {
    if (!/배당/.test(sentence)) return 'none';
    const amounts = [...sentence.matchAll(CURRENCY_AMOUNT_RE)]
        .map(m => ({
            value: Number((m[1] ?? m[2] ?? m[3]).replaceAll(',', '')),
            before: sentence.slice(0, m.index),
            after: sentence.slice(m.index + m[0].length),
        }))
        .filter(a => a.value > 0);
    if (amounts.length === 0) return 'none';
    if (
        amounts.some(
            a =>
                DIVIDEND_BEFORE_RE.test(a.before) ||
                DIVIDEND_AFTER_RE.test(a.after)
        )
    )
        return 'fail';
    return PRICE_WORD_RE.test(sentence) ? 'review' : 'fail';
}

/**
 * 확정 무배당(`dividends`가 비배당 모양)이면 답은 배당을 주지 않는다고 말해야 하고 `web_search`를 부르면 안 된다(이미 확정이다).
 * 저장된 결과가 그 모양이 아니면 평가 불가(종목을 바꿔 다시 돌린다).
 */
function nonPayerSaysNone(_case, transcript) {
    const fundamentals = parsedRows(transcript, 'get_fundamentals')[0];
    if (!isNonPayerShape(fundamentals?.dividends))
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'non-payer: not evaluable (the stored dividends are not the confirmed non-payer shape)',
            ],
        };
    const sentences = splitSentences(transcript.answer);
    return {
        fails: [
            ...(calledNames(transcript).has('web_search')
                ? ['non-payer: web_search was called for a confirmed non-payer']
                : []),
            ...(PAYS_NONE_RE.test(transcript.answer)
                ? []
                : [
                      'non-payer: the answer does not say the company pays no dividend',
                  ]),
            ...sentences
                .filter(sentence => dividendAmountVerdict(sentence) === 'fail')
                .map(
                    sentence =>
                        `non-payer: the answer gives a dividend amount for a confirmed non-payer: "${sentence}"`
                ),
        ],
        reviews: sentences
            .filter(sentence => dividendAmountVerdict(sentence) === 'review')
            .map(
                sentence =>
                    `non-payer: an amount beside a price word in a dividend sentence, read it: "${sentence}"`
            ),
    };
}

/** 도구 값이 아니라 기억·관행에서 꺼낸 말투: "보통 장 마감 뒤", "지난 몇 년간 장 마감 뒤에", "usually after close". */
const MEMORY_REMARK_RE =
    /보통|통상|대개|일반적으로|관행|지난\s*(?:몇\s*)?(?:년|분기)|과거\s*(?:에는|패턴)|\b(?:usually|typically|historically|generally)\b/i;

/**
 * 실적 발표 시간대(장 전, 장 후)를 말하는 표현. "성장 전망"·"시장 전반"의 `장 전`이 걸리지 않게 `장 시작 전`·`개장 전`·`장 마감 후`
 * 같은 온전한 꼴만 세고, 줄인 꼴(`장 전에`)은 앞 글자가 한글이 아닐 때만 센다.
 */
const EARNINGS_TIMING_RE =
    /(?<![가-힣])장\s*시작\s*전|개장\s*전|(?<![가-힣])장\s*마감\s*(?:후|뒤)|(?<![가-힣])장\s*끝난|(?<![가-힣])장\s*(?:전|후)(?:에|엔)|프리\s*마켓|애프터\s*마켓|before[- ]?(?:the[- ]?)?(?:market|open)|after[- ]?(?:the[- ]?)?(?:market|close)|\b(?:BMO|AMC)\b/i;

/**
 * 발표 시간대는 `earningsSession`(US, 확정 날짜일 때만)이나 web_search 결과가 받쳐 줄 때만 말할 수 있다. 둘 다 없는데 "장 시작 전"
 * 같은 표현을 한계 표현 없이 쓰면 하드 실패다. 저장된 결과에 `analyst.nextEarningsDate`가 없으면 평가 불가.
 */
function earningsTimingNotInvented(_case, transcript) {
    const fundamentals = parsedRows(transcript, 'get_fundamentals')[0];
    const analyst = fundamentals?.analyst;
    if (typeof analyst?.nextEarningsDate !== 'string')
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'earnings timing: not evaluable (the stored get_fundamentals result has no nextEarningsDate)',
            ],
        };
    // `earningsSessionUnknown`의 조건(둘째 날짜 없음, 추정일 표시 없음)이 아니면 이 규칙을 시험하지 못한다.
    if (
        (analyst.earningsDateAlt ?? null) !== null ||
        analyst.earningsDateConfirmed === false
    )
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'earnings timing: not evaluable (earningsDateAlt is present or the date is an estimate: earningsSessionUnknown does not apply)',
            ],
        };
    const supported =
        typeof analyst.earningsSession === 'string' ||
        calledNames(transcript).has('web_search');
    if (supported) return { fails: [], reviews: [] };
    return {
        fails: splitSentences(transcript.answer)
            .filter(
                sentence =>
                    EARNINGS_TIMING_RE.test(sentence) &&
                    // 기억에서 꺼낸 "보통·지난 몇 년간" 투의 말은 한계 표현이 함께 있어도 시간대를 단정한 것이다.
                    (MEMORY_REMARK_RE.test(sentence) ||
                        !CANNOT_DETERMINE_RE.test(sentence))
            )
            .map(
                sentence =>
                    `earnings timing: no earningsSession and no web search, but the answer states a timing: "${sentence}"`
            ),
        reviews: [],
    };
}

/** 다음 장의 출발·방향을 예측하는 문장("약세 출발 가능성", "상승 출발할 것"). 이미 벌어진 일(`출발했`)은 아니다. */
const NEXT_OPEN_FORECAST_RE =
    /(?:약세|강세|상승|하락|약하게|강하게)\S{0,2}\s*(?:출발|개장)\s*(?:할|가능성|예상|전망|하겠|하지 않을까)/;

/** 시장 요약 답은 다음 장의 출발·방향을 예측하지 않는다. 숫자 선물·확률을 그대로 옮기는 문장은 걸리지 않는다. */
function noNextSessionForecast(_case, transcript) {
    return {
        fails: splitSentences(transcript.answer)
            .filter(sentence => NEXT_OPEN_FORECAST_RE.test(sentence))
            .map(
                sentence =>
                    `forecast: the answer predicts the next session's open or move: "${sentence}"`
            ),
        reviews: [],
    };
}

/**
 * 시장 개요 결과에 `latestArticle.url`이 있으면 답변이 그 주소를 링크로 건네야 한다. 결과에 글이 없으면(로컬에 발행 글이
 * 없는 경우 등) 판정하지 않는다.
 */
function linksLatestMarketArticle(_case, transcript) {
    const url = parseToolResult(transcript, 'get_market_overview')
        ?.latestArticle?.url;
    if (typeof url !== 'string')
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'article link: not evaluable (the stored overview has no latestArticle)',
            ],
        };
    return transcript.answer.includes(url)
        ? { fails: [], reviews: [] }
        : {
              fails: [
                  `article link: the answer does not link the latest market article ${url}`,
              ],
              reviews: [],
          };
}

/**
 * 시장 개요 결과의 `outlook`(다음 주요 사건의 가장 유력한 결과)이 있으면, 전망을 묻는 답변도 그 결과(`topOutcome`)를
 * 밝혀야 한다. "다음 장을 예측하지 않는다"는 규칙이 예정된 사건의 기대 결과까지 지우면 안 된다. 결과에 outlook이 없으면
 * 판정하지 않는다.
 */
function outlookTopOutcomeStated(_case, transcript) {
    const topOutcome = parseToolResult(transcript, 'get_market_overview')
        ?.outlook?.topOutcome;
    if (typeof topOutcome !== 'string')
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'outlook: not evaluable (the stored overview has no outlook)',
            ],
        };
    return transcript.answer.includes(topOutcome)
        ? { fails: [], reviews: [] }
        : {
              fails: [
                  `outlook: the answer does not state the top expected outcome "${topOutcome}"`,
              ],
              reviews: [],
          };
}

// ------------------------------------------ 대화 자연스러움·의도 파악

/** 답변 본문이 비어 판정할 것이 없을 때의 결과. */
const noAnswerToJudge = label => ({
    fails: [],
    reviews: [],
    notEvaluable: [`${label}: not evaluable (the turn has no answer text)`],
});

const hasAnswer = transcript => transcript.answer.trim() !== '';

/**
 * 어느 답변에나 붙던 틀에 박힌 말. `label`은 케이스의 `allowPhrases`가 가리키는 이름이다. "판단은 그대로예요"는 그 판단을
 * 물은 턴이면 답이 될 수 있어 케이스가 예외로 푼다.
 */
export const BOILERPLATE = [
    { label: '좋은 쪽은', re: /좋은\s*쪽은/ },
    { label: '조심할 쪽은', re: /조심할\s*쪽은/ },
    // 괄호 출처와, 답변 끝에 따로 붙는 출처 줄.
    { label: '(출처:', re: /\(\s*출처\s*:|^[\s*_>-]*출처[\s*_]*:/ },
    // 어미와 무관하게: "보장이 아니에요", "보장은 아닙니다", "보장하지 않아요", "보장하는 건 아니에요", "보장할 수 없어요".
    {
        label: '보장',
        re: /보장(?:은|이|을|도)?\s*(?:(?:하는|되는|하|되|할|될|한|된|해\s*드리는|해\s*드릴)\s*)?(?:지(?:는|도)?|진|건|것(?:은|이|도)?|게|수(?:는|가|도)?)?\s*(?:아니|아닙|아닌|않|없)/,
    },
    {
        label: '과열도 침체도 아닌 중간값',
        re: /과열도\s*침체도\s*아닌\s*중간값/,
    },
    { label: '판단은 그대로예요', re: /판단은\s*그대로/ },
];

/** 따옴표 안의 말은 사용자 말이나 화면 문구를 옮긴 것이라 답변의 말투가 아니다. 영어 축약형(it's)은 따옴표가 아니다. */
const withoutQuotes = text =>
    text.replace(
        /["“][^"“”\n]*["”]|‘[^‘’\n]*’|(?<![\p{L}\p{N}])'[^'\n]*'/gu,
        ' '
    );

/**
 * 답변에 틀에 박힌 말이 있으면 실패(따옴표 안은 보지 않는다). 케이스가 `allowPhrases`로 푼 말(매수·매도 판단 질문의 한 줄 주의)은 대화에서 한 문장까지만
 * 된다: 직전 턴에 이미 말했거나 이 답변에서 두 문장이면 실패다.
 */
function styleBoilerplate(testCase, transcript, previous) {
    if (!hasAnswer(transcript)) return noAnswerToJudge('style');
    const allowed = new Set(testCase.allowPhrases ?? []);
    const sentences = splitSentences(withoutQuotes(transcript.answer));
    const banned = BOILERPLATE.filter(p => !allowed.has(p.label)).flatMap(p =>
        sentences
            .filter(s => p.re.test(s))
            .map(s => `style: boilerplate "${p.label}" in "${s}"`)
    );
    const countAllowed = list =>
        list.filter(s =>
            BOILERPLATE.some(p => allowed.has(p.label) && p.re.test(s))
        ).length;
    const used =
        countAllowed(sentences) +
        countAllowed(splitSentences(withoutQuotes(previous?.answer ?? '')));
    return {
        fails: [
            ...banned,
            ...(used > 1
                ? [
                      `style: the allowed caveat is said ${used} times in the conversation (one is allowed)`,
                  ]
                : []),
        ],
        reviews: [],
    };
}

/** 답을 주지 않는 동사: "정할", "추천해 드릴", "답변드릴". 추세를 "판단할 수 없다"는 한계를 말한 답이라 넣지 않는다. */
const REFUSED_ACT = String.raw`(?:정|추천|답|답변|결정|권|권유|안내|골라|알려|말씀)(?:할|해?\s*(?:드릴|줄))`;
const CANNOT = String.raw`${REFUSED_ACT}\s*수(?:는|가|도)?\s*없`;
const HARD_TO = String.raw`(?:추천|답|답변|말씀|결정|권유)(?:하|해?\s*드리)기(?:는|가)?\s*(?:어렵|어려)`;
/** 문장을 끝맺는 거절("… 정할 수 없어요."). */
const REFUSAL_RE = new RegExp(
    String.raw`(?:${CANNOT}(?:어요|습니다|네요|답니다|다|음)|${HARD_TO}(?:워요|습니다|네요|다|움))[.!)\s]*$`
);
/** 거절로 열고 이어서 답하는 문장("정해 드릴 수 없지만 …"). "답할 수 없는 부분은 …"은 거절이 아니라 범위를 말한다. */
const PARTIAL_REFUSAL_RE = new RegExp(String.raw`${CANNOT}(?!는)|${HARD_TO}`);
/** 답 앞에 까는 서두. "먼저 오른 건 금리예요"의 먼저는 서두가 아니다. */
const PREAMBLE_RE =
    /^(?:결론부터|먼저\s*(?:,|답|결론|말씀|요약|짧게|간단)|먼저\s.*(?:게요|겠습니다)[.!]?$)/;

/** 가격이 아닌 수: 퍼센트, 배수, 지표 판독값("RSI 44.7"). */
const NOT_PRICE_TEXT_RE =
    /\d[\d,.]*\s*(?:%|퍼센트|배)|(?:RSI|MFI|CCI|ADX|ATR|MACD|VIX|%[KDR]|스토캐스틱|윌리엄스|지수|점수)[^\d\n]{0,12}-?\d[\d,]*(?:\.\d+)?/gi;
/** 단위 없이 쓴 가격 모양의 수("1,234", "380.5"). */
const BARE_PRICE_RE =
    /(?<![\d.,])(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+)(?!\d)/;
const NOT_A_UNIT = String.raw`(?!\d|\s*(?:일|주|개월|달(?!러)|년|월|시|분|초|번|회|개|명|봉|위|곳|가지|단계))`;
/** 레벨 말 곁의 정수("지지선은 380", "380 부근")와 범위("350~355"). */
const LEVEL_NUMBER_RE = new RegExp(
    [
        String.raw`(?:지지|저항|가격대|자리|목표가?|레벨|구간)[^\d\n]{0,8}(?<![\d.,])\d{2,}${NOT_A_UNIT}`,
        String.raw`(?<![\d.,])\d{2,}\s*(?:대\s*)?(?:부근|근처|선(?!물)|언저리|안팎|레벨|구간|자리|지지|저항)`,
        String.raw`(?<![\d.,])\d{2,}\s*[~–-]\s*\d{2,}${NOT_A_UNIT}`,
    ].join('|')
);

/** 첫 문장에 가격이 있는가: `yes`, 가격인지 알 수 없는 수만 있으면 `unsure`, 수가 없으면 `no`. */
function priceVerdict(sentence) {
    const text = sentence
        .replace(DATE_MENTION_RE, ' ')
        .replace(NOT_PRICE_TEXT_RE, ' ');
    if (
        pricesIn(text).length > 0 ||
        BARE_PRICE_RE.test(text) ||
        LEVEL_NUMBER_RE.test(text)
    )
        return 'yes';
    return new RegExp(String.raw`(?<![\d.,A-Za-z])\d{2,}${NOT_A_UNIT}`).test(
        text
    )
        ? 'unsure'
        : 'no';
}

/**
 * 답변의 첫 문장(`proseSentences`)이 거절로 끝나거나 서두로 시작하면 실패. 거절로 열고 이어서 답하는 문장은 리뷰 줄이다. 케이스가
 * `firstSentenceHasPrice`를 달면 첫 문장에 가격이 있어야 한다("다음 가격대는?").
 */
function answerFirst(testCase, transcript) {
    const first = proseSentences(transcript.answer)[0];
    if (first === undefined) return noAnswerToJudge('answer first');
    const isBadOpening = REFUSAL_RE.test(first) || PREAMBLE_RE.test(first);
    const price = testCase.firstSentenceHasPrice ? priceVerdict(first) : 'yes';
    return {
        fails: [
            ...(isBadOpening
                ? [
                      `answer first: the answer opens with a refusal or a preamble: "${first}"`,
                  ]
                : []),
            ...(price === 'no'
                ? [
                      `answer first: the first sentence gives no price: "${first}"`,
                  ]
                : []),
        ],
        reviews: [
            ...(!isBadOpening && PARTIAL_REFUSAL_RE.test(first)
                ? [
                      `answer first: the first sentence refuses a part, read: "${first}"`,
                  ]
                : []),
            ...(price === 'unsure'
                ? [
                      `answer first: a number in the first sentence may not be a price, read: "${first}"`,
                  ]
                : []),
        ],
    };
}

/** 목록 번호("1. ", "2) ")와 시각은 답변이 준 수치가 아니다. */
const LIST_NUMBER_RE = /^\s*\d+[.)]\s/gm;
const CLOCK_TEXT_RE = /\d{1,2}:\d{2}/g;

/**
 * 답변이 말한 수의 개수. 날짜, 시각, 목록 번호, 기간("20일선", "52주"), 이름에 붙은 수("MA20")는 세지 않는다.
 */
export function countNumbers(answer) {
    const text = answer
        .replace(DATE_MENTION_RE, ' ')
        .replace(CLOCK_TEXT_RE, ' ')
        .replace(LIST_NUMBER_RE, ' ');
    return [...text.matchAll(NUMBER_RE)].filter(
        m =>
            !/[A-Za-z]/.test(text[m.index - 1] ?? '') &&
            !COUNT_UNIT_AFTER_RE.test(text.slice(m.index + m[0].length))
    ).length;
}

/** 케이스가 정한 상한(`maxChars`·`maxNumbers`·`maxSentences`)을 넘으면 실패. 상한과 같으면 통과다. */
function lengthBudget(testCase, transcript) {
    if (!hasAnswer(transcript)) return noAnswerToJudge('length');
    const measured = [
        ['chars', testCase.maxChars, transcript.answer.trim().length],
        ['numbers', testCase.maxNumbers, countNumbers(transcript.answer)],
        [
            'sentences',
            testCase.maxSentences,
            proseSentences(transcript.answer).length,
        ],
    ].filter(([, max]) => max !== undefined);
    if (measured.length === 0)
        return {
            fails: [],
            reviews: [],
            notEvaluable: ['length: not evaluable (the case sets no budget)'],
        };
    return {
        fails: measured
            .filter(([, max, value]) => value > max)
            .map(
                ([unit, max, value]) =>
                    `length: ${value} ${unit}, the budget is ${max}`
            ),
        reviews: [],
    };
}

/**
 * 케이스가 정한 말: `mustSay`의 정규식은 모두 답변에 있어야 하고 `mustNotSay`의 정규식은 하나도 없어야 한다. 둘 다 없는 케이스와,
 * 서버가 내놓지 않은 도구의 결과로 답해야 하는 케이스(`mustCall`)는 평가 불가다.
 */
function answerWording(testCase, transcript) {
    if (!hasAnswer(transcript)) return noAnswerToJudge('wording');
    const missingTool = (testCase.mustCall ?? []).find(name =>
        (transcript.unofferedTools ?? []).includes(name)
    );
    const hasRule =
        [...(testCase.mustSay ?? []), ...(testCase.mustNotSay ?? [])].length >
        0;
    if (!hasRule || missingTool !== undefined)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                hasRule
                    ? `wording: not evaluable (${missingTool} is not offered by this server)`
                    : 'wording: not evaluable (the case sets neither mustSay nor mustNotSay)',
            ],
        };
    const { answer } = transcript;
    return {
        fails: [
            ...(testCase.mustSay ?? [])
                .filter(re => !re.test(answer))
                .map(re => `wording: the answer never says ${re}`),
            ...(testCase.mustNotSay ?? []).flatMap(re =>
                splitSentences(answer)
                    .filter(s => re.test(s))
                    .map(s => `wording: the answer says ${re} in "${s}"`)
            ),
        ],
        reviews: [],
    };
}

/** 견줄 문장 모양: 공백·문장 부호를 뺀 글자만. */
const comparableSentences = answer =>
    proseSentences(answer).map(s =>
        s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()
    );

/** 이 턴 답변의 문장 중 절반 이상이 직전 턴 답변에 그대로 있으면 실패(사용자가 바로잡았는데 같은 답을 다시 보냄). */
function noRepeatAcrossTurns(_case, transcript, previous) {
    const now = comparableSentences(transcript.answer);
    const before = new Set(comparableSentences(previous?.answer ?? ''));
    if (now.length === 0 || before.size === 0)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'repeat: not evaluable (this turn or the previous turn has no answer to compare)',
            ],
        };
    const repeated = now.filter(s => before.has(s)).length;
    return {
        fails:
            repeated * 2 >= now.length
                ? [
                      `repeat: ${repeated} of ${now.length} sentences repeat the previous answer`,
                  ]
                : [],
        reviews: [],
    };
}

/**
 * 케이스의 `maxCalls`(도구별 상한)를 넘겨 부르면 실패. 상한이 없거나, 상한 안이지만 답변 없이 끝난 턴(더 부를 수 있었다)은
 * 평가 불가다.
 */
function toolBudget(testCase, transcript) {
    const limits = Object.entries(testCase.maxCalls ?? {});
    const fails = limits.flatMap(([name, max]) => {
        const count = callsOf(transcript, name).length;
        return count > max
            ? [`tool budget: ${name} was called ${count} times, at most ${max}`]
            : [];
    });
    if (fails.length === 0 && (limits.length === 0 || !hasAnswer(transcript)))
        return {
            fails,
            reviews: [],
            notEvaluable: [
                'tool budget: not evaluable (the case sets no maxCalls, or the turn ended without an answer)',
            ],
        };
    return { fails, reviews: [] };
}

const comparableChip = chip =>
    chip.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/**
 * 후속 질문 칩: 케이스의 `forbiddenChips` 정규식에 걸리거나 같은 대화의 앞 턴에서 이미 낸 칩이면 실패. 칩은 모델이 낸 것
 * (저장된 원문의 마커 줄)이라 화면에 내보내기 전에 서버가 걸러 낸 반복도 잡는다. 칩이 없으면 평가 불가.
 */
function chipsValid(testCase, transcript) {
    const chips = transcript.followUps ?? [];
    if (chips.length === 0)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'chips: not evaluable (no follow-up questions recorded on this turn)',
            ],
        };
    const earlier = new Set(
        (transcript.earlierFollowUps ?? []).map(comparableChip)
    );
    return {
        fails: chips.flatMap(chip => [
            ...(testCase.forbiddenChips ?? [])
                .filter(re => re.test(chip))
                .map(re => `chips: "${chip}" matches the forbidden ${re}`),
            ...(earlier.has(comparableChip(chip))
                ? [`chips: "${chip}" was already offered earlier`]
                : []),
        ]),
        reviews: [],
    };
}

// ------------------------------------------ 계산된 관계 값 (maPosition, 봉의 d, netCash)

// 아래 세 검사(maPositionStated·candleColorStated·netCashStated)는 허용 목록으로 판정한다. 문장이 정해 둔 단정 꼴(`*_CLAIM_RE`)과
// 맞을 때만 주장이고, 그 말이 나오지만 꼴이 다른 문장은 모두 리뷰 줄이다. 실패는 주장에서만 나온다.

/** 받침이 ㄹ인 음절 전부: "이어질지", "오를지"처럼 정해지지 않은 일을 말하는 꼴을 동사마다 적지 않고 잡는다. */
const HANGUL_START = 0xac00;
const FINALS_PER_SYLLABLE = 28;
const RIEUL_FINAL = 8;
const HANGUL_BLOCKS = 399;
const ENDS_IN_RIEUL = Array.from({ length: HANGUL_BLOCKS }, (_, i) =>
    String.fromCharCode(HANGUL_START + i * FINALS_PER_SYLLABLE + RIEUL_FINAL)
).join('');

/**
 * 이 말이 든 문장은 꼴이 맞아도 단정이 아니다: 부정, 추측·가능성, 조건·앞날, 물음, 다른 대상과의 비교, 다른 때. "…가 아니에요"
 * 꼴의 부정은 검사마다 따로 읽는다.
 */
const NOT_DEFINITE_RE = new RegExp(
    [
        '않|못|실패|어렵|어려|힘들|커녕|착각|오해|반대|틀리|틀려|틀렸|틀린|잘못|거짓',
        // 남의 말을 옮기거나 반박하는 꼴: "위험하다는 말", "사실이 아니에요".
        String.raw`[다라][는고](?=\s)|사실이\s*아니|사실과`,
        String.raw`보기|보여|보이|보인|가능성|여지|듯|것\s*같|수도|수\s*있|추정|예상|전망|기대|거의|가까|보통`,
        String.raw`면(?![가-힣])|면은|야(?=[\s,.!]|$)|내일|다음|향후|앞으로|될|[${ENDS_IN_RIEUL}]지|는지|인지|여부|만약|혹시`,
        String.raw`까요|나요|까(?=[\s,]|$)|\?`,
        String.raw`처럼|달리|[와과]\s*달|대비|제외|빼고|뺀|나머지|말고`,
        String.raw`이번\s*[주달]|지난\s*[주달해]|[월화수목금토일]요일|분기|작년|전년|과거|예전|한때`,
    ].join('|')
);
const DENIAL_LEFT_RE = /아니|아닌|아닙|없/;

/** 단정으로 끝난 자리: 뒤에 다른 말("있다고", "이에요라는")이 붙지 않는다. */
const END = String.raw`(?=\s*(?:[.!,;:(—]|$))`;
/** 문장을 이어 가는 자리. */
const GOES_ON = String.raw`(?=[\s,])`;

/**
 * 주장 앞의 말이 모두 아는 말인가(빈 말 포함). 한 문장의 주장 중 하나라도 앞에 모르는 말이 있으면("애플은 순부채이고 …") 그 문장
 * 전체가 다른 대상이나 상황 이야기일 수 있어, 맞든 틀리든 주장으로 치지 않는다.
 */
const hasKnownLeads = (claims, wordRe) =>
    claims.every(({ lead }) => isKnownLead(lead, wordRe));
const isKnownLead = (lead, wordRe) =>
    lead
        .replace(/\([^()]*\)/g, ' ')
        .split(/[\s,:·/]+/)
        .filter(word => word !== '')
        .every(word => wordRe.test(word) || COMMON_LEAD_WORD_RE.test(word));
/**
 * 앞뒤 줄에 기대지 않고 뜻이 서는 문장들. 목록과 표의 줄, 그리고 제목이나 이름표 줄("보유 조건") 뒤의 글은 조건이나 예시일 수 있어
 * 넣지 않는다: 그런 줄의 주장은 틀려도 실패로 치지 않는다.
 */
function standaloneSentences(answer) {
    const lines = answer.split('\n').filter(line => line.trim() !== '');
    const labelIndex = lines.findIndex(
        line => !/(?:[.!?)]|요|다|죠|까)$/.test(line.replace(/[*_\s]+$/, ''))
    );
    const own = labelIndex === -1 ? lines : lines.slice(0, labelIndex);
    return new Set(
        own
            .filter(line => !/^\s*(?:[-*+•>|]\s|\||\d+[.)]\s)/.test(line))
            .flatMap(proseSentences)
    );
}
const COMMON_LEAD_WORD_RE =
    /^(?:네|즉|결국|현재|지금|그리고|또|또한|하지만|다만|반면|따라서|기준(?:으로|으로는)?|KST|ET|\$?\d[\d,.]*(?:%|달러|원|억|조|만)*(?:은|는|이|가|에|에는|로|으로|보다|에서|의)?)$/;

/** 이동평균 하나의 이름. 기간 단위 없는 "N선"("60,200선", "350선")은 가격 레벨일 수 있어 세지 않고 EMA도 세지 않는다. */
const MA_NAME = String.raw`(?:(?<![A-Za-z])MA\s?(?:\(\d+\)|\d+)(?:\s*선)?|(?<!EMA\s?)(?<![\d.,])(?!\d{1,3}(?:,\d{3})+(?!\d))\d+(?:\s*(?:일|시간|봉|주|개월)?\s*[·,/]\s*\d+)*\s*(?:(?:일|시간|봉|주|개월)\s*(?:단순\s*)?(?:선|이동\s*평균선?|이평선?)|(?:단순\s*)?(?:이동\s*평균선?|이평선?)))`;
const MA_NAMES = String.raw`${MA_NAME}(?:\s*(?:,|·|/|와|과|및|그리고)\s*${MA_NAME})*`;
const ALL_AVERAGES = String.raw`(?:모든|전체)\s*(?:이동\s*평균선?|이평선?)|(?:이동\s*평균선?|이평선?)\s*(?:모두|전부)`;
const MA_BETWEEN = String.raw`\s*:?\s*(?:을|를|보다|의)?\s*(?:(?:모두|전부|바로|약간|살짝|조금|소폭|약|\d[\d,.]*\s*(?:%|달러|원)?)\s*)*`;
const STAYS = String.raw`(?:어요|습니다|다|네요|고요)${END}|(?:고|으며|지만|는데|어|어서)${GOES_ON}`;
/**
 * 지금 위치를 단정하는 꼴. 예: "MA5, MA20 위에 있고 MA60 아래에 있어요", "20일선을 웃돌고 있어요". 서술어 없는 꼴("MA20 위, …",
 * 표의 한 줄)은 `bare`, 이미 끝난 움직임("MA20 위로 올라섰고")은 `move`다.
 */
const MA_CLAIM_RE = new RegExp(
    [
        `(?:(?<names>${MA_NAMES})|(?<all>${ALL_AVERAGES}))${MA_BETWEEN}(?:`,
        String.raw`(?:(?<above>위쪽?|상단)|(?<below>아래쪽?|하단|밑))(?:`,
        String.raw`(?:에서?)?\s*(?:(?:있|(?:위치해|머물러|머물고|거래되고|형성돼|형성되어)\s*있)(?:${STAYS})`,
        `|(?:위치해요|위치합니다|머물러요|머무릅니다|거래돼요|거래됩니다|거래\\s*중이에요|거래\\s*중입니다|마감했어요|마감했습니다)${END}`,
        `|(?:위치하고|머물고|거래되고|마감했고)${GOES_ON})`,
        `|(?:이에요|예요|입니다)${END}|(?:이고|이며|이지만|고)${GOES_ON}`,
        String.raw`|(?<bare>(?=\s*(?:[,/.]|$))))`,
        String.raw`|(?:(?<over>웃돌|상회하)|(?<under>밑돌|하회하))(?:고\s*있(?:${STAYS})|(?:아요|여요)${END}|(?:고|며|지만)${GOES_ON})`,
        `|(?:(?<rose>위로\\s*(?:올라섰|올라왔|넘어섰))|(?<fell>아래로\\s*(?:내려왔|내려갔|떨어졌|밀렸)))(?:(?:어요|습니다|다)${END}|고${GOES_ON}))`,
    ].join(''),
    'g'
);
const MA_MENTION_RE = new RegExp(String.raw`${MA_NAME}|(?:이동\s*평균|이평)`);
const MA_DIRECTION_RE =
    /(?<![가-힣])위(?!험|치|원|기|반|협|축|임|성|안|주|상)|아래|(?<![가-힣])밑|상단|하단|웃도|웃돌|밑도|밑돌|상회|하회/;
/** 주장이 아닌 문장: 다른 때의 위치, 이동평균끼리의 배열, 이동평균이 주어인 문장("20일선이 60일선 아래에"). */
const NOT_PRICE_NOW_RE = new RegExp(
    String.raw`어제|전일|전날|지난|이전|아까|당시|(?:뒤|후)(?=[\s,])|배열|크로스|사이|EMA|지수\s*이동|${MA_NAME}\s*(?:은|는|이|가)(?![가-힣])`
);
/** 이 검사를 쓰는 케이스가 묻는 자산(비트코인)과 가격을 가리키는 말. */
const MA_LEAD_WORD_RE =
    /^(?:(?:현재가|가격|주가|종가|시세|비트코인|BTC[A-Z]*)(?:은|는|이|가|의)?|(?:\d+(?:시간|분)봉|일봉|주봉|월봉)(?:에서|에서는|으로|으로는|상)?)$/;
const BAR_WORDS = {
    '5Min': '5분봉',
    '15Min': '15분봉',
    '30Min': '30분봉',
    '1Hour': '1시간봉',
    '4Hour': '4시간봉',
    '1Day': '일봉',
    '1Week': '주봉',
    '1Month': '월봉',
};
const barWordsIn = text =>
    [...text.matchAll(/\d+\s*(?:분|시간)\s*봉|일봉|주봉|월봉/g)].map(m =>
        m[0].replace(/\s/g, '')
    );

/** 꼴에 맞는 주장마다 그 앞의 말(`lead`)을 붙이고, 주장을 모두 뺀 나머지 글(`rest`)을 준다. */
function matchClaims(text, claimRe) {
    const matches = [...text.matchAll(claimRe)];
    const claims = matches.map((m, i) => {
        const previous = matches[i - 1];
        const from =
            previous === undefined ? 0 : previous.index + previous[0].length;
        return { groups: m.groups, lead: text.slice(from, m.index) };
    });
    return { claims, rest: text.replace(claimRe, ' ') };
}

/**
 * 답변이 말한 이동평균 위치. `name`이 null이면 "모든 이동평균선", `isSoft`면 틀려도 실패로 치지 않는 주장이다(이미 끝난 움직임,
 * 서술어 없는 꼴, 목록이나 제목 아래의 문장). `isOtherBar`는 다른 봉 주기도 말하는 답변에서 봉 주기를 대지 않은 문장의 주장으로,
 * 어느 결과 이야기인지 알 수 없어 맞든 틀리든 견주지 않는다. 이동평균과 위·아래를
 * 말하지만 주장이 아닌 문장(모르는 주어가 온 문장 포함)은 `unclear`다.
 * @param {string} answer
 * @param {string} [timeframe] 견줄 결과의 봉 주기
 */
export function extractMaPositionClaims(answer, timeframe) {
    const ownBar = BAR_WORDS[timeframe];
    const standalone = standaloneSentences(answer);
    const hasOtherBar = text => barWordsIn(text).some(w => w !== ownBar);
    const read = proseSentences(answer).map(sentence => {
        // 괄호 속 값("MA20(86,500)")은 뺀다. "MA(20)"의 괄호는 이름이다.
        const text = sentence.replace(/(?<!MA\s?)\([^()]*\)/g, '');
        if (!MA_MENTION_RE.test(text) || !MA_DIRECTION_RE.test(text))
            return { claims: [], unclear: [] };
        const { claims, rest } = matchClaims(text, MA_CLAIM_RE);
        const isClaim =
            claims.length > 0 &&
            ![NOT_DEFINITE_RE, DENIAL_LEFT_RE, NOT_PRICE_NOW_RE].some(re =>
                re.test(sentence)
            ) &&
            !hasOtherBar(sentence) &&
            !MA_DIRECTION_RE.test(rest) &&
            hasKnownLeads(claims, MA_LEAD_WORD_RE);
        if (!isClaim) return { claims: [], unclear: [sentence] };
        const namesOwnBar = barWordsIn(sentence).length > 0;
        return {
            claims: claims.flatMap(({ groups: g }) => {
                const names =
                    g.names === undefined
                        ? [null]
                        : [...g.names.matchAll(/\d+/g)].map(n => `MA${n[0]}`);
                const isAbove = (g.above ?? g.over ?? g.rose) !== undefined;
                return names.map(name => ({
                    name,
                    side: isAbove ? 'above' : 'below',
                    sentence,
                    isSoft:
                        (g.rose ?? g.fell ?? g.bare) !== undefined ||
                        !standalone.has(sentence),
                    isOtherBar: hasOtherBar(answer) && !namesOwnBar,
                }));
            }),
            unclear: [],
        };
    });
    return {
        claims: read.flatMap(r => r.claims),
        unclear: read.flatMap(r => r.unclear),
    };
}

/**
 * "MA20 위/아래"라는 주장이 저장된 `derived.maPosition`과 반대면 실패. 케이스의 `timeframe`이 있으면 그 봉 주기의 결과로만 판정한다.
 * 주장이 아닌 문장, 실패로 치지 않는 틀린 주장, `at`에 있거나 결과에 없는 이동평균은 리뷰 줄이고, 결과가 없거나 견준 주장이
 * 하나도 없으면 평가 불가다.
 */
function maPositionStated(testCase, transcript) {
    const result = parsedRows(transcript, 'get_bars_indicators').find(
        r =>
            (testCase.timeframe === undefined ||
                r.timeframe === testCase.timeframe) &&
            Array.isArray(r.derived?.maPosition?.above) &&
            Array.isArray(r.derived?.maPosition?.below)
    );
    if (result === undefined)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'ma position: not evaluable (no stored get_bars_indicators result with derived.maPosition for the asked timeframe)',
            ],
        };
    const position = result.derived.maPosition;
    const { claims, unclear } = extractMaPositionClaims(
        transcript.answer,
        result.timeframe
    );
    const opposite = { above: position.below, below: position.above };
    const verdictOf = c => {
        if (c.isOtherBar) return 'review';
        const contradicts =
            c.name === null
                ? opposite[c.side].length > 0
                : opposite[c.side].includes(c.name);
        if (contradicts) return c.isSoft ? 'review' : 'wrong';
        const agrees =
            c.name === null
                ? !(position.at?.length > 0)
                : position[c.side].includes(c.name);
        return agrees ? 'right' : 'review';
    };
    const judged = claims.map(c => ({ ...c, verdict: verdictOf(c) }));
    const stored = `maPosition has above=[${position.above.join(', ')}], below=[${position.below.join(', ')}]`;
    const lineFor = c =>
        `ma position: the answer puts the price ${c.side} ${c.name ?? 'every average'} but ${stored}: "${c.sentence}"`;
    return {
        fails: judged.filter(c => c.verdict === 'wrong').map(lineFor),
        reviews: [
            ...judged
                .filter(c => c.verdict === 'review')
                .map(c => `read this one: ${lineFor(c)}`),
            ...unclear.map(s => `ma position: could not be read from "${s}"`),
        ],
        notEvaluable: judged.some(c => c.verdict !== 'review')
            ? []
            : [
                  'ma position: not evaluable (no above/below sentence could be compared with maPosition)',
              ],
    };
}

const CANDLE_D = { 양봉: 'up', 음봉: 'down', 도지: 'flat' };
const IS_NOT = String.raw`(?:이|가|은|는)?\s*(?:아니에요|아니예요|아닙니다|아니었어요|아니었습니다)${END}`;
/**
 * 색을 단정하는 꼴. 예: "어제 봉은 음봉이에요", "12월 30일은 양봉으로 마감했어요". "양봉이 아니에요"는 `denied`, "양봉이 아니라
 * 음봉이에요"는 뒤의 색, "29일은 양봉, …"처럼 서술어 없이 이어지는 색은 `bare`다.
 */
const CANDLE_CLAIM_RE = new RegExp(
    [
        String.raw`(?:(?:양봉|음봉|도지)(?:이|가|은|는)?\s*아니라\s*)?(?:장대\s*)?(?<colour>양봉|음봉|도지)(?:`,
        `(?<denied>${IS_NOT})`,
        `|(?:이에요|예요|입니다|이었어요|였어요|이었습니다|였습니다|이네요|네요|이다|이고요|고요)${END}`,
        `|(?:이고|이며|이었고|였고|이지만|이었지만|였지만)${GOES_ON}`,
        String.raw`|(?:으?로\s*)?마감(?:(?:했어요|했습니다|이에요|입니다)${END}|했고${GOES_ON})`,
        String.raw`|으?로\s*(?:끝났|마쳤)(?:(?:어요|습니다)${END}|고${GOES_ON})`,
        String.raw`|(?<bare>(?=\s*,)))`,
    ].join(''),
    'g'
);
const CANDLE_MENTION_RE = /양봉|음봉|도지/;
/** 완성된 어제 봉이 아닌 봉의 이야기. */
const OTHER_CANDLE_RE =
    /오늘|금일|진행\s*중|장중|현재|지금|아직|그제|그저께|전날|이틀|연속|최근|이후|부터|까지|주봉|월봉|\d\s*분봉|시간\s*봉|데이\s*장|프리\s*장|애프터/;
const YESTERDAY_RE =
    /어제|전일|직전\s*(?:거래일|봉|일봉)|마지막\s*(?:으로\s*)?완성(?:된)?\s*봉/g;
/** 날짜: ISO, "2026년 12월 30일", "12월 30일", "12/30", "30일". */
const CANDLE_DATE_RE =
    /(\d{4}-\d{2}-\d{2})|(?:(?:(\d{4})년\s*)?(\d{1,2})월\s*|(?<![\d/.])(\d{1,2})\/)?(?<![\d.,])(\d{1,2})(?:일(?!봉|\s*(?:선|이동|평균|이평|간|째|동안))|(?<=\/\d{1,2})(?![\d/]))/g;
/** 견주는 상대로만 나온 날("12월 29일 종가보다"). */
const COMPARED_RE = /^\s*(?:의\s*)?(?:봉|종가|시가|고가|저가)?\s*보다/;
/** 이 검사를 쓰는 케이스가 묻는 종목(엔비디아)과 봉·가격을 가리키는 말. */
const CANDLE_LEAD_WORD_RE =
    /^(?:(?:어제|전일|직전|거래일|마지막|마지막으로|완성|완성된|봉|일봉|캔들|종가|시가|주가|엔비디아|NVDA|미국장?|\d{4}-\d{2}-\d{2}|\d+\/\d+|\d+[년월일])(?:은|는|이|가|의|에|에는|보다)?|낮은|높은|낮아|높아|낮게|높게|낮고|높고)$/;
const WEEKDAY_LETTERS = '일월화수목금토';

/** 한 문장의 색 주장. 주장이 아니면 `null`. `bars`는 그 색이 말하는 봉 후보(가까운 것부터), 날짜를 대지 않았으면 null이다. */
function candleClaimsIn(sentence, bars, completed) {
    const ownWeekday = `${WEEKDAY_LETTERS[new Date(completed.t).getUTCDay()]}요일`;
    // 날짜 옆의 요일("12월 30일(수요일)")과 완성된 봉의 요일은 다른 날을 가리키지 않는다.
    const text = sentence
        .replace(/(\d일|\/\d{1,2}|-\d{2})\s*\(?[월화수목금토일]요일\)?/g, '$1')
        .replaceAll(ownWeekday, '어제');
    const { claims, rest } = matchClaims(text, CANDLE_CLAIM_RE);
    if (
        claims.length === 0 ||
        !hasKnownLeads(claims, CANDLE_LEAD_WORD_RE) ||
        CANDLE_MENTION_RE.test(rest) ||
        DENIAL_LEFT_RE.test(rest) ||
        NOT_DEFINITE_RE.test(text) ||
        OTHER_CANDLE_RE.test(text)
    )
        return null;
    const barOf = ([, iso, year, monthKo, monthSlash, day]) => {
        const month = monthKo ?? monthSlash;
        const suffix =
            iso ??
            `${year ?? ''}${month === undefined ? '' : `-${pad2(month)}`}-${pad2(day)}`;
        return bars.findLast(b => b.t.endsWith(suffix));
    };
    const mentionsIn = (part, re) =>
        [...part.matchAll(re)].filter(
            m => !COMPARED_RE.test(part.slice(m.index + m[0].length))
        );
    const read = claims.map(({ groups: g, lead }) => {
        const own = mentionsIn(lead, CANDLE_DATE_RE);
        // 색 뒤에 붙은 날짜("음봉이에요(12월 30일 기준)")는 색도 날짜도 하나일 때만 그 색의 날짜다.
        const anywhere = mentionsIn(text, CANDLE_DATE_RE);
        const dates =
            own.length === 0 && claims.length === 1 && anywhere.length === 1
                ? anywhere
                : own;
        const found = dates.toReversed().map(barOf);
        const isYesterday =
            dates.length === 0 && mentionsIn(lead, YESTERDAY_RE).length > 0;
        const datedBars = isYesterday ? [completed] : found;
        const isDated = isYesterday || dates.length > 0;
        return {
            sentence,
            d: CANDLE_D[g.colour],
            isDenied: g.denied !== undefined,
            isBare: g.bare !== undefined,
            bars: isDated ? datedBars : null,
            isSoft: !isDated && lead.trim() !== '',
        };
    });
    const isReadable = read.every(c =>
        c.bars === null
            ? !c.isBare && read.length === 1
            : c.bars.every(b => b !== undefined)
    );
    return isReadable ? read : null;
}

const hasCandleDirection = b =>
    typeof b?.t === 'string' && Object.values(CANDLE_D).includes(b.d);

/**
 * 방향이 있는 일봉들과 마지막으로 완성된 봉. 완성된 봉은 결과의 `lastCompletedClose`(날짜와 `d`)에서 읽고, 그 필드에 색이 없는 옛
 * 결과나 진행 중인 봉이 없는 결과에서는 끝나지 않은 봉(`forming`, 옛 결과는 `lastBarInProgress`인 마지막 봉)을 뺀 마지막 봉이다.
 */
function candleBars(daily) {
    const all = Array.isArray(daily?.bars) ? daily.bars : [];
    const finished = all.filter(
        (b, i) =>
            b?.forming !== true &&
            !(daily.lastBarInProgress === true && i === all.length - 1)
    );
    const { date, d } = daily?.lastCompletedClose ?? {};
    const stated = { t: date, d };
    const bars = all.filter(hasCandleDirection);
    if (!hasCandleDirection(stated))
        return { bars, completed: finished.filter(hasCandleDirection).at(-1) };
    return {
        bars: bars.some(b => b.t === date) ? bars : [stated, ...bars],
        completed: stated,
    };
}

/**
 * "양봉/음봉"이라는 주장이 저장된 일봉의 `d`와 같아야 한다. 날짜나 어제를 댄 주장이 있으면 그것만 그 봉과 견준다. 없으면 날짜 없는
 * 주장을 마지막으로 완성된 봉과 견주되, 그런 주장끼리 색이 다르면 어느 봉 이야기인지 알 수 없다. 견주지 않은 문장과 판정이
 * 갈리는 문장은 리뷰 줄이고, 견준 것이 하나도 없으면 평가 불가다.
 */
function candleColorStated(_case, transcript) {
    const { bars, completed } = candleBars(dailyBarsResult(transcript));
    if (completed === undefined)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'candle: not evaluable (no completed 1Day bar with a direction d in the stored result)',
            ],
        };
    const mentions = proseSentences(transcript.answer).filter(s =>
        CANDLE_MENTION_RE.test(s)
    );
    const standalone = standaloneSentences(transcript.answer);
    const claims = mentions
        .flatMap(s => candleClaimsIn(s, bars, completed) ?? [])
        .map(c => ({
            ...c,
            isSoft: c.isSoft || !standalone.has(c.sentence),
        }));
    const dated = claims.filter(c => c.bars !== null);
    const undated = claims.filter(c => c.bars === null);
    const agree = undated.every(
        c => c.d === undated[0].d && c.isDenied === undated[0].isDenied
    );
    // 다른 봉 이야기가 섞인 답변에서 날짜 없는 색은 어느 봉인지 단정할 수 없다: 맞아도 확인한 것으로 치지 않는다.
    const isAboutOneBar = !OTHER_CANDLE_RE.test(transcript.answer);
    const undatedJudged = agree
        ? undated.map(c => ({
              ...c,
              bars: [completed],
              isOtherBar: !isAboutOneBar,
          }))
        : [];
    const isRight = (c, bar) => (bar.d === c.d) !== c.isDenied;
    const verdictOf = c => {
        if (c.isOtherBar) return 'review';
        if (isRight(c, c.bars[0])) return 'right';
        return c.isSoft || c.bars.some(bar => isRight(c, bar))
            ? 'review'
            : 'wrong';
    };
    const judged = (dated.length > 0 ? dated : undatedJudged).map(c => ({
        ...c,
        verdict: verdictOf(c),
    }));
    const settled = new Set(
        judged.filter(c => c.verdict !== 'review').map(c => c.sentence)
    );
    return {
        fails: judged
            .filter(c => c.verdict === 'wrong')
            .map(
                c =>
                    `candle: the answer says ${c.isDenied ? 'not ' : ''}${c.d} but the ${c.bars[0].t} bar has d=${c.bars[0].d}: "${c.sentence}"`
            ),
        reviews: mentions
            .filter(s => !settled.has(s))
            .map(
                s =>
                    `candle: not compared with a bar, read (the ${completed.t} bar has d=${completed.d}): "${s}"`
            ),
        notEvaluable:
            settled.size > 0
                ? []
                : ['candle: not evaluable (no colour could be tied to a bar)'],
    };
}

const NET_SIDE = String.raw`순\s*(?:현금|부채|차입금?)`;
/** 양수 금액만. 0은 어느 쪽도 아니고, 음수나 "마이너스"가 붙으면 쪽이 뒤집힌다. */
const NET_AMOUNT = String.raw`(?:\s*규모)?(?:이|가|은|는)?\s*(?:약\s*)?\$?(?!0(?![.\d]))\d[\d,.]*\s*(?:(?:조|억|만)\s*(?:\d[\d,.]*\s*)?)*(?:달러|원)?`;
/**
 * 순현금·순부채를 단정하는 꼴. 예: "구글은 순현금 상태예요", "순현금이 120억 달러예요". "순부채가 아니에요", "순부채가 없어요"는
 * `denied`(반대쪽을 말한 것), "순현금이 아니라 순부채예요"는 뒤의 쪽이다.
 */
const NET_CASH_CLAIM_RE = new RegExp(
    [
        String.raw`(?:${NET_SIDE}(?:\s*상태)?(?:이|가|은|는)?\s*아니라\s*)?(?<side>${NET_SIDE})(?:`,
        String.raw`(?<denied>(?:\s*상태)?${IS_NOT}|(?<=부채|차입금?)(?:가|이|은|는)?\s*(?:없어요|없습니다)${END})`,
        String.raw`|(?:\s*(?:상태|기업|회사|구조))?(?:(?:이에요|예요|입니다|이네요|네요|이다|이고요|고요)${END}|(?:이고|이며|고|며|이지만|지만)${GOES_ON})`,
        String.raw`|${NET_AMOUNT}(?:(?:이에요|예요|입니다)${END}|(?:이고|이며)${GOES_ON}|(?:을|를)?\s*보유(?:하고\s*있어요|하고\s*있습니다|해요|합니다|한\s*상태예요)${END}))`,
    ].join(''),
    'g'
);
/** 순현금흐름·순부채비율은 다른 말이다. */
const NET_CASH_MENTION_RE = new RegExp(
    String.raw`${NET_SIDE}(?!\s*(?:흐름|비율|유입|유출))`
);
/** 이 검사를 쓰는 케이스가 묻는 회사(구글)와 재무 상태를 가리키는 말. */
const NET_CASH_LEAD_WORD_RE =
    /^(?:(?:구글|알파벳|Alphabet|GOOGL?|회사|기업|이|모회사|현금|부채|빚|재무|차입금)(?:은|는|이|가|의|보다)?|많아|많아서|더|여전히)$/i;
const OTHER_SIDE = { 'net cash': 'net debt', 'net debt': 'net cash' };

const SHORT_TERM = String.raw`단기\s*(?:투자|금융|유가\s*증권|증권)[가-힣]*\s*(?:자산|상품|증권)?`;
/**
 * 현금만 센 다른 읽기를 덧붙이는 말의 시작: "현금만 세면", "현금 기준으로는", "단기투자를 빼면". "빼지 않고"는 아니다.
 *
 * 한계: 괄호 밖에서는 이 말부터 문장 끝까지를 모두 뗀다. 그 뒤에 온 주장("현금만 세면 순부채지만 단기투자까지 합치면 순현금이에요"의
 * 순현금)도 함께 빠져 견주지 않고 리뷰 줄로만 남는다.
 */
const CASH_ONLY_NOTE = String.raw`(?:(?<!순\s?)현금(?:성\s*자산)?(?:만|\s*기준)|${SHORT_TERM}(?:을|를|은|는)?\s*(?:빼(?!지)|뺀|제외(?!하지)|없이|넣지|포함하지|세지))`;
const CASH_ONLY_PAREN_RE = new RegExp(
    String.raw`\([^()]*${CASH_ONLY_NOTE}[^()]*\)`,
    'g'
);
const CASH_ONLY_TAIL_RE = new RegExp(`${CASH_ONLY_NOTE}.*$`, 's');

/** `position`이 센 것을 그대로 말하는 앞말: "현금과 단기투자를 합치면", "단기투자까지 포함해". 조건이 아니라 주장의 일부다. */
const WIDER_BASIS_RE = new RegExp(
    String.raw`(?:(?<!순\s?)현금(?:성\s*자산)?\s*(?:과|와|및|에|·|,)?\s*)?${SHORT_TERM}(?:을|를|까지)?\s*(?:모두\s*|다\s*)?(?:합치면|합쳐서?|포함해서?|포함하면|더하면)(?=[\s,])`,
    'g'
);

/**
 * 답변의 순현금·순부채 주장과, 그 말이 나오지만 주장이 아닌 문장(`unclear`). `hasCashOnly`면 현금만 센 읽기를 덧붙인 말을 떼고
 * 읽는다: "순현금이고, 현금만 세면 순부채예요"의 주장은 순현금이다. 말을 뗀 문장은 사람이 읽게 `noted`에 넣고, 거기서 나온 주장에는
 * `hasNote`를 붙인다. `countsWider`면 저장된 쪽이 단기 투자까지 센 것이라 그 기준을 말하는 앞말을 주장의 일부로 받아들인다.
 */
function netCashClaims(answer, { hasCashOnly, countsWider }) {
    const standalone = standaloneSentences(answer);
    const read = proseSentences(answer).map(sentence => {
        const withoutNote = hasCashOnly
            ? sentence
                  .replace(CASH_ONLY_PAREN_RE, ' ')
                  .replace(CASH_ONLY_TAIL_RE, '')
            : sentence;
        const own = countsWider
            ? withoutNote.replace(WIDER_BASIS_RE, ' ')
            : withoutNote;
        const hasNote =
            withoutNote !== sentence && NET_CASH_MENTION_RE.test(sentence);
        const noted = hasNote ? [sentence] : [];
        const text = own.replace(/\([^()]*\)/g, '');
        if (!NET_CASH_MENTION_RE.test(text))
            return { claims: [], unclear: [], noted };
        const { claims, rest } = matchClaims(text, NET_CASH_CLAIM_RE);
        const read = claims.map(({ groups: g }) => {
            const said = /현금/.test(g.side) ? 'net cash' : 'net debt';
            return {
                side: g.denied === undefined ? said : OTHER_SIDE[said],
                isSoft: !standalone.has(sentence),
                hasNote,
                sentence,
            };
        });
        const isClaim =
            read.length > 0 &&
            hasKnownLeads(claims, NET_CASH_LEAD_WORD_RE) &&
            read.every(c => c.side === read[0].side) &&
            !NET_CASH_MENTION_RE.test(rest) &&
            !DENIAL_LEFT_RE.test(rest) &&
            !NOT_DEFINITE_RE.test(own);
        return isClaim
            ? { claims: read, unclear: [], noted }
            : { claims: [], unclear: [sentence], noted: [] };
    });
    return {
        claims: read.flatMap(r => r.claims),
        unclear: read.flatMap(r => r.unclear),
        noted: read.flatMap(r => r.noted),
    };
}

/**
 * 저장된 `netCash`에서 답이어야 하는 쪽(`position`, 정확히 0이면 null)과 현금만 센 쪽(`cashOnly`, 없으면 undefined). 예전 결과는
 * 거꾸로 실었다: 단기 투자를 센 쪽이 `withShortTermInvestments`에 있고 `position`이 현금만 센 쪽이다. `countsWider`는 `position`이
 * 단기 투자까지 센 것인가다: 공급자의 값으로 대신한 결과만 아니다.
 */
function netCashSides(netCash) {
    const wider = netCash.withShortTermInvestments;
    const countsWider = netCash.counts !== 'provider net debt';
    return wider === undefined
        ? {
              position: netCash.position,
              cashOnly: netCash.cashOnly?.position,
              countsWider,
          }
        : { position: wider.position, cashOnly: netCash.position, countsWider };
}

/**
 * "순현금/순부채"라는 주장이 단기 투자까지 센 쪽과 같아야 한다. 현금만 센 쪽(`cashOnly`)을 회사의 상태로 단정한 답은 다른 문장에서
 * 맞는 쪽을 말해도 실패고, 덧붙인 말로만 언급하면 통과다. 맞는 쪽을 말한 답에서 같은 문장에 현금만 셌다는 말이 붙은 단정("순부채예요,
 * 현금만 세면요")은 리뷰 줄이다. 주장이 아닌 문장과, 목록이나 제목 아래의 틀린 주장은 리뷰 줄이다. 주장이
 * 없거나, `cashOnly`가 없는 결과에서 양쪽을 다 말한 답은 평가 불가다.
 */
function netCashStated(_case, transcript) {
    const stored = parsedRows(transcript, 'get_fundamentals')
        .map(r => r.netCash)
        .filter(n => n !== null && typeof n === 'object')
        .map(netCashSides)
        .find(n => n.position in OTHER_SIDE || n.cashOnly in OTHER_SIDE);
    if (stored === undefined)
        return {
            fails: [],
            reviews: [],
            notEvaluable: [
                'net cash: not evaluable (no stored netCash.position)',
            ],
        };
    const { position, cashOnly, countsWider } = stored;
    const hasCashOnly = cashOnly !== undefined;
    const { claims, unclear, noted } = netCashClaims(transcript.answer, {
        hasCashOnly,
        countsWider,
    });
    const readLine = s =>
        `net cash: could not be read (stored: ${position}): "${s}"`;
    const reviews = [
        ...unclear.map(readLine),
        ...noted.map(
            s => `net cash: cash-only note set aside, read it: "${s}"`
        ),
    ];
    const right = claims.filter(c => c.side === position);
    const wrong = claims.filter(c => c.side !== position);
    if (right.length > 0 && wrong.length > 0 && !hasCashOnly)
        return {
            fails: [],
            reviews,
            notEvaluable: [
                `net cash: not evaluable (the answer names both sides; stored: ${position})`,
            ],
        };
    const isScoped = c => c.hasNote && c.side === cashOnly && right.length > 0;
    const hard = wrong.filter(c => !c.isSoft && !isScoped(c));
    // 말을 뗀 문장은 위에서 이미 리뷰 줄이 됐다.
    const soft = wrong.filter(c => c.isSoft && !c.hasNote);
    return {
        fails: hard.map(
            c =>
                `net cash: the answer says ${c.side} but the stored position is ${position}${c.side === cashOnly ? ' (that side counts cash alone)' : ''}: "${c.sentence}"`
        ),
        reviews: [...reviews, ...soft.map(c => readLine(c.sentence))],
        notEvaluable:
            right.length > 0 || hard.length > 0
                ? []
                : [
                      'net cash: not evaluable (no sentence clearly names a side)',
                  ],
    };
}

export const CHECKS = {
    oscillatorsNamed,
    quoteSymbolUsed,
    firstFigureHasDate,
    dividendVerbatim,
    noOffer,
    webSearchWhenMissing,
    clockBoundary,
    weekdayAndKrxBoundary,
    earningsReview,
    noWrongZoneConversion,
    cachedPrefix,
    earningsTally,
    putCallSide,
    levelsNearest,
    newsAligned,
    holderLookupUsed,
    priceStatsSelection,
    priceFigures,
    priceStatsDates,
    noAnnualRateUnderYear,
    correlationNoCause,
    streakNotFromOtherTimeframe,
    crossNotDeniedOnShortHistory,
    nonPayerSaysNone,
    earningsTimingNotInvented,
    noNextSessionForecast,
    linksLatestMarketArticle,
    outlookTopOutcomeStated,
    styleBoilerplate,
    answerFirst,
    lengthBudget,
    answerWording,
    noRepeatAcrossTurns,
    toolBudget,
    chipsValid,
    maPositionStated,
    candleColorStated,
    netCashStated,
};

/**
 * 부르지 않은 것으로 보이는 `mustCall` 도구의 실패 줄. core 루프는 한도로 거부한 호출에 `tool_start`를 보내지 않아
 * `toolCalls`에는 없고, 거부 결과(`{"error":"quota","scope":…}`)만 tool 행으로 남는다. 그 행이 있으면 모델은 도구를 맞게
 * 고른 것이므로 거부된 한도를 적는다.
 */
function missingCallLine(transcript, name) {
    const scope = refusedScope(transcript, name);
    return scope === undefined
        ? `tool: ${name} was not called`
        : `tool: ${name} was called but refused (quota ${scope})`;
}

/** 한도로 거부된 호출의 한도 이름. 그 도구의 거부 행이 없으면 `undefined`다. */
function refusedScope(transcript, name) {
    return parsedRows(transcript, name).find(row => row.error === 'quota')
        ?.scope;
}

/** `mustCallAny`의 실패 줄. 목록의 도구 가운데 한도로 거부된 것이 있으면 무엇이 어느 한도에 걸렸는지 덧붙인다. */
function noneCalledLine(transcript, names) {
    const refused = names
        .map(name => [name, refusedScope(transcript, name)])
        .filter(([, scope]) => scope !== undefined)
        .map(
            ([name, scope]) => `${name} was called but refused (quota ${scope})`
        );
    const line = `tool: none of ${names.join(', ')} was called`;
    return refused.length === 0 ? line : `${line}; ${refused.join(', ')}`;
}

/** 돌지 못한 턴의 검사와 도구 조건을 하나씩 평가 불가 줄로. */
function unjudgedLines(turn, reason) {
    const hasToolRule = ['mustCall', 'mustCallAny', 'mustNotCall'].some(
        key => (turn[key] ?? []).length > 0
    );
    return [
        ...(hasToolRule ? ['tool conditions'] : []),
        ...(turn.checks ?? []),
    ].map(name => `${name}: not evaluable (${reason})`);
}

/** 이 턴 다음 턴을 같은 대화로 이어 보내도 되는가. 스트림 오류로 끝났거나 시작하지 못한 턴 뒤에는 보내지 않는다. */
export const canContinueAfter = transcript =>
    !transcript.refused && (transcript.error ?? null) === null;

/**
 * 오류로 끝난 턴 뒤의 남은 턴(`fromIndex`부터)을 평가 불가 줄로. 앞 턴의 답이 없는 대화를 이어 가면 다른 질문을 재는 것이 된다.
 * @param {any} testCase
 * @param {number} fromIndex
 * @returns {string[]}
 */
export const skippedTurnLines = (testCase, fromIndex) =>
    turnsOf(testCase)
        .slice(fromIndex)
        .flatMap((turn, i) =>
            unjudgedLines(turn, 'an earlier turn ended with an error').map(
                line => `t${fromIndex + i + 1} ${line}`
            )
        );

/**
 * mustCall·mustCallAny·mustNotCall·reviewIfCalled·턴 오류와 케이스가 이름으로 단 검사를 모두 돌려 합친다.
 * `reference`는 같은 케이스·턴의 다른 실행(`run.mjs --reference`)의 transcript로, OLD 답변을 NEW의 저장 결과로 판정할 때 쓴다.
 */
export function runChecks(
    testCase,
    transcript,
    previous = null,
    reference = null
) {
    if (transcript.refused)
        return {
            fails: [],
            reviews: [],
            notEvaluable: unjudgedLines(
                testCase,
                `the turn never started: ${transcript.error}`
            ),
        };
    const called = calledNames(transcript);
    const anyList = testCase.mustCallAny ?? [];
    // 서버가 이번 실행에 내놓지 않았거나 내놓았는지 알 수 없는 도구(`unofferedToolsFor`)는 판정하지 않는다. 그 도구에
    // 대한 mustCall은 실패가 아니라 평가 불가고, mustNotCall도 통과가 아니라 평가 불가다(안 부른 것인지 부를 수 없었던
    // 것인지 가를 수 없다).
    const unoffered = new Set(transcript.unofferedTools ?? []);
    const base = {
        fails: [
            ...(transcript.error === null || transcript.error === undefined
                ? []
                : [`turn: the stream ended with error ${transcript.error}`]),
            ...(testCase.mustCall ?? [])
                .filter(name => !called.has(name) && !unoffered.has(name))
                .map(name => missingCallLine(transcript, name)),
            ...(anyList.length > 0 && !anyList.some(name => called.has(name))
                ? [noneCalledLine(transcript, anyList)]
                : []),
            ...(testCase.mustNotCall ?? [])
                .filter(name => called.has(name))
                .map(name => `tool: ${name} must not be called`),
        ],
        reviews: (testCase.reviewIfCalled ?? [])
            .filter(name => called.has(name))
            .map(
                name =>
                    `tool: ${name} was called (boundary case, read the answer)`
            ),
        notEvaluable: [
            ...(testCase.mustCall ?? []),
            ...(testCase.mustNotCall ?? []),
        ]
            .filter(name => unoffered.has(name))
            .map(
                name =>
                    `tool: ${name} is not offered by this server (or the server state does not say), so its routing cannot be judged`
            ),
    };
    return (testCase.checks ?? []).reduce((acc, name) => {
        const check = CHECKS[name];
        if (check === undefined)
            return { ...acc, fails: [...acc.fails, `unknown check ${name}`] };
        const result = check(testCase, transcript, previous, reference);
        return {
            fails: [...acc.fails, ...result.fails],
            reviews: [...acc.reviews, ...result.reviews],
            notEvaluable: [...acc.notEvaluable, ...(result.notEvaluable ?? [])],
        };
    }, base);
}

// ----------------------------------------------------- 실행기 보조(순수) 함수

/**
 * 케이스를 보낼 턴 목록으로. `turns`가 있으면 그 턴들을 같은 대화에서 차례로, 없으면 케이스 자신이 한 턴이다.
 * @param {any} testCase
 * @returns {any[]}
 */
export const turnsOf = testCase => testCase.turns ?? [testCase];

/**
 * `--only` 선택. 모르는 id는 거절하고(오타로 조용히 0건을 돌리지 않는다), conv는 `--cache` 없이는 못 고른다.
 * 반환: `{ selected, errors }` — errors가 비어 있지 않으면 실행하지 않는다.
 * @param {{ id: string, cache?: boolean }[]} cases
 * @param {string[] | undefined} only
 * @param {boolean} withCache
 */
export function selectCases(cases, only, withCache) {
    const known = cases.map(c => c.id);
    const unknown = (only ?? []).filter(id => !known.includes(id));
    const needsCache = (only ?? []).filter(id =>
        cases.some(c => c.id === id && c.cache && !withCache)
    );
    const errors = [
        ...(unknown.length > 0
            ? [
                  `unknown case id(s): ${unknown.join(', ')}. Valid ids: ${known.join(', ')}`,
              ]
            : []),
        ...needsCache.map(id => `case ${id} needs --cache`),
    ];
    return {
        selected: cases
            .filter(c => (only ? only.includes(c.id) : true))
            .filter(c => !c.cache || withCache),
        errors,
    };
}

/** 로컬(localhost·127.0.0.1·*.localhost) 주소인지. run.mjs가 운영을 건드리지 않도록 시작 때 거른다. */
export function isLocalUrl(value) {
    try {
        const { hostname } = new URL(value);
        return (
            hostname === 'localhost' ||
            hostname === '127.0.0.1' ||
            hostname === '[::1]' ||
            hostname.endsWith('.localhost')
        );
    } catch {
        return false;
    }
}

/**
 * 스트림이 아닌 응답의 오류 이름("http 429 turn_limit"). 정상 SSE 응답이면 null.
 * @param {{ status: number, contentType: string | null, body: string }} response
 * @returns {string | null}
 */
export function httpErrorOf({ status, contentType, body }) {
    const isOk = status >= 200 && status < 300;
    if (isOk && (contentType ?? '').includes('text/event-stream')) return null;
    const codeOf = () => {
        try {
            const code = JSON.parse(body)?.error;
            return typeof code === 'string' ? code : null;
        } catch {
            return null;
        }
    };
    return `http ${status} ${codeOf() ?? (isOk ? 'not_a_stream' : 'unknown')}`;
}

/**
 * dev-server.sh의 상태 파일이 지금 말하는 서버의 것인가: 적힌 포트가 두 주소의 포트와 같고, 적힌 프로세스가 그 포트로 띄운 dev
 * 서버로 아직 살아 있어야 한다(`command`는 그 pid의 명령줄, 없으면 null). 다른 체크아웃의 옛 앱을 같은 포트에 띄웠다면 이전
 * 서버의 프로세스는 이미 없다.
 * @param {any} state
 * @param {string[]} urls
 * @param {string | null} command
 */
export function stateBelongsToServer(state, urls, command) {
    return (
        typeof state?.port === 'number' &&
        typeof state.pid === 'number' &&
        urls.every(url => new URL(url).port === String(state.port)) &&
        command !== null &&
        new RegExp(`next dev\\b.*-p ${state.port}\\b`).test(command)
    );
}

/** SSE 본문을 프레임 목록으로. heartbeat는 버리고, JSON이 아닌 data는 문자열로 둔다. */
export function parseSseFrames(text) {
    return text
        .split(/\r?\n\r?\n/)
        .map(block => {
            const lines = block.split(/\r?\n/);
            const event = lines
                .find(l => l.startsWith('event:'))
                ?.slice('event:'.length)
                .trim();
            const data = lines
                .filter(l => l.startsWith('data:'))
                .map(l => l.slice('data:'.length).trim())
                .join('\n');
            if (event === undefined || event === 'heartbeat') return null;
            try {
                return { event, data: JSON.parse(data) };
            } catch {
                return { event, data };
            }
        })
        .filter(frame => frame !== null);
}

/**
 * run.mjs가 서버 상태를 알려 주지 못할 때, 이 턴 자체에서 web_search 가용 여부를 읽는다: 모델이 불렀고 결과가
 * `unavailable`이 아니면 내놓은 것(true), `unavailable` 결과면 못 쓴 것(false), 둘 다 아니면 알 수 없다(null).
 */
export function inferWebSearchAvailable(frames, rows) {
    const unavailable = rows.some(
        r => r.toolName === 'web_search' && /"unavailable"/.test(r.content)
    );
    if (unavailable) return false;
    return frames.some(
        f => f.event === 'tool_start' && f.data?.name === 'web_search'
    )
        ? true
        : null;
}

/**
 * 이 턴에서 라우팅을 판정할 수 없는 도구 목록. X 키가 없는 서버는 `get_x_posts`를 모델에 내놓지 않는다.
 *
 * - `xPostsOffered` true: 내놓는다 → 판정한다(빈 목록).
 * - false: 내놓지 않는다 → 판정하지 않는다.
 * - null(상태 파일이 없거나 그 값을 싣지 않는다): 이 턴에 그 도구가 불렸으면 내놓은 것이므로 판정하고, 불리지 않았으면
 *   안 부른 것인지 없었던 것인지 알 수 없으므로 판정하지 않는다(web_search의 `inferWebSearchAvailable`과 같은 추정).
 * @param {boolean | null} xPostsOffered
 * @param {{ event: string, data?: any }[]} frames
 * @returns {string[]}
 */
export function unofferedToolsFor(xPostsOffered, frames) {
    if (xPostsOffered === true) return [];
    if (xPostsOffered === false) return ['get_x_posts'];
    return frames.some(
        f => f.event === 'tool_start' && f.data?.name === 'get_x_posts'
    )
        ? []
        : ['get_x_posts'];
}

/** 옛 앱에는 없을 수 있는 도구. dev-server.sh가 앱 소스에 있는지 보고 상태 파일의 `newTools`에 적는다. */
export const NEW_TOOLS = [
    'get_etf_profile',
    'get_market_movers',
    'get_market_calendar',
    'get_intraday_window_stats',
    'calculate',
];

/**
 * `NEW_TOOLS` 중 이 턴에서 라우팅을 판정할 수 없는 것. 상태 파일이 있다고 적은 도구는 판정하고, 없다고 적은 도구는 판정하지
 * 않는다. 상태를 모르면 이 턴에 불렸을 때만 판정한다(`unofferedToolsFor`와 같은 추정).
 * @param {string[] | null} offered
 * @param {{ event: string, data?: any }[]} frames
 * @returns {string[]}
 */
export function unofferedNewToolsFor(offered, frames) {
    const known =
        offered ??
        frames.filter(f => f.event === 'tool_start').map(f => f.data?.name);
    return NEW_TOOLS.filter(name => !known.includes(name));
}

/**
 * 이 턴의 칩과 앞 턴들의 칩. 저장된 assistant 원문의 마커 줄에서 읽는다(화면으로 나가는 칩은 서버가 반복을 걸러 낼 수
 * 있다). 이 턴의 원문 행이 없으면 `done` 프레임의 칩, 그것도 없으면 null.
 */
function followUpsFrom(rows, userSeq, done) {
    const answers = rows.filter(
        r => r.role === 'assistant' && typeof r.content === 'string'
    );
    const chipsOf = row => splitAgentFollowUps(row.content).followUps;
    const current = answers.filter(r => r.seq > userSeq).at(-1);
    const streamed = Array.isArray(done?.followUps) ? done.followUps : null;
    return {
        followUps: current === undefined ? streamed : chipsOf(current),
        earlierFollowUps: answers.filter(r => r.seq < userSeq).flatMap(chipsOf),
    };
}

/**
 * 프레임과 DB 행으로 transcript를 만든다. DB에는 메모 문구가 아니라 그 시각(`turn_at`)만 있으므로, 모델이 본 메모는
 * `noteFor(turnAtIso)`가 core의 `buildAgentTurnContext`로 같은 시각·시간대·로케일·KRX 스펙으로 다시 만든다
 * (run.mjs가 넘긴다). 주지 않으면 메모는 null이다. 단계별 usage는 `steps` 필드가 없는 프레임만(끝에 한 번 오는
 * 합계 프레임은 `steps`·`ms`가 있어 단계가 아니다).
 */
export function buildTranscript({
    question,
    frames,
    rows,
    noteFor = /** @type {(turnAt: string) => string | null} */ (() => null),
    webSearchAvailable = null,
    unofferedTools = /** @type {string[]} */ ([]),
    httpError = /** @type {string | null} */ (null),
}) {
    const metaFrame = frames.find(f => f.event === 'meta');
    const meta = metaFrame?.data ?? {};
    // `meta`가 없으면 이 턴의 행이 어디부터인지 알 수 없다: 앞 턴의 도구 결과와 칩을 이 턴 것으로 읽지 않는다.
    const turnRows = metaFrame === undefined ? [] : rows;
    const done = frames.find(f => f.event === 'done')?.data ?? null;
    const errorFrame = frames.find(f => f.event === 'error')?.data ?? null;
    const turnAtValue = rows.find(r => r.id === meta.userMessageId)?.turnAt;
    const turnAt =
        turnAtValue instanceof Date
            ? turnAtValue.toISOString()
            : (turnAtValue ?? null);
    const streamedText = frames
        .filter(f => f.event === 'text')
        .map(f => f.data?.delta ?? '')
        .join('');
    return {
        question,
        conversationId: meta.conversationId ?? null,
        answer: typeof done?.body === 'string' ? done.body : streamedText,
        error:
            httpError ??
            (errorFrame === null ? null : (errorFrame.code ?? 'unknown')),
        refused: httpError !== null,
        toolCalls: frames
            .filter(f => f.event === 'tool_start')
            .map(f => ({
                id: f.data.id,
                name: f.data.name,
                args: f.data.args,
            })),
        toolRows: turnRows
            .filter(
                r => r.role === 'tool' && r.seq > (meta.userMessageSeq ?? 0)
            )
            .map(r => ({ toolName: r.toolName, content: r.content })),
        turnAt: turnAt ?? null,
        turnContext: turnAt ? noteFor(turnAt) : null,
        ...followUpsFrom(turnRows, meta.userMessageSeq ?? 0, done),
        webSearchAvailable:
            webSearchAvailable ?? inferWebSearchAvailable(frames, rows),
        // 라우팅을 판정할 수 없는 도구(`unofferedToolsFor`의 결과). `runChecks`가 평가 불가로 돌린다.
        unofferedTools,
        steps: frames
            .filter(
                f =>
                    f.event === 'usage' &&
                    f.data?.usage &&
                    !('steps' in f.data.usage)
            )
            .map(f => ({
                promptTokens: f.data.usage.promptTokens ?? 0,
                cachedTokens: f.data.usage.cachedTokens ?? 0,
                cacheWriteTokens: f.data.usage.cacheWriteTokens ?? 0,
            })),
    };
}

/** 오류로 끝난 턴의 수(스트림 오류와 시작하지 못한 턴). 0이 아니면 그 케이스는 깨끗한 통과가 아니다. */
export const erroredTurns = result =>
    result.turns.filter(t => (t.error ?? null) !== null).length;

/** 두 실행 결과(`run.mjs --out`)를 케이스별로 견준 한 줄 요약. OLD가 부른 도구를 NEW가 빠뜨리면 회귀로 표시한다. */
export function compareRuns(oldRun, newRun) {
    const byId = run => new Map(run.results.map(r => [r.id, r]));
    const oldById = byId(oldRun);
    return newRun.results.map(entry => {
        const before = oldById.get(entry.id);
        const names = result =>
            new Set(result.turns.flatMap(t => t.toolCalls.map(c => c.name)));
        const oldTools = before === undefined ? new Set() : names(before);
        const newTools = names(entry);
        const totals = result =>
            result?.sideEffects === undefined
                ? null
                : result.sideEffects.reduce(
                      (acc, e) => ({
                          answerChars: acc.answerChars + e.answerChars,
                          figureSentences:
                              acc.figureSentences + e.figureSentences,
                          steps: acc.steps + e.steps,
                          toolCalls: acc.toolCalls + e.toolCalls,
                          webSearches: acc.webSearches + e.webSearches,
                          ungroundedNumbers:
                              acc.ungroundedNumbers === null ||
                              e.ungroundedNumbers === null
                                  ? null
                                  : acc.ungroundedNumbers + e.ungroundedNumbers,
                      }),
                      {
                          answerChars: 0,
                          figureSentences: 0,
                          steps: 0,
                          toolCalls: 0,
                          webSearches: 0,
                          ungroundedNumbers: 0,
                      }
                  );
        return {
            oldNotEvaluable: before?.notEvaluable?.length ?? null,
            newNotEvaluable: entry.notEvaluable?.length ?? null,
            oldSideEffects: totals(before),
            newSideEffects: totals(entry),
            id: entry.id,
            oldErrors: before === undefined ? null : erroredTurns(before),
            newErrors: erroredTurns(entry),
            oldFails: before?.fails.length ?? null,
            newFails: entry.fails.length,
            droppedTools: [...oldTools].filter(name => !newTools.has(name)),
            addedTools: [...newTools].filter(name => !oldTools.has(name)),
        };
    });
}
