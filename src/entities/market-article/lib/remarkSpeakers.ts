import {
    FED_CHAIR_SURNAME,
    FED_SPEAKER_KO,
} from '@/entities/economy/lib/indicatorNameKo';

/*
 * 이 파일의 한국어(역할·표기)는 화면 문구가 아니라 core 글 생성 모델이 읽는 입력과 기사 매칭 사전이다(I18N.md: AI 프롬프트·모델 입력).
 */

/** 발언 요지를 찾는 인물 한 명. 기사 글(제목 영문·한글, 요약)에서 `aliases`를 찾고 `context`가 함께 있어야 맞는 사람으로 본다. */
export interface RemarkSpeaker {
    /** 인물을 가르는 키. 같은 인물이 일정과 고정 목록에 겹쳐도 한 번만 찾는다. */
    key: string;
    /** 글에 쓰는 이름(한국어). */
    nameKo: string;
    /** 글에 쓰는 직함. */
    role: string;
    /** 이름 별칭(영문·한글). 하나라도 있으면 인물 후보다. */
    aliases: readonly RegExp[];
    /**
     * 동명이인·무관한 언급을 거르는 문맥어. 별칭 말고 이 중 하나가 같은 기사 글에 있어야 한다(Tim Cook과 Lisa Cook을 가른다).
     * `null`이면 별칭이 이미 직함을 품고 있어(`한은 총재`) 따로 보지 않는다.
     */
    context: RegExp | null;
    /** 별칭이 제목에 있어야 하는가. 대통령처럼 요약 속 한 줄 언급이 흔한 인물은 제목에 나온 기사만 쓴다. */
    aliasInTitle: boolean;
    /** 이 패턴이 글에 있으면 다른 대상이다(`Trump Media`는 주식 이름이다). */
    exclude: RegExp | null;
    /**
     * 흔한 성이라 동명이인이 많은 인물(Tim Cook과 Lisa Cook). `true`면 별칭과 `context`가 모두 **제목**에 있어야 하고, 발언 단서도
     * 따옴표 한 쌍으로는 모자라 발언 동사·연설 낱말이 있어야 한다.
     */
    ambiguous: boolean;
}

/**
 * 연준 문맥어. 제목에 `Fed`가 없어도 금리 결정 낱말(`Warsh Calms Markets After Hawkish Dots`)이면 연준 인사로 본다. 동명이인은
 * 별칭 쪽(`AMBIGUOUS_FED_FULL_NAMES`)이 가린다.
 */
const FED_CONTEXT =
    /\b(fed|fomc|federal reserve|rate (?:hikes?|cuts?|decisions?)|dot plot|dots|hawkish|dovish|monetary policy)\b|연준|연방준비|연방공개시장|FOMC|금리|점도표|통화정책/i;

/**
 * 직함 한글 접두·접미. 한 글자 성(`바`, `쿡`)을 일반 낱말과 가르려고 연준 직함을 붙인 꼴만 별칭으로 본다. `위원회`는 직함이
 * 아니다(`바 위원회`).
 */
const FED_TITLE_KO = '(?:부의장|의장|이사|총재|위원(?!회))';

/**
 * 동명이인이 많은 연준 인사의 전체 이름. 영문 기사에서 성 하나만으로는 애플 CEO 팀 쿡과 연준 이사 리사 쿡을 가를 수 없어, 전체
 * 이름이나 연준 직함이 붙은 꼴만 별칭으로 본다(`ambiguous`).
 */
const AMBIGUOUS_FED_FULL_NAMES: Readonly<Record<string, string>> = {
    Cook: 'Lisa Cook',
    Williams: 'John Williams',
    Collins: 'Susan Collins',
    Logan: 'Lorie Logan',
    Daly: 'Mary Daly',
    Barr: 'Michael Barr',
    Bowman: 'Michelle Bowman',
    Miran: 'Stephen Miran',
    Jefferson: 'Philip Jefferson',
    Paulson: 'Anna Paulson',
    Schmid: 'Jeffrey Schmid',
};

function wordPattern(word: string): RegExp {
    return new RegExp(`\\b${word}\\b`, 'i');
}

/** 영문 별칭. 흔한 성은 전체 이름이나 `Fed's Cook`·`Governor Cook`처럼 연준 직함이 붙은 꼴만이다. */
function fedEnglishAliases(surname: string): RegExp[] {
    const fullName = AMBIGUOUS_FED_FULL_NAMES[surname];
    if (fullName === undefined) return [wordPattern(surname)];
    return [
        new RegExp(`\\b${fullName}\\b`, 'i'),
        new RegExp(
            `\\b(?:fed(?:eral reserve)?['\u2019]?s?\\s+(?:(?:governor|gov\\.?|chair|vice chair(?: for supervision)?|president)\\s+)?|(?:governor|gov\\.?|vice chair(?: for supervision)?)\\s+)${surname}\\b`,
            'i'
        ),
    ];
}

/**
 * 한글 별칭: `연준 의장 파월`(접두)과 `파월 연준 의장`·`파월 의장`(접미) 둘 다 직함이 있어야 한다. 직함 없이 `연준 바로`가
 * 바(`Barr`)로 읽히면 안 된다. 이름 앞뒤에 한글이 붙으면 다른 낱말이다(`스바`, `바로`): 한 글자 성은 뒤에 한글이 없어야 하고,
 * 두 글자 이상은 조사 한 글자(`파월은`)까지만 받는다.
 */
function fedKoPattern(ko: string): RegExp {
    const nameEnd = ko.length === 1 ? '(?![가-힣])' : '(?![가-힣]{2})';
    return new RegExp(
        `연준\\s*${FED_TITLE_KO}\\s*${ko}${nameEnd}|(?<![가-힣])${ko}\\s*(?:연준\\s*)?${FED_TITLE_KO}`
    );
}

/** 연준 인사(성 → 한글 표기는 일정 이름 번역과 같은 사전이다). 직함은 일정 이름이 아니라 기사가 정하므로 `연준 인사`다. */
function fedSpeaker(surname: string): RemarkSpeaker {
    const ko = FED_SPEAKER_KO[surname];
    const ambiguous = AMBIGUOUS_FED_FULL_NAMES[surname] !== undefined;
    return {
        key: `fed:${surname}`,
        nameKo: ko,
        role: surname === FED_CHAIR_SURNAME ? '연준 의장' : '연준 인사',
        aliases: [...fedEnglishAliases(surname), fedKoPattern(ko)],
        context: FED_CONTEXT,
        aliasInTitle: ambiguous,
        exclude: null,
        ambiguous,
    };
}

const FED_SPEAKER_SURNAMES: readonly string[] = Object.keys(FED_SPEAKER_KO);

const TRUMP: RemarkSpeaker = {
    key: 'trump',
    nameKo: '트럼프',
    role: '미국 대통령',
    aliases: [/\btrump\b/i, /트럼프/],
    // 대통령 한 줄 언급은 시장 기사 어디에나 있다: 시장에 닿는 주제어가 함께 있는 제목만 쓴다.
    context:
        /\b(tariffs?|trade|fed|rates?|economy|dollar|stocks?|markets?|china|tax)\b|관세|무역|연준|금리|경제|달러|증시|주가|중국|세금/i,
    aliasInTitle: true,
    exclude:
        /trump media|트럼프\s*미디어|trump[- ]backed|트럼프\s*(?:코인|밈)/i,
    ambiguous: false,
};

const BESSENT: RemarkSpeaker = {
    key: 'bessent',
    nameKo: '베선트',
    role: '미국 재무장관',
    aliases: [/\bbessent\b/i, /베선트|베센트/],
    context: /\btreasury\b|재무/i,
    aliasInTitle: false,
    exclude: null,
    ambiguous: false,
};

/**
 * 현직 한국은행 총재 이름. **총재가 바뀌면 이 값 하나만 고친다**(취임 후 한은 총재 기사 제목에서 확인: 네이버 뉴스 검색 "한은 총재").
 * 직함 별칭(`한은 총재`)이 이름 없는 기사를 잡고, 이름 별칭이 직함을 안 붙인 기사(`신현송 "…"`)를 잡는다. 전임 총재 이름은 별칭에
 * 두지 않는다 — 옛 이름이 기사에 나오면 대개 "당시 총재"를 되짚는 문맥이라 현직 발언이 아니다.
 */
export const BOK_GOVERNOR_NAME_KO = '신현송';

const BOK_GOVERNOR: RemarkSpeaker = {
    key: 'bok-governor',
    nameKo: '한국은행 총재',
    role: '한국은행 총재',
    aliases: [
        /한은\s*총재|한국은행\s*총재/,
        new RegExp(BOK_GOVERNOR_NAME_KO),
        /bank of korea governor|\bBOK governor\b|shin hyun[- ]?song/i,
    ],
    context: null,
    aliasInTitle: false,
    // `당시 한은 총재`, `전 한은 총재`: 지금 총재가 아닌 사람을 가리키는 말이다.
    exclude: /(?:당시|전|前)\s*(?:한은|한국은행)\s*총재/,
    ambiguous: false,
};

const MOEF_MINISTER: RemarkSpeaker = {
    key: 'moef-minister',
    nameKo: '기획재정부 장관',
    role: '기획재정부 장관',
    aliases: [
        /기재부\s*장관|기획재정부\s*장관|경제부총리|재정경제부\s*장관/,
        /구윤철/,
    ],
    context: /기재|기획재정|재정경제|경제부총리|부총리|장관/,
    aliasInTitle: false,
    exclude: null,
    ambiguous: false,
};

const FED_CHAIR = fedSpeaker(FED_CHAIR_SURNAME);

/**
 * 미국 글의 고정 인물: 미국 대통령과 현직 연준 의장. 일정 없이 기사로만 잡고 시장에 상관없이 매 글에서 찾는다. 연준 의장은
 * 기자회견 일정이 성 없이 열려도(`FOMC Press Conference`) 빠지지 않게 늘 포함한다.
 */
export const US_FIXED_SPEAKERS: readonly RemarkSpeaker[] = [TRUMP, FED_CHAIR];

/**
 * 한국 글의 고정 인물: 한은 총재, 기재부 장관, 미국 대통령. 한국 글의 캘린더에는 연준 일정이 없어 연준 의장단은 이름으로
 * 늘 찾는다(밤사이 미국 발언이 한국 장에 닿는다).
 */
export const KR_FIXED_SPEAKERS: readonly RemarkSpeaker[] = [
    BOK_GOVERNOR,
    MOEF_MINISTER,
    TRUMP,
    ...['Powell', FED_CHAIR_SURNAME].map(fedSpeaker),
];

const SPEECH_EVENT =
    /\b(speech|speaks?|speaking|remarks|testimony|press conference|interview|testifies)\b/i;

/**
 * 성 없이 열리는 FOMC 기자회견 일정(`Press Conference`, `FOMC Press Conference`)은 의장의 일이다. `ECB Press Conference`처럼
 * 다른 기관의 이름이 붙은 일정은 아니다.
 */
const CHAIR_PRESS_CONFERENCE =
    /^(?:(?:fed|fomc)(?:['\u2019]s)?\s+)*press conference$/i;

const CHAIR_PRESS_CONFERENCE_KO = '연준 의장 기자회견';

/**
 * 오늘 경제 일정(영문 이벤트 이름)에서 연설 이벤트 인물을 뽑는다: 연준 성(사전에 있는 사람), 성 없는 FOMC 기자회견의 의장, 재무장관.
 * 같은 인물은 한 번만
 * 내고 처음 만난 일정 이름을 `eventKo`로 준다(`koreanize`가 한국어 이름을 만들어 주면 그것을, 아니면 원문).
 */
export function speakersFromCalendar(
    events: readonly { event: string }[],
    koreanize: (event: string) => string
): { speaker: RemarkSpeaker; eventKo: string }[] {
    const candidates = events
        .filter(({ event }) => SPEECH_EVENT.test(event))
        .flatMap(({ event }) => {
            const eventKo = koreanize(event);
            return [
                ...FED_SPEAKER_SURNAMES.filter(surname =>
                    wordPattern(surname).test(event)
                ).map(surname => ({ speaker: fedSpeaker(surname), eventKo })),
                ...(/\bbessent\b/i.test(event)
                    ? [{ speaker: BESSENT, eventKo }]
                    : []),
                ...(CHAIR_PRESS_CONFERENCE.test(event.trim())
                    ? [
                          {
                              speaker: FED_CHAIR,
                              eventKo: CHAIR_PRESS_CONFERENCE_KO,
                          },
                      ]
                    : []),
            ];
        });
    // 같은 인물은 처음 만난 일정만 남긴다.
    return candidates.filter(
        (candidate, index) =>
            candidates.findIndex(
                other => other.speaker.key === candidate.speaker.key
            ) === index
    );
}
