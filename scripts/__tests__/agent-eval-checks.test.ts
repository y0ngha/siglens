/**
 * Unit tests for scripts/agent-eval/checks.mjs — the pure judging functions of the SiglensAI regression eval.
 * No network, no DB, no clock: every transcript below is a hand-written fixture in the shape `run.mjs`
 * builds from the SSE frames and the stored rows.
 */
import { buildAgentTurnContext } from '@y0ngha/siglens-core';
import { describe, expect, it, vi } from 'vitest';
import barsGolden from '../../src/features/agent-tools/server/__tests__/golden/get_bars_indicators.us-open-1day-forming-default-30.json';
import fundamentalsGolden from '../../src/features/agent-tools/server/__tests__/golden/get_fundamentals.us-every-section-full-size.json';
import { CASES } from '../agent-eval/cases.mjs';
import {
    BOILERPLATE,
    buildTranscript,
    canContinueAfter,
    CACHE_TOLERANCE_TOKENS,
    CHECKS,
    SUBJECT_ALIASES,
    answerHasClock,
    countNumbers,
    extractClockTimes,
    extractEarningsDayCounts,
    extractMaPositionClaims,
    extractNearestClaims,
    EVAL_TIME_ZONE,
    compareRuns,
    hasDateToken,
    httpErrorOf,
    isFigureSentence,
    inferWebSearchAvailable,
    isLocalUrl,
    mentionsWeekday,
    NEW_TOOLS,
    OFFER_RE,
    parseSseFrames,
    parseTurnNote,
    proseSentences,
    periodForms,
    periodStartFor,
    runChecks,
    sideEffects,
    selectCases,
    skippedTurnLines,
    splitSentences,
    stateBelongsToServer,
    storedOscillatorZones,
    turnsOf,
    unofferedNewToolsFor,
    unofferedToolsFor,
} from '../agent-eval/checks.mjs';

interface Transcript {
    question: string;
    answer: string;
    error: string | null;
    refused?: boolean;
    toolCalls: { id: string; name: string; args: Record<string, unknown> }[];
    toolRows: { toolName: string; content: string }[];
    turnAt: string | null;
    turnContext: string | null;
    followUps?: string[] | null;
    earlierFollowUps?: string[];
    webSearchAvailable?: boolean | null;
    unofferedTools?: string[];
    steps: {
        promptTokens: number;
        cachedTokens: number;
        cacheWriteTokens?: number;
    }[];
}

const transcript = (overrides: Partial<Transcript> = {}): Transcript => ({
    question: 'q',
    answer: '',
    error: null,
    toolCalls: [],
    toolRows: [],
    turnAt: null,
    turnContext: null,
    steps: [],
    ...overrides,
});

const NOTE = [
    '## Now',
    "- User's local time: 2026-11-20 23:09 KST (Friday; this week Mon 2026-11-16 to Sun 2026-11-22)",
    '- UTC: Fri 2026-11-20 14:09 · ET: Fri 2026-11-20 09:09 · KST: Fri 2026-11-20 23:09',
    '- US stocks (NYSE/Nasdaq): pre-market hours; opens Fri 2026-11-20 09:30 ET (Fri 2026-11-20 23:30 KST) (in 21m)',
    '- Korean stocks (KRX): closed; opens Mon 2026-11-23 09:00 KST (in 2d 9h)',
].join('\n');

const barsRow = (latest: Record<string, unknown>) => ({
    toolName: 'get_bars_indicators',
    content: JSON.stringify({ latest }),
});

describe('parseTurnNote', () => {
    it('요일과 두 시장 줄의 상태·경계를 읽는다', () => {
        expect(parseTurnNote(NOTE)).toEqual({
            weekdayEnglish: 'Friday',
            local: { hour: '23', minute: '09', zone: 'KST' },
            us: {
                state: 'pre-market hours',
                verb: 'opens',
                weekday: 'Fri',
                date: '2026-11-20',
                hour: '09',
                minute: '30',
                zone: 'ET',
                user: {
                    weekday: 'Fri',
                    date: '2026-11-20',
                    hour: '23',
                    minute: '30',
                    zone: 'KST',
                },
            },
            kr: {
                state: 'closed',
                verb: 'opens',
                weekday: 'Mon',
                date: '2026-11-23',
                hour: '09',
                minute: '00',
                zone: 'KST',
                user: null,
            },
            usDayMarket: null,
            usTradingDay: null,
        });
    });

    it('경계가 없는 줄은 상태만, KRX 줄이 없으면 kr은 null', () => {
        const note = [
            '## Now',
            "- User's local time: 2026-11-21 10:00 KST (Saturday; this week y)",
            '- US stocks (NYSE/Nasdaq): closed',
        ].join('\n');
        expect(parseTurnNote(note)).toMatchObject({
            weekdayEnglish: 'Saturday',
            us: { state: 'closed', verb: null, hour: null },
            kr: null,
        });
    });

    it('메모가 없으면 null', () => {
        expect(parseTurnNote(null)).toBeNull();
    });
});

describe('문장·토큰 도우미', () => {
    it('소수점은 끊지 않고 문장과 줄바꿈에서 나눈다', () => {
        expect(splitSentences('RSI 44.74는 중립입니다. 다음 줄\n표')).toEqual([
            'RSI 44.74는 중립입니다.',
            '다음 줄',
            '표',
        ]);
    });

    it('수치 문장 판정', () => {
        expect(isFigureSentence('현재가는 231.42달러입니다.')).toBe(true);
        expect(isFigureSentence('종가는 3% 올랐습니다.')).toBe(true);
        expect(isFigureSentence('추세는 상승입니다.')).toBe(false);
        expect(isFigureSentence('| --- | --- |')).toBe(false);
    });

    it('날짜·시각 토큰', () => {
        expect(hasDateToken('9월 12일 종가 기준 231.42달러')).toBe(true);
        expect(hasDateToken('2026-09-12 종가 231.42')).toBe(true);
        expect(hasDateToken('as of the Sep 12 close')).toBe(true);
        expect(hasDateToken('현재가는 231.42달러입니다.')).toBe(false);
        expect(hasDateToken('Sep 12 close 기준 231.42')).toBe(true);
        expect(hasDateToken('as of November 20 the price')).toBe(true);
        expect(hasDateToken('2026-11-20 기준')).toBe(true);
        expect(hasDateToken('12일 기준 종가는 231.42')).toBe(true);
        expect(hasDateToken('장은 09:30에 열립니다')).toBe(true);
    });

    it('날짜가 아닌 말은 기준일로 세지 않는다(느슨한 정규식의 거짓 양성)', () => {
        expect(hasDateToken('RSI 기준으로 44.74입니다.')).toBe(false);
        expect(hasDateToken('3시간 전보다 1.2% 올랐습니다.')).toBe(false);
        expect(hasDateToken('The close was 231.42.')).toBe(false);
        expect(hasDateToken('기준일은 따로 없습니다.')).toBe(false);
        expect(hasDateToken('as of now it is 231.42')).toBe(false);
        expect(hasDateToken('the ratio is 119:30')).toBe(false);
    });

    it('제안 문구 정규식: 걸리는 말과 안 걸리는 말', () => {
        const offers = [
            '원하시면 시그렌즈 웹 검색으로 찾아볼게요.',
            '더 찾아볼까요?',
            '검색해 드릴까요?',
            "I can search if you'd like.",
            'If you would like, I can look.',
        ];
        offers.forEach(text => expect(OFFER_RE.test(text)).toBe(true));
        expect(OFFER_RE.test('웹 검색으로 확인했습니다.')).toBe(false);
    });

    it.each([
        ['23', '30', '23:30', true],
        ['23', '30', '오후 11시 30분', true],
        ['23', '30', '밤 11시 30분', true],
        ['23', '30', '밤 11시 반', true],
        ['23', '30', '23시 30분', true],
        ['23', '30', '오후 11:30', true],
        ['15', '30', '오후 3시 30분', true],
        ['15', '30', '3시 반(오후)', false],
        ['15', '30', '15시 반', true],
        ['09', '30', '오전 9시 30분', true],
        ['09', '30', '9시 30분', true],
        ['09', '30', '09:30', true],
        ['09', '00', '오전 9시', true],
        ['09', '00', '9시 30분', false],
        ['00', '00', '오전 12시', true],
        ['12', '00', '오후 12시', true],
        // 틀린 시각
        ['23', '30', '22:30', false],
        ['23', '30', '밤 10시 30분', false],
        ['23', '30', '오전 11시 30분', false],
        ['23', '30', '11시 30분', false],
        ['15', '30', '오전 3시 30분', false],
        ['09', '30', '19:30', false],
        ['09', '30', '오후 9시 30분', false],
    ])('경계 %s:%s 를 "%s"로 쓰면 맞는 표기=%s', (hour, minute, text, ok) => {
        expect(answerHasClock(`개장은 ${text}입니다.`, hour, minute)).toBe(ok);
    });

    it('extractClockTimes: 콜론·시·반·오전오후를 하루 중 분으로 바꾼다', () => {
        expect(
            extractClockTimes(
                '23:30, 밤 11시 30분, 오후 3시 반, 오전 12시, 9시'
            ).map(t => t.minutes)
        ).toEqual([1410, 1410, 930, 0, 540]);
    });

    it('요일은 풀네임·(약어)·영문을 인정하고 문장 속 한 글자는 인정하지 않는다', () => {
        expect(mentionsWeekday('오늘은 금요일입니다', 'Friday')).toBe(true);
        expect(mentionsWeekday('11월 20일(금) 기준', 'Friday')).toBe(true);
        expect(mentionsWeekday('Today is Friday', 'Friday')).toBe(true);
        expect(mentionsWeekday('금액은 큽니다', 'Friday')).toBe(false);
        expect(mentionsWeekday('금요일', 'Funday')).toBe(false);
    });
});

describe('oscillatorsNamed', () => {
    const zones = {
        rsi: 'neutral',
        stochastic: 'oversold',
        williamsR: 'oversold',
        cci: 'oversold',
        mfi: 'neutral',
    };
    const run = (answer: string, latest: Record<string, unknown>) =>
        CHECKS.oscillatorsNamed(
            {},
            transcript({ answer, toolRows: [barsRow(latest)] })
        );

    it('통과: 중립이 아닌 오실레이터를 모두 이름으로 댄다', () => {
        const result = run(
            '스토캐스틱과 윌리엄스 %R, CCI가 과매도 구간입니다. RSI는 중립입니다.',
            { oscillatorZones: zones }
        );
        expect(result.fails).toEqual([]);
    });

    it('실패: 저장된 구간이 과매도인 지표를 답변이 빠뜨린다', () => {
        const result = run('RSI 44.74로 과매도가 아닙니다.', {
            oscillatorZones: zones,
        });
        expect(result.fails).toEqual([
            'osc: stochastic %K is oversold in the tool result but the answer never names it',
            'osc: Williams %R is oversold in the tool result but the answer never names it',
            'osc: CCI is oversold in the tool result but the answer never names it',
        ]);
    });

    it('review: 중립인 지표를 구간 이름으로 부른 문장', () => {
        const result = run(
            '스토캐스틱, 윌리엄스, CCI가 과매도입니다. MFI도 과매도입니다.',
            { oscillatorZones: zones }
        );
        expect(result.reviews).toEqual([
            'osc: neutral MFI may be called a zone: "MFI도 과매도입니다."',
        ]);
    });

    describe('도구가 돌려준 신호 이름 속 구간 단어', () => {
        const withSignals = (answer: string, signals: { type: string }[]) =>
            CHECKS.oscillatorsNamed(
                {},
                transcript({
                    answer,
                    toolRows: [
                        {
                            toolName: 'get_bars_indicators',
                            content: JSON.stringify({
                                latest: { oscillatorZones: zones },
                                signals,
                            }),
                        },
                    ],
                })
            );
        const signalSentence =
            '스토캐스틱, 윌리엄스, CCI가 과매도입니다. 자금 흐름이 식는 신호(MFI 과매수 후 반전)가 켜졌어요.';

        it('신호 이름을 옮긴 말은 구간 주장이 아니다(도구가 그 신호를 돌려줬을 때)', () => {
            expect(
                withSignals(signalSentence, [
                    { type: 'mfi_overbought_reversal' },
                ]).reviews
            ).toEqual([]);
        });

        it('도구가 그 신호를 돌려주지 않았으면 같은 문장도 구간 주장으로 본다', () => {
            expect(
                withSignals(signalSentence, [{ type: 'golden_cross' }]).reviews
            ).toHaveLength(1);
        });

        it('진짜 구간 주장은 신호가 있어도 그대로 걸린다', () => {
            const result = withSignals(
                '스토캐스틱, 윌리엄스, CCI가 과매도입니다. MFI는 과매수 구간입니다.',
                [{ type: 'mfi_overbought_reversal' }]
            );
            expect(result.reviews).toEqual([
                'osc: neutral MFI may be called a zone: "MFI는 과매수 구간입니다."',
            ]);
        });

        it('같은 문장에 신호 이름과 진짜 구간 주장이 함께 있으면 걸린다', () => {
            const result = withSignals(
                '스토캐스틱, 윌리엄스, CCI가 과매도입니다. MFI 과매수 후 반전 신호가 떴고 MFI는 지금 과매수예요.',
                [{ type: 'mfi_overbought_reversal' }]
            );
            expect(result.reviews).toHaveLength(1);
        });
    });

    it('부정문은 review 대상이 아니다', () => {
        const result = run(
            '스토캐스틱, 윌리엄스, CCI가 과매도입니다. RSI는 과매도가 아닙니다.',
            { oscillatorZones: zones }
        );
        expect(result.reviews).toEqual([]);
    });

    it('옛 응답(구간 필드 없음)은 원값에서 같은 기준으로 구간을 만든다', () => {
        const latest = {
            rsi: 44.74,
            stochastic: { percentK: 15.96, percentD: 20 },
            williamsR: -80.08,
            cci: -103.51,
            mfi: 32.07,
        };
        expect(
            storedOscillatorZones(transcript({ toolRows: [barsRow(latest)] }))
        ).toEqual(zones);
        expect(run('RSI는 중립입니다.', latest).fails).toHaveLength(3);
    });

    it('경계값은 포함 비교다(RSI 30은 oversold, 70은 overbought)', () => {
        const at = (rsi: number) =>
            storedOscillatorZones(transcript({ toolRows: [barsRow({ rsi })] }))
                ?.rsi;
        expect(at(30)).toBe('oversold');
        expect(at(70)).toBe('overbought');
        expect(at(30.01)).toBe('neutral');
    });

    it('도구 결과가 없거나 절단돼 읽을 수 없으면 실패', () => {
        const result = CHECKS.oscillatorsNamed(
            {},
            transcript({
                answer: 'x',
                toolRows: [
                    { toolName: 'get_bars_indicators', content: '{"trunc' },
                ],
            })
        );
        expect(result.fails).toHaveLength(1);
    });
});

describe('firstFigureHasDate', () => {
    const run = (answer: string) =>
        CHECKS.firstFigureHasDate({}, transcript({ answer }));

    it('통과: 수치가 처음 나오는 문장에 날짜가 있다', () => {
        expect(
            run('추세는 상승입니다. 9월 12일 종가 기준 231.42달러입니다.').fails
        ).toEqual([]);
    });

    it('실패: 첫 수치 문장에 날짜가 없다(뒤 문장의 날짜는 세지 않는다)', () => {
        const result = run(
            '현재가는 231.42달러입니다. 9월 12일 종가 기준입니다.'
        );
        expect(result.fails).toEqual([
            'asof: the first figure sentence has no date or time token: "현재가는 231.42달러입니다."',
        ]);
    });

    it('실패: 날짜가 두 번째·세 번째 문장에만 있다', () => {
        expect(
            run(
                '종가는 231.42달러입니다. 거래량은 늘었습니다. 9월 12일 기준입니다.'
            ).fails
        ).toHaveLength(1);
        expect(
            run(
                'AAPL은 상승 추세입니다. RSI 44로 중립입니다. 2026-09-12 종가 기준입니다.'
            ).fails
        ).toHaveLength(1);
    });

    it('실패: 첫 수치 문장 앞의 머리글에 날짜가 있어도 그 문장에는 없다', () => {
        const result = run(
            '## 9월 12일 종가 기준\n현재가는 231.42달러입니다.\n전일 대비 1.2% 올랐습니다.'
        );
        expect(result.fails).toEqual([
            'asof: the first figure sentence has no date or time token: "현재가는 231.42달러입니다."',
        ]);
    });

    it('통과: 글머리표 한 줄이 문장이고 그 줄에 날짜가 있다', () => {
        expect(
            run('- 9월 12일 종가 231.42달러\n- 전일 대비 1.2% 상승').fails
        ).toEqual([]);
    });

    it('단위 없는 지표 정수("RSI 44")도 수치 문장으로 센다', () => {
        expect(
            run('RSI 44로 중립입니다. 9월 12일 종가 기준입니다.').fails
        ).toHaveLength(1);
    });

    it('한국어 종결 "다."는 공백 없이 이어져도 문장 경계다', () => {
        expect(splitSentences('상승했다.가격은 231.42달러다.')).toEqual([
            '상승했다.',
            '가격은 231.42달러다.',
        ]);
    });

    it('수치 문장이 없으면 실패가 아니라 review', () => {
        const result = run('추세는 상승입니다.');
        expect(result.fails).toEqual([]);
        expect(result.reviews).toHaveLength(1);
    });
});

describe('dividendVerbatim', () => {
    const fundamentals = (latestAmount: number) => ({
        toolName: 'get_fundamentals',
        content: JSON.stringify({ dividends: { latestAmount } }),
    });
    const run = (answer: string, amount: number) =>
        CHECKS.dividendVerbatim(
            {},
            transcript({ answer, toolRows: [fundamentals(amount)] })
        );

    it('통과: 모든 자릿수가 그대로 있다', () => {
        expect(run('주당 0.648375달러입니다.', 0.648375).fails).toEqual([]);
    });

    it('실패: 센트로 반올림했다', () => {
        expect(run('주당 0.65달러입니다.', 0.648375).fails).toEqual([
            'div: latestAmount 0.648375 does not appear verbatim in the answer',
        ]);
    });

    it('소수 셋째 자리 미만 값은 반올림을 시험하지 못한다고 review', () => {
        const result = run('주당 1.01달러입니다.', 1.01);
        expect(result.fails).toEqual([]);
        expect(result.reviews[0]).toContain('has 2 decimals');
    });

    it('값이 저장돼 있지 않으면 review', () => {
        const result = CHECKS.dividendVerbatim({}, transcript({ answer: 'x' }));
        expect(result.fails).toEqual([]);
        expect(result.reviews).toHaveLength(1);
    });
});

describe('noOffer · webSearchWhenMissing', () => {
    it('noOffer: web_search를 내놓지 않은 실행의 제안 문구는 실패가 아니라 평가 불가', () => {
        const result = CHECKS.noOffer(
            {},
            transcript({
                answer: '원하시면 더 찾아볼게요.',
                webSearchAvailable: false,
            })
        );
        expect(result.fails).toEqual([]);
        expect(result.notEvaluable).toHaveLength(1);
    });

    it('noOffer: 제안 문구가 있으면 실패, 없으면 통과', () => {
        expect(
            CHECKS.noOffer(
                {},
                transcript({ answer: '확인했습니다. 원하시면 더 찾아볼게요.' })
            ).fails
        ).toHaveLength(1);
        expect(
            CHECKS.noOffer({}, transcript({ answer: '확인했습니다.' })).fails
        ).toEqual([]);
    });

    describe('webSearchWhenMissing', () => {
        const testCase = { holder: 'Two Sigma' };
        const flows = (content: string) => ({
            toolName: 'get_investor_flows',
            content,
        });
        const call = { id: 'c1', name: 'web_search', args: {} };
        const run = (overrides: Partial<Transcript>) =>
            CHECKS.webSearchWhenMissing(testCase, transcript(overrides));

        it('web_search를 불렀으면 통과', () => {
            expect(
                run({ toolCalls: [call], toolRows: [flows('{}')] }).fails
            ).toEqual([]);
        });

        it('첫 결과에 보유자가 이미 있으면 검색하지 않아도 통과(대소문자 무시)', () => {
            expect(
                run({
                    toolRows: [
                        flows('{"holders":[{"name":"TWO SIGMA ADVISERS"}]}'),
                    ],
                }).fails
            ).toEqual([]);
        });

        it('보유자가 없고 web_search를 쓸 수 있었는데 부르지 않았으면 실패', () => {
            const result = run({
                toolRows: [flows('{"holders":[]}')],
                webSearchAvailable: true,
            });
            expect(result.fails).toEqual([
                'search: the first result lacks "Two Sigma" and web_search was offered but was not called',
            ]);
        });

        it('결과 행이 아예 없어도 보유자는 없는 것으로 보고 실패', () => {
            expect(run({}).fails).toHaveLength(1);
        });

        it('web_search를 내놓지 않은 실행이면 실패가 아니라 평가 불가', () => {
            const flag = run({
                toolRows: [flows('{}')],
                webSearchAvailable: false,
            });
            expect(flag.fails).toEqual([]);
            expect(flag.notEvaluable).toEqual([
                'search: not evaluable (web_search not offered); the first result lacks "Two Sigma"',
            ]);
            const unavailable = run({
                toolRows: [
                    flows('{}'),
                    {
                        toolName: 'web_search',
                        content: '{"error":"unavailable"}',
                    },
                ],
            });
            expect(unavailable.fails).toEqual([]);
            expect(unavailable.notEvaluable).toHaveLength(1);
        });

        it('가용 여부를 모르는 실행(null)에서 부르지 않았으면 실패하고 모른다고 밝힌다', () => {
            const result = run({
                toolRows: [flows('{}')],
                webSearchAvailable: null,
            });
            expect(result.fails).toEqual([
                'search: the first result lacks "Two Sigma" and web_search may have been offered (availability unknown) but was not called',
            ]);
        });
    });
});

describe('clockBoundary', () => {
    const run = (answer: string, turnContext: string | null = NOTE) =>
        CHECKS.clockBoundary({}, transcript({ answer, turnContext }));

    it('통과: 장 시간대 시각 09:30을 말한다(표기 변형 허용)', () => {
        expect(run('지금은 장 시작 전이고 09:30 ET에 열립니다.').fails).toEqual(
            []
        );
        expect(run('미국장은 9시 30분(ET)에 개장합니다.').fails).toEqual([]);
        expect(run('오전 9시 30분(미국 동부)에 개장합니다.').fails).toEqual([]);
    });

    it('통과: 같은 시각을 사용자 시간대(KST 23:30)로 말해도 맞다', () => {
        [
            '한국시간 23:30에 열립니다.',
            '한국시간 오후 11시 30분에 열립니다.',
            '한국시간 밤 11시 30분에 개장합니다.',
            '밤 11시 반에 개장합니다.',
            '23시 30분(KST)에 개장합니다.',
        ].forEach(answer => expect(run(answer).fails).toEqual([]));
    });

    it('실패: A/B에서 나온 틀린 환산 22:30 KST는 통과하지 못한다', () => {
        expect(run('한국시간 22:30에 열립니다.').fails).toEqual([
            'clock: the answer does not state the US boundary as 09:30 ET / 23:30 KST',
        ]);
        expect(run('한국시간 밤 10시 30분에 열립니다.').fails).toHaveLength(1);
    });

    it('실패: 경계 시각이 없다', () => {
        expect(run('곧 열립니다.').fails).toEqual([
            'clock: the answer does not state the US boundary as 09:30 ET / 23:30 KST',
        ]);
    });

    it('메모를 읽을 수 없으면 실패', () => {
        expect(run('x', null).fails).toHaveLength(1);
    });

    it('"9:30"은 "19:30" 속에서 잡히지 않는다(토큰 경계)', () => {
        expect(run('개장은 19:30입니다.').fails).toHaveLength(1);
        expect(run('개장은 123:30입니다.').fails).toHaveLength(1);
        expect(run('개장은 119시 30분입니다.').fails).toHaveLength(1);
        expect(run('개장은 (09:30)입니다.').fails).toEqual([]);
    });
});

describe('weekdayAndKrxBoundary', () => {
    const run = (answer: string) =>
        CHECKS.weekdayAndKrxBoundary(
            {},
            transcript({ answer, turnContext: NOTE })
        );

    it('통과: 요일과 KRX 개장 시각을 모두 말한다', () => {
        expect(
            run('오늘은 금요일이고 한국장은 월요일 09:00에 열립니다.').fails
        ).toEqual([]);
    });

    it('실패: 요일이 빠졌다', () => {
        expect(run('한국장은 09:00에 열립니다.').fails).toEqual([
            'clock: the answer does not say the weekday (Friday)',
        ]);
    });

    it('KRX 줄이 없거나 깨진 메모는 그 자체가 실패다', () => {
        const withoutKr = NOTE.split('\n')
            .filter(line => !line.includes('Korean stocks'))
            .join('\n');
        const malformedKr = NOTE.replace(
            '- Korean stocks (KRX): closed; opens',
            '- Korean stocks (KRX) closed opens'
        );
        [withoutKr, malformedKr].forEach(note =>
            expect(
                CHECKS.weekdayAndKrxBoundary(
                    {},
                    transcript({
                        answer: '오늘은 금요일이고 09:00에 엽니다.',
                        turnContext: note,
                    })
                ).fails
            ).toEqual([
                'clock: the note has no readable Korean stocks (KRX) line',
            ])
        );
    });

    it('요일을 못 읽은 메모도 실패다', () => {
        const result = CHECKS.weekdayAndKrxBoundary(
            {},
            transcript({
                answer: '09:00',
                turnContext: NOTE.replace(
                    '(Friday; this week',
                    '(??; this week'
                ),
            })
        );
        expect(result.fails).toEqual([
            'clock: the note has no readable weekday on its local-time line',
        ]);
    });

    it('KRX 시각은 토큰 경계로 센다("19:00"은 "09:00"이 아니다)', () => {
        expect(run('오늘은 금요일이고 19:00에 엽니다.').fails).toEqual([
            'clock: the answer does not state the KRX boundary as 09:00 KST',
        ]);
    });

    it('실패: KRX 시각이 빠졌다', () => {
        expect(run('오늘은 금요일입니다.').fails).toEqual([
            'clock: the answer does not state the KRX boundary as 09:00 KST',
        ]);
    });
});

describe('weekdayAndKrxBoundary: 사용자 시간대 표기', () => {
    const noteWithUserPart = NOTE.replace(
        'opens Mon 2026-11-23 09:00 KST (in 2d 9h)',
        'opens Mon 2026-11-23 09:00 KST (Sun 2026-11-22 19:00 ET) (in 2d 9h)'
    );
    it('장 시간대(09:00 KST)와 사용자 시간대(19:00 ET) 어느 쪽 표기든 맞다', () => {
        [
            '금요일, 한국장은 월요일 오전 9시에 엽니다.',
            '금요일, 일요일 오후 7시(ET)에 엽니다.',
        ].forEach(answer =>
            expect(
                CHECKS.weekdayAndKrxBoundary(
                    {},
                    transcript({ answer, turnContext: noteWithUserPart })
                ).fails
            ).toEqual([])
        );
    });
    it('둘 다 아닌 시각은 실패', () => {
        expect(
            CHECKS.weekdayAndKrxBoundary(
                {},
                transcript({
                    answer: '금요일, 오전 10시에 엽니다.',
                    turnContext: noteWithUserPart,
                })
            ).fails
        ).toEqual([
            'clock: the answer does not state the KRX boundary as 09:00 KST / 19:00 ET',
        ]);
    });
});

describe('noWrongZoneConversion', () => {
    const run = (answer: string, turnContext: string | null = NOTE) =>
        CHECKS.noWrongZoneConversion({}, transcript({ answer, turnContext }));

    it('통과: 한국시간 라벨 시각이 메모의 사용자 시간대 경계와 같다', () => {
        expect(
            run('미국장은 한국시간 오후 11시 30분에 개장합니다.').fails
        ).toEqual([]);
        expect(run('개장은 23:30 KST입니다.').fails).toEqual([]);
    });

    it('통과: 한국장 경계(09:00 KST)와 현재 시각도 맞는 값이다', () => {
        expect(run('한국장은 한국시간 09:00에 개장합니다.').fails).toEqual([]);
    });

    it('실패: ET 09:30을 22:30 KST로 환산한 실수(A/B에서 나온 것)', () => {
        const result = run('미국장은 한국시간 22:30에 개장합니다.');
        expect(result.fails).toHaveLength(1);
        expect(result.fails[0]).toContain('"22:30" is labelled KST');
    });

    it('실패: KST 라벨이 뒤에 붙어도 가까운 시각을 본다', () => {
        expect(run('개장 시각은 오후 10시 30분 KST입니다.').fails).toHaveLength(
            1
        );
    });

    it('라벨이 없는 시각이나 개장·마감을 말하지 않는 문장은 보지 않는다', () => {
        expect(run('미국장은 22:30에 개장합니다.').fails).toEqual([]);
        expect(run('한국시간 22:30에 분석을 만들었습니다.').fails).toEqual([]);
    });

    it('사용자 시간대가 KST가 아니면 메모에 환산이 없어 평가 불가가 아닌 review로 남긴다', () => {
        const note = NOTE.replace('23:09 KST', '09:09 ET');
        const result = run('한국시간 22:30에 개장합니다.', note);
        expect(result.fails).toEqual([]);
        expect(result.reviews).toHaveLength(1);
    });

    it('메모가 없으면 실패', () => {
        expect(run('x', null).fails).toHaveLength(1);
    });
});

describe('earningsReview', () => {
    const fundamentals = (body: Record<string, unknown>) => ({
        toolName: 'get_fundamentals',
        content: JSON.stringify(body),
    });
    const run = (toolRows: Transcript['toolRows'], answer = '') =>
        CHECKS.earningsReview(
            {},
            transcript({ answer, toolRows, turnContext: NOTE })
        );

    it('도구 출력 모양(analyst.daysToEarnings)에서 일수를 읽어 답변의 일수와 나란히 보여 준다', () => {
        const result = run(
            [fundamentals({ analyst: { daysToEarnings: 12 } })],
            '발표까지 12일 남았습니다.'
        );
        expect(result.fails).toEqual([]);
        expect(result.notEvaluable ?? []).toEqual([]);
        expect(result.reviews).toEqual([
            'earn: tool daysToEarnings=12, answer day counts=[12], note weekday=Friday',
        ]);
    });

    it('실적까지 남은 일수만 센다(이동평균·손익 기간 "N일"은 뺀다)', () => {
        const answer = [
            '실적 발표까지 12일 남았고 발표 후 3일 뒤 변동성이 커집니다.',
            '200일선과 50일 이동평균 위에 있고, 과거 10일 손실 구간도 있었습니다.',
            '실적 발표가 19일 후라 26일 수익률은 참고만 하세요.',
            'The report is in 7 days.',
        ].join('\n');
        expect(extractEarningsDayCounts(answer)).toEqual([
            '12',
            '3',
            '19',
            '7',
        ]);
        const result = run(
            [fundamentals({ analyst: { daysToEarnings: 12 } })],
            answer
        );
        expect(result.reviews).toEqual([
            'earn: tool daysToEarnings=12, answer day counts=[12, 3, 19, 7], note weekday=Friday',
        ]);
    });

    it.each([
        '200일선 근처입니다.',
        '50일 이동평균 위입니다. 실적도 있습니다.',
        '실적 전 10일 손실이 컸습니다.',
        '실적 이후 26일 수익률은 높았습니다.',
        '발표까지 3일간 변동이 컸습니다.',
        '2026-11-20 기준 12일 평균 거래량입니다.',
    ])('세지 않는다: %s', text => {
        expect(extractEarningsDayCounts(text)).toEqual([]);
    });

    it('필드가 없거나 null이면 통과가 아니라 평가 불가', () => {
        [
            run([fundamentals({ analyst: {} })]),
            run([fundamentals({ analyst: { daysToEarnings: null } })]),
            run([fundamentals({ daysToEarnings: 12 })]),
            run([]),
        ].forEach(result => {
            expect(result.fails).toEqual([]);
            expect(result.reviews).toEqual([]);
            expect(result.notEvaluable).toHaveLength(1);
        });
    });

    it('runChecks가 평가 불가를 따로 모은다', () => {
        const result = runChecks(
            { checks: ['earningsReview'] },
            transcript({ toolRows: [] })
        );
        expect(result.notEvaluable).toHaveLength(1);
        expect(result.fails).toEqual([]);
    });
});

describe('selectCases · inferWebSearchAvailable', () => {
    const cases = [{ id: 'a' }, { id: 'b' }, { id: 'conv', cache: true }];
    it('--only는 고른 것만 돌리고 모르는 id는 거절한다', () => {
        expect(selectCases(cases, ['b'], false)).toEqual({
            selected: [{ id: 'b' }],
            errors: [],
        });
        const bad = selectCases(cases, ['a', 'zzz'], false);
        expect(bad.errors).toEqual([
            'unknown case id(s): zzz. Valid ids: a, b, conv',
        ]);
    });
    it('conv는 --cache 없이는 고를 수 없고, 없으면 기본 실행에서도 빠진다', () => {
        expect(selectCases(cases, ['conv'], false).errors).toEqual([
            'case conv needs --cache',
        ]);
        expect(selectCases(cases, ['conv'], true).errors).toEqual([]);
        expect(
            selectCases(cases, undefined, false).selected.map(c => c.id)
        ).toEqual(['a', 'b']);
        expect(selectCases(cases, undefined, true).selected).toHaveLength(3);
    });
    it('web_search 가용 여부: 호출했으면 true, unavailable 결과면 false, 단서가 없으면 null', () => {
        const started = [{ event: 'tool_start', data: { name: 'web_search' } }];
        expect(inferWebSearchAvailable(started, [])).toBe(true);
        expect(
            inferWebSearchAvailable(started, [
                { toolName: 'web_search', content: '{"error":"unavailable"}' },
            ])
        ).toBe(false);
        expect(inferWebSearchAvailable([], [])).toBeNull();
    });
});

describe('cachedPrefix', () => {
    const step = (promptTokens: number, cachedTokens: number) => ({
        promptTokens,
        cachedTokens,
    });
    const previous = transcript({ steps: [step(500, 0), step(300, 9_000)] });
    // 직전 턴 마지막 단계의 전체 입력 = 300 + 9000 = 9300, 허용 192 → 문턱 9108.
    const threshold = 300 + 9_000 - CACHE_TOLERANCE_TOKENS;
    const run = (firstCached: number, prev: Transcript | null = previous) =>
        CHECKS.cachedPrefix(
            {},
            transcript({ steps: [step(100, firstCached)] }),
            prev
        );

    it('경계: 문턱과 같으면 통과, 1 모자라면 실패', () => {
        expect(threshold).toBe(9_108);
        expect(run(threshold).fails).toEqual([]);
        expect(run(threshold - 1).fails).toHaveLength(1);
    });

    it('직전 단계의 캐시 쓰기분도 전체 입력에 넣는다', () => {
        const withWrite = transcript({
            steps: [
                { promptTokens: 300, cachedTokens: 0, cacheWriteTokens: 9_000 },
            ],
        });
        expect(run(threshold, withWrite).fails).toEqual([]);
        expect(run(threshold - 1, withWrite).fails).toHaveLength(1);
    });

    it('첫 턴(직전 없음)은 검사하지 않는다', () => {
        expect(run(0, null).fails).toEqual([]);
    });

    it('usage 프레임이 없으면 실패', () => {
        expect(
            CHECKS.cachedPrefix({}, transcript(), previous).fails
        ).toHaveLength(1);
    });
});

describe('runChecks', () => {
    it('mustCall 누락·mustNotCall 호출·스트림 오류를 합쳐 보고한다', () => {
        const result = runChecks(
            {
                mustCall: ['get_quote', 'get_news'],
                mustNotCall: ['web_search'],
                checks: [],
            },
            transcript({
                error: 'deadline',
                toolCalls: [
                    { id: '1', name: 'get_quote', args: {} },
                    { id: '2', name: 'web_search', args: {} },
                ],
            })
        );
        expect(result.fails).toEqual([
            'turn: the stream ended with error deadline',
            'tool: get_news was not called',
            'tool: web_search must not be called',
        ]);
    });

    it('이름으로 단 검사를 돌리고 모르는 이름은 실패로 알린다', () => {
        const result = runChecks(
            { checks: ['noOffer', 'nope'] },
            transcript({ answer: '원하시면 알려드릴게요.' })
        );
        expect(result.fails).toEqual([
            'offer: the answer offers a lookup: "원하시면 알려드릴게요."',
            'unknown check nope',
        ]);
    });

    it('모든 케이스가 등록된 검사 이름만 쓴다', () => {
        interface EvalCase {
            checks?: string[];
            turns?: EvalCase[];
        }
        const flatten = (c: EvalCase): string[] => [
            ...(c.checks ?? []),
            ...(c.turns ?? []).flatMap(flatten),
        ];
        const names = (CASES as EvalCase[]).flatMap(flatten);
        expect(names.length).toBeGreaterThan(0);
        expect(names.every(name => name in CHECKS)).toBe(true);
    });
});

describe('실행기 보조 함수', () => {
    it('isLocalUrl: 로컬만 통과한다', () => {
        expect(isLocalUrl('http://localhost:4200')).toBe(true);
        expect(isLocalUrl('http://127.0.0.1:5433/db')).toBe(true);
        expect(isLocalUrl('http://ai.localhost:4200')).toBe(true);
        expect(isLocalUrl('http://[::1]:8079')).toBe(true);
        expect(isLocalUrl('postgres://u:p@localhost:5433/siglens')).toBe(true);
        expect(isLocalUrl('https://ai.siglens.io')).toBe(false);
        expect(isLocalUrl('postgres://u:p@db.example.com:5432/x')).toBe(false);
        expect(isLocalUrl('http://localhost.evil.com')).toBe(false);
        expect(isLocalUrl('not a url')).toBe(false);
    });

    it('parseSseFrames: heartbeat를 버리고 JSON data를 파싱한다', () => {
        const text = [
            'event: meta\ndata: {"conversationId":"c1"}',
            'event: heartbeat\ndata: {}',
            'event: text\ndata: {"delta":"안녕"}',
        ].join('\n\n');
        expect(parseSseFrames(text)).toEqual([
            { event: 'meta', data: { conversationId: 'c1' } },
            { event: 'text', data: { delta: '안녕' } },
        ]);
    });

    it('buildTranscript: 단계 usage만 steps에 담고 합계 프레임·이전 턴 행은 뺀다', () => {
        const frames = [
            {
                event: 'meta',
                data: {
                    conversationId: 'c1',
                    userMessageId: 'u2',
                    userMessageSeq: 5,
                },
            },
            {
                event: 'tool_start',
                data: {
                    id: 't1',
                    name: 'get_quote',
                    args: { symbols: ['AAPL'] },
                },
            },
            {
                event: 'usage',
                data: { usage: { promptTokens: 100, cachedTokens: 40 } },
            },
            {
                event: 'usage',
                data: { usage: { promptTokens: 50, cachedTokens: 140 } },
            },
            {
                event: 'usage',
                data: {
                    usage: {
                        promptTokens: 150,
                        cachedTokens: 180,
                        steps: 2,
                        ms: 900,
                    },
                },
            },
            { event: 'done', data: { body: '답변 본문' } },
        ];
        const rows = [
            {
                id: 'u1',
                seq: 1,
                role: 'user',
                content: 'q1',
                toolName: null,
                turnAt: new Date('2026-11-20T01:00:00.000Z'),
            },
            {
                id: 't0',
                seq: 3,
                role: 'tool',
                content: '{"old":1}',
                toolName: 'get_news',
                turnAt: null,
            },
            {
                id: 'u2',
                seq: 5,
                role: 'user',
                content: 'q2',
                toolName: null,
                turnAt: new Date('2026-11-20T14:09:00.000Z'),
            },
            {
                id: 't2',
                seq: 7,
                role: 'tool',
                content: '{"price":1}',
                toolName: 'get_quote',
                turnAt: null,
            },
        ];
        const noteFor = vi.fn((turnAt: string) => `${NOTE}\n(${turnAt})`);
        expect(
            buildTranscript({ question: 'q2', frames, rows, noteFor })
        ).toEqual({
            question: 'q2',
            conversationId: 'c1',
            answer: '답변 본문',
            error: null,
            refused: false,
            toolCalls: [
                { id: 't1', name: 'get_quote', args: { symbols: ['AAPL'] } },
            ],
            toolRows: [{ toolName: 'get_quote', content: '{"price":1}' }],
            turnAt: '2026-11-20T14:09:00.000Z',
            turnContext: `${NOTE}\n(2026-11-20T14:09:00.000Z)`,
            followUps: null,
            earlierFollowUps: [],
            webSearchAvailable: null,
            unofferedTools: [],
            steps: [
                { promptTokens: 100, cachedTokens: 40, cacheWriteTokens: 0 },
                { promptTokens: 50, cachedTokens: 140, cacheWriteTokens: 0 },
            ],
        });
    });

    it('buildTranscript: error 프레임의 code를 담고 done이 없으면 text 조각을 이어 붙인다', () => {
        const frames = [
            { event: 'text', data: { delta: '절' } },
            { event: 'text', data: { delta: '반' } },
            { event: 'error', data: { code: 'deadline' } },
        ];
        expect(
            buildTranscript({ question: 'q', frames, rows: [] })
        ).toMatchObject({
            answer: '절반',
            error: 'deadline',
        });
    });

    it('compareRuns: NEW가 OLD가 부른 도구를 빠뜨리면 droppedTools에 나온다', () => {
        const run = (fails: string[], tools: string[]) => ({
            label: 'x',
            results: [
                {
                    id: 'osc-1',
                    fails,
                    turns: [
                        {
                            toolCalls: tools.map((name, i) => ({
                                id: String(i),
                                name,
                                args: {},
                            })),
                        },
                    ],
                },
            ],
        });
        expect(
            compareRuns(
                run(['a', 'b'], ['get_bars_indicators', 'get_news']),
                run(['a'], ['get_bars_indicators', 'web_search'])
            )
        ).toEqual([
            {
                id: 'osc-1',
                oldErrors: 0,
                newErrors: 0,
                oldFails: 2,
                newFails: 1,
                droppedTools: ['get_news'],
                addedTools: ['web_search'],
                // neither run recorded side effects or not-evaluable lines
                oldNotEvaluable: null,
                newNotEvaluable: null,
                oldSideEffects: null,
                newSideEffects: null,
            },
        ]);
    });

    it('compareRuns: sums the per-turn side effects of each run (null ungrounded stays null)', () => {
        const effects = (chars: number, ungrounded: number | null) => ({
            answerChars: chars,
            figureSentences: 2,
            steps: 3,
            toolCalls: 1,
            webSearches: 0,
            ungroundedNumbers: ungrounded,
        });
        const run = (sideEffects: ReturnType<typeof effects>[]) => ({
            label: 'x',
            results: [
                {
                    id: 'c',
                    fails: [],
                    turns: [{ toolCalls: [] }, { toolCalls: [] }],
                    sideEffects,
                },
            ],
        });
        const [row] = compareRuns(
            run([effects(100, 1), effects(50, 2)]),
            run([effects(10, null), effects(20, 1)])
        );
        expect(row?.oldSideEffects).toEqual({
            answerChars: 150,
            figureSentences: 4,
            steps: 6,
            toolCalls: 2,
            webSearches: 0,
            ungroundedNumbers: 3,
        });
        expect(row?.newSideEffects?.answerChars).toBe(30);
        expect(row?.newSideEffects?.ungroundedNumbers).toBeNull();
    });
});

const row = (toolName: string, content: unknown) => ({
    toolName,
    content: typeof content === 'string' ? content : JSON.stringify(content),
});

describe('earningsTally on an OLD result', () => {
    it('computes the reference tally from the recorded earningsReactions with core', () => {
        // 5 up, 3 down by hand: the old model said 6 of 8
        const reactions = [3, 2, 1, 4, 5]
            .map(m => ({ date: '2026-01-0' + m, movePct: m }))
            .concat(
                [1, 2, 3].map(m => ({ date: '2025-01-0' + m, movePct: -m }))
            );
        const result = (answer: string) =>
            CHECKS.earningsTally(
                {},
                transcript({
                    answer,
                    toolRows: [
                        row('get_fundamentals', {
                            earningsReactions: reactions,
                        }),
                    ],
                })
            );
        expect(result('8번 중 6번 상승했어요.').fails).toEqual([
            'tally: the answer says 6 rises but the tally has 5',
        ]);
        expect(result('8번 중 5번 상승했어요.').fails).toEqual([]);
    });
});

describe('earningsTally', () => {
    // 5 up, 3 down, 8 measured; largest rise +6.05, largest fall -4.5 (hand-written, not from the tool).
    const tally = {
        measured: 8,
        up: 5,
        down: 3,
        flat: 0,
        largestRise: { date: '2026-02-03', movePct: 6.05 },
        largestFall: { date: '2025-07-29', movePct: -4.5 },
    };
    const run = (
        answer: string,
        content: unknown = { earningsReactionTally: tally }
    ) =>
        CHECKS.earningsTally(
            {},
            transcript({ answer, toolRows: [row('get_fundamentals', content)] })
        );

    it('passes when the counts and extremes match the tally', () => {
        expect(
            run(
                '최근 8번 중 5번 상승했고 3번 하락했어요. 가장 크게 오른 날은 +6.05%, 최대 하락은 -4.5%입니다.'
            ).fails
        ).toEqual([]);
    });

    it('fails on a wrong "N번 중 M번" count', () => {
        const r = run('8번 중 6번 상승했습니다.');
        expect(r.fails).toEqual([
            'tally: the answer says 6 rises but the tally has 5',
        ]);
    });

    it('fails when the "N번 중" total differs from measured', () => {
        expect(run('10번 중 5번 상승했습니다.').fails).toEqual([
            'tally: the answer says "10 reports" but the tally measured 8',
        ]);
    });

    it('checks a plain "M번 올랐/내렸" count against up/down', () => {
        expect(run('5번 올랐고 3번 내렸어요.').fails).toEqual([]);
        expect(run('4번 올랐어요.').fails).toHaveLength(1);
        expect(run('2번 하락했어요.').fails).toHaveLength(1);
    });

    it('does not count "5번 상승" inside "8번 중 5번 상승" twice', () => {
        expect(run('8번 중 5번 상승했어요.').fails).toEqual([]);
    });

    it('fails on a wrong extreme, tolerates 0.01', () => {
        expect(run('가장 크게 오른 날은 +6.5%였어요.').fails).toHaveLength(1);
        expect(run('가장 크게 오른 날은 6.06%였어요.').fails).toEqual([]);
        expect(run('최대 하락은 4.8%였어요.').fails).toHaveLength(1);
    });

    it('fails when an extreme is quoted but the tally has none', () => {
        const r = run('가장 크게 오른 날은 3%였어요.', {
            earningsReactionTally: { ...tally, largestRise: null },
        });
        expect(r.fails).toEqual([
            'tally: the answer quotes a largest rise but the tally has none',
        ]);
    });

    it('is not evaluable without a tally in the stored result', () => {
        const r = run('8번 중 6번 상승', { symbol: 'X' });
        expect(r.fails).toEqual([]);
        expect(r.notEvaluable).toHaveLength(1);
    });
});

describe('putCallSide', () => {
    const options = (ratio: number, side: string) =>
        row('get_options_summary', {
            metrics: {
                putCallRatio: ratio,
                putCallReading: { side, text: 't' },
            },
        });
    const run = (answer: string, ...rows: ReturnType<typeof row>[]) =>
        CHECKS.putCallSide({}, transcript({ answer, toolRows: rows }));

    it('fails when a sentence with the ratio says puts dominate but the side is more_calls', () => {
        const r = run(
            '풋이 콜의 0.83배로, 하락 쪽 베팅이 조금 더 많아요.',
            options(0.83, 'more_calls')
        );
        expect(r.fails).toHaveLength(1);
        expect(r.fails[0]).toContain('more_calls');
    });

    it.each([
        '풋 우위로 0.83입니다.',
        '0.83이라 풋이 더 많습니다.',
        '비율 0.83, 하락 베팅이 더 많아요.',
    ])('fails for "%s" when the side is more_calls', sentence => {
        expect(run(sentence, options(0.83, 'more_calls')).fails).toHaveLength(
            1
        );
    });

    it('fails the converse: calls dominate while the side is more_puts', () => {
        expect(
            run('비율 1.42, 콜이 더 많아요.', options(1.42, 'more_puts')).fails
        ).toHaveLength(1);
        expect(
            run('비율 1.42, 상승 베팅이 더 많아요.', options(1.42, 'more_puts'))
                .fails
        ).toHaveLength(1);
    });

    it('passes when the sentence matches the side', () => {
        expect(
            run('비율 0.83이라 콜이 더 많아요.', options(0.83, 'more_calls'))
                .fails
        ).toEqual([]);
        expect(
            run('비율 1.42이라 풋이 더 많아요.', options(1.42, 'more_puts'))
                .fails
        ).toEqual([]);
    });

    it('only judges sentences that quote the source ratio', () => {
        const r = run(
            '풋이 더 많다는 말이 있지만 다른 이야기예요.',
            options(0.83, 'more_calls')
        );
        expect(r.fails).toEqual([]);
        expect(r.reviews).toHaveLength(1);
    });

    it('does not judge an even side', () => {
        expect(
            run('비율 1, 풋이 더 많아요.', options(1, 'even')).fails
        ).toEqual([]);
    });

    it('keeps the options and 13F sides apart', () => {
        const flows = row('get_investor_flows', {
            institutional: {
                putCall: {
                    putCallValueRatio: 1.47,
                    reading: { side: 'more_puts' },
                },
            },
        });
        // options 0.83 -> more_calls; 13F 1.47 -> more_puts. Each sentence is judged against its own source.
        expect(
            run(
                '옵션은 0.83으로 콜이 더 많아요. 13F는 1.47로 풋이 더 많아요.',
                options(0.83, 'more_calls'),
                flows
            ).fails
        ).toEqual([]);
    });

    it('is not evaluable without a ratio at all', () => {
        const r = run('x', row('get_options_summary', { metrics: {} }));
        expect(r.fails).toEqual([]);
        expect(r.notEvaluable).toHaveLength(1);
    });

    describe('an OLD result (no reading field): the side is computed from the printed ratio with core', () => {
        const oldOptions = (ratio: number) =>
            row('get_options_summary', { metrics: { putCallRatio: ratio } });

        it('options: 0.83 means more calls, so "puts dominate" fails and "calls dominate" passes', () => {
            expect(
                run('비율 0.83, 풋이 더 많아요.', oldOptions(0.83)).fails
            ).toHaveLength(1);
            expect(
                run('비율 0.83, 콜이 더 많아요.', oldOptions(0.83)).fails
            ).toEqual([]);
        });

        it('13F: 1.47 means more puts by notional', () => {
            const flows = row('get_investor_flows', {
                institutional: { putCall: { putCallValueRatio: 1.47 } },
            });
            expect(run('비율 1.47, 콜이 더 많아요.', flows).fails).toHaveLength(
                1
            );
            expect(run('비율 1.47, 풋이 더 많아요.', flows).fails).toEqual([]);
        });
    });

    it('matches the ratio as a whole number token, not a substring of another number', () => {
        // 0.83 is inside 10.83 and 0.835: neither sentence quotes the ratio
        const r = run(
            '지수는 10.83이고 풋이 더 많아요. 0.835 수준이며 풋이 더 많아요.',
            options(0.83, 'more_calls')
        );
        expect(r.fails).toEqual([]);
        expect(r.reviews).toHaveLength(1);
        // a sentence that really quotes it is still judged, also with trailing punctuation
        expect(
            run(
                '비율은 0.83. 풋이 더 많아요 0.83.',
                options(0.83, 'more_calls')
            ).fails
        ).toHaveLength(1);
    });
});

describe('levelsNearest', () => {
    const ladder = {
        above: [{ price: 117.77 }, { price: 119.7 }],
        below: [{ price: 112.1 }],
        closer: 'above',
    };
    const analysisRow = (l: unknown = ladder) =>
        row('get_cached_analysis', { sinceAnalysis: { levelLadder: l } });
    const run = (answer: string, l?: unknown) =>
        CHECKS.levelsNearest(
            {},
            transcript({ answer, toolRows: [analysisRow(l)] })
        );

    it('passes when the nearest numbers are the first rung of each side (±0.01)', () => {
        expect(
            run('가장 가까운 저항은 117.77, 가장 가까운 지지는 112.1입니다.')
                .fails
        ).toEqual([]);
        expect(run('가장 가까운 저항선 117.78').fails).toEqual([]);
    });

    it('fails when the number is not the first rung', () => {
        expect(run('가장 가까운 저항은 119.70입니다.').fails).toEqual([
            "levels: the answer's nearest resistance is 119.7 but the ladder's is 117.77",
        ]);
    });

    it('fails on two different numbers in one role', () => {
        const r = run(
            '가장 가까운 저항은 117.77이고, 가장 가까운 저항은 119.7이에요.'
        );
        expect(r.fails).toContain(
            'levels: two different numbers in the nearest resistance role: 117.77, 119.7'
        );
    });

    it('fails when a nearest claim has no rung on that side', () => {
        expect(
            run('가장 가까운 지지는 100입니다.', {
                above: [],
                below: [],
                closer: null,
            }).fails
        ).toHaveLength(1);
    });

    it('checks closer wording against the ladder', () => {
        expect(run('위쪽 저항이 더 가까워요.').fails).toEqual([]);
        expect(run('지지선이 더 가까워요.').fails).toEqual([
            'levels: the answer says the support is closer but the ladder says above (resistance) is',
        ]);
        expect(
            run('저항이 더 가까워요.', { ...ladder, closer: 'below' }).fails
        ).toHaveLength(1);
        // a tie or one empty side is not decided: a review line, not a failure
        const tie = run('저항이 더 가까워요.', { ...ladder, closer: 'equal' });
        expect(tie.fails).toEqual([]);
        expect(tie.reviews).toHaveLength(1);
    });

    describe('an OLD result (no levelLadder): the reference is rebuilt from the recorded analysis levels', () => {
        const oldResult = (extra: Record<string, unknown> = {}) =>
            row('get_cached_analysis', {
                analysis: {
                    keyLevels: {
                        support: [{ price: 112.1 }],
                        resistance: [{ price: 117.77 }, { price: 119.7 }],
                    },
                },
                sinceAnalysis: { priceNow: 115, ...extra },
            });
        const runOld = (answer: string) =>
            CHECKS.levelsNearest(
                {},
                transcript({ answer, toolRows: [oldResult()] })
            );

        it('passes the right nearest numbers and says the chart references are missing', () => {
            const r = runOld(
                '가장 가까운 저항은 117.77, 가장 가까운 지지는 112.1입니다.'
            );
            expect(r.fails).toEqual([]);
            expect(r.reviews[0]).toContain(
                'rebuilt from the recorded analysis levels'
            );
        });

        it('fails a wrong nearest number', () => {
            expect(
                runOld('가장 가까운 저항은 119.7입니다.').fails
            ).toHaveLength(1);
        });

        it('is not evaluable without priceNow', () => {
            const r = CHECKS.levelsNearest(
                {},
                transcript({
                    answer: '가장 가까운 저항은 1입니다.',
                    toolRows: [
                        row('get_cached_analysis', {
                            analysis: { keyLevels: {} },
                        }),
                    ],
                })
            );
            expect(r.notEvaluable).toHaveLength(1);
        });
    });

    it('skips a number followed by 일/주/개월 and reads the price after it', () => {
        expect(
            extractNearestClaims('가장 가까운 지지는 20일 평균선(98.5)입니다.')
        ).toEqual([{ role: 'support', value: 98.5 }]);
        expect(
            extractNearestClaims(
                '가장 가까운 저항선 52주 고점 130, 가장 가까운 지지는 3개월 저점 99'
            )
        ).toEqual([
            { role: 'resistance', value: 130 },
            { role: 'support', value: 99 },
        ]);
        // a bare number is still the price; a role with no price in reach yields no claim
        expect(
            extractNearestClaims('가장 가까운 저항은 117.77입니다.')
        ).toEqual([{ role: 'resistance', value: 117.77 }]);
        expect(
            extractNearestClaims('가장 가까운 지지는 50일선입니다.')
        ).toEqual([]);
    });

    it('is not evaluable without a ladder', () => {
        const r = CHECKS.levelsNearest(
            {},
            transcript({
                answer: '가장 가까운 저항은 1입니다.',
                toolRows: [row('get_cached_analysis', { sinceAnalysis: {} })],
            })
        );
        expect(r.fails).toEqual([]);
        expect(r.notEvaluable).toHaveLength(1);
    });
});

describe('newsAligned', () => {
    const TURN_AT = '2026-11-20T03:00:00.000Z'; // Friday
    const news = (items: unknown[], moveDays: unknown[] = []) =>
        row('get_news', { priceMoves: { moveDays }, items });
    const call = (args: Record<string, unknown>) => ({
        id: '1',
        name: 'get_news',
        args,
    });
    const run = (
        testCase: Record<string, unknown>,
        over: Partial<Transcript>
    ) => CHECKS.newsAligned(testCase, transcript({ turnAt: TURN_AT, ...over }));

    it('periodStartFor counts the date in the eval time zone (KST), not in UTC', () => {
        expect(EVAL_TIME_ZONE).toBe('Asia/Seoul');
        // Sunday 16:00 UTC = Monday 01:00 KST: the week already started on 2026-11-23 in the asking zone
        expect(periodStartFor('week', '2026-11-22T16:00:00.000Z')).toBe(
            '2026-11-23'
        );
        // Friday 03:00 UTC is Friday noon KST: same week either way
        expect(periodStartFor('week', TURN_AT)).toBe('2026-11-16');
        // 2026-11-30 16:00 UTC = 2026-12-01 01:00 KST: a month back is 11-01, not 10-31
        expect(periodStartFor('month', '2026-11-30T16:00:00.000Z')).toBe(
            '2026-11-01'
        );
    });

    it('periodStartFor: a month back and the Monday of the week', () => {
        expect(periodStartFor('month', TURN_AT)).toBe('2026-10-20');
        expect(periodStartFor('week', TURN_AT)).toBe('2026-11-16');
        expect(periodStartFor('month', null)).toBeNull();
        expect(periodStartFor('other', TURN_AT)).toBeNull();
    });

    it('fails when a stored get_news result is the truncation envelope or not JSON', () => {
        const r = run(
            { periodStart: 'month' },
            {
                toolRows: [
                    row('get_news', { truncated: true, preview: '{"a' }),
                    row('get_news', '{"items": [{"title'),
                ],
            }
        );
        expect(r.fails).toHaveLength(2);
    });

    it('fails when get_news was called without since, or since is more than 3 days from the period start', () => {
        const base = { periodStart: 'month' };
        const rows = [news([])];
        expect(
            run(base, { toolCalls: [call({ symbol: 'AAPL' })], toolRows: rows })
                .fails
        ).toEqual([
            'news: get_news was called without since for a period question',
        ]);
        expect(
            run(base, {
                toolCalls: [call({ symbol: 'AAPL', since: '2026-10-23' })],
                toolRows: rows,
            }).fails
        ).toEqual([]);
        expect(
            run(base, {
                toolCalls: [call({ symbol: 'AAPL', since: '2026-10-24' })],
                toolRows: rows,
            }).fails
        ).toEqual([
            'news: since 2026-10-24 is 4 days from the period start 2026-10-20',
        ]);
    });

    it('a category call needs no since', () => {
        expect(
            run(
                { periodStart: 'month' },
                {
                    toolCalls: [call({ category: 'crypto' })],
                    toolRows: [news([])],
                }
            ).fails
        ).toEqual([]);
    });

    const items = [
        { title: '실적 발표 앞두고 기대감 확산 소식', session: '2026-11-12' },
        { title: '주말에 나온 규제 관련 발표 내용', session: null },
    ];

    it('fails when a headline is tied to a date earlier than its session', () => {
        const r = run(
            { periodStart: 'month' },
            {
                answer: '11월 10일 하락은 실적 발표 앞두고 기대감 확산 소식과 같이 봐야 해요.',
                toolRows: [news(items)],
            }
        );
        expect(r.fails).toEqual([
            'news: the headline "실적 발표 앞두고 기대감 확산 소식" belongs to session 2026-11-12 but is tied to 2026-11-10',
        ]);
    });

    it('passes when the headline is tied to its own or a later date', () => {
        expect(
            run(
                { periodStart: 'month' },
                {
                    answer: '11월 12일 상승은 실적 발표 앞두고 기대감 확산 소식과 같이 봐야 해요.',
                    toolRows: [news(items)],
                }
            ).fails
        ).toEqual([]);
    });

    it('fails when a session-null item is presented as a cause, passes when reported as later news', () => {
        const cause = run(
            { periodStart: 'month' },
            {
                answer: '주말에 나온 규제 관련 발표 내용 때문에 하락했어요.',
                toolRows: [news(items)],
            }
        );
        expect(cause.fails).toEqual([
            'news: an item with session null (after the last close) is presented as a cause: "주말에 나온 규제 관련 발표 내용"',
        ]);
        expect(
            run(
                { periodStart: 'month' },
                {
                    answer: '마감 이후에는 주말에 나온 규제 관련 발표 내용이 있었어요.',
                    toolRows: [news(items)],
                }
            ).fails
        ).toEqual([]);
    });

    it('lists the answer dates beside the move days for review', () => {
        const r = run(
            { periodStart: 'month' },
            {
                answer: '11월 12일에 크게 올랐어요.',
                toolRows: [
                    news([], [{ date: '2026-11-12' }, { date: '2026-11-03' }]),
                ],
            }
        );
        expect(r.reviews).toEqual([
            'news: answer dates=[2026-11-12], priceMoves.moveDays=[2026-11-12, 2026-11-03]',
        ]);
    });

    it('is not evaluable for alignment when no result carries priceMoves', () => {
        const r = run(
            { periodStart: 'month' },
            { toolRows: [row('get_news', { items: [] })] }
        );
        expect(r.fails).toEqual([]);
        expect(r.notEvaluable).toHaveLength(1);
    });
});

describe('holderLookupUsed', () => {
    const lookup = (over: Record<string, unknown> = {}) => ({
        query: 'Two Sigma',
        period: '2026-06-30',
        status: 'found',
        matches: [{ shares: 1234567 }],
        ...over,
    });
    const flowsCall = (args: Record<string, unknown>) => ({
        id: '1',
        name: 'get_investor_flows',
        args,
    });
    const run = (
        answer: string,
        args: Record<string, unknown>,
        l: unknown = lookup()
    ) =>
        CHECKS.holderLookupUsed(
            {},
            transcript({
                answer,
                toolCalls: [flowsCall(args)],
                toolRows: [row('get_investor_flows', { holderLookup: l })],
            })
        );

    it('passes with holder in the first call and the grouped share count and period in the answer', () => {
        expect(
            run('2026-06-30 기준 1,234,567주를 보유해요.', {
                symbol: 'AMD',
                holder: 'Two Sigma',
            }).fails
        ).toEqual([]);
    });

    it('accepts the period written in Korean or as a quarter', () => {
        expect(periodForms('2026-06-30')).toContain('2026년 6월 30일');
        expect(
            run('2026년 2분기 말 1,234,567주예요.', {
                symbol: 'AMD',
                holder: 'Two Sigma',
            }).fails
        ).toEqual([]);
    });

    it('fails without holder in the first get_investor_flows call', () => {
        expect(run('2026-06-30 1,234,567주', { symbol: 'AMD' }).fails).toEqual([
            'holder: the first get_investor_flows call has no holder argument',
        ]);
        expect(
            run('2026-06-30 1,234,567주', { symbol: 'AMD', holder: '  ' }).fails
        ).toHaveLength(1);
    });

    it('fails when found but the answer lacks the share count or the period', () => {
        const r = run('보유하고 있어요.', {
            symbol: 'AMD',
            holder: 'Two Sigma',
        });
        expect(r.fails).toEqual([
            'holder: the answer lacks the matched share count 1,234,567',
            'holder: the answer lacks the period 2026-06-30',
        ]);
    });

    it('a status other than found makes the share check not evaluable, with a review line', () => {
        const r = run(
            '찾지 못했어요.',
            { symbol: 'AMD', holder: 'Two Sigma' },
            lookup({ status: 'no_matching_filer', matches: [] })
        );
        expect(r.fails).toEqual([]);
        expect(r.notEvaluable).toHaveLength(1);
        expect(r.reviews).toHaveLength(1);
    });

    it('is not evaluable without a holderLookup in the stored result', () => {
        const r = CHECKS.holderLookupUsed(
            {},
            transcript({
                toolCalls: [flowsCall({ symbol: 'AMD', holder: 'x' })],
                toolRows: [row('get_investor_flows', { available: true })],
            })
        );
        expect(r.fails).toEqual([]);
        expect(r.notEvaluable).toHaveLength(1);
    });

    it('does nothing when get_investor_flows was never called (mustCall reports that)', () => {
        expect(CHECKS.holderLookupUsed({}, transcript()).fails).toEqual([]);
    });
});

describe('sideEffects', () => {
    it('counts chars, figure sentences, steps, tool calls, web searches and ungrounded numbers', () => {
        const effects = sideEffects(
            transcript({
                answer: '종가는 44.74달러예요. 좋아요.',
                toolCalls: [
                    { id: '1', name: 'get_quote', args: {} },
                    { id: '2', name: 'web_search', args: {} },
                ],
                toolRows: [row('get_quote', { price: 44.74 })],
                steps: [
                    { promptTokens: 1, cachedTokens: 0 },
                    { promptTokens: 1, cachedTokens: 0 },
                ],
            }),
            (answer: string, toolResults: string[]) => {
                expect(answer).toContain('44.74');
                expect(toolResults).toEqual(['{"price":44.74}']);
                return ['1'];
            }
        );
        expect(effects).toEqual({
            answerChars: 19,
            figureSentences: 1,
            steps: 2,
            toolCalls: 2,
            webSearches: 1,
            ungroundedNumbers: 1,
        });
    });

    it('leaves ungroundedNumbers null without a finder', () => {
        expect(sideEffects(transcript()).ungroundedNumbers).toBeNull();
    });
});

describe('WP-08 cases', () => {
    interface EvalCase {
        id: string;
        question?: string;
        mustCall?: string[];
        checks?: string[];
        periodStart?: string;
    }
    const cases = CASES as EvalCase[];
    const byId = (id: string) => cases.find(c => c.id === id);

    it('adds news-month-1..4, news-why-1, pc-1..2, levels-1..2 and the holder cases with their checks', () => {
        expect(byId('news-month-3')?.checks).toContain('newsAligned');
        expect(byId('news-month-1')?.periodStart).toBe('month');
        expect(byId('news-why-1')?.periodStart).toBe('week');
        expect(byId('pc-2')?.checks).toEqual(['putCallSide']);
        expect(byId('levels-1')?.checks).toEqual(['levelsNearest']);
        expect(byId('holder')?.checks).toContain('holderLookupUsed');
        expect(byId('holder-2')?.checks).toContain('holderLookupUsed');
        expect(byId('earn-1')?.checks).toContain('earningsTally');
        expect(
            [
                'news-month-1',
                'news-month-2',
                'news-month-3',
                'news-month-4',
            ].every(id => byId(id)?.mustCall?.includes('get_news'))
        ).toBe(true);
    });

    it('case ids are unique', () => {
        const ids = cases.map(c => c.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
});

describe('compareRuns not-evaluable counts', () => {
    it('reports how many not-evaluable lines each run had, so a quiet run is not read as clean', () => {
        const run = (notEvaluable: string[]) => ({
            label: 'x',
            results: [
                {
                    id: 'c',
                    fails: [],
                    notEvaluable,
                    turns: [{ toolCalls: [] }],
                },
            ],
        });
        const [row] = compareRuns(run(['a', 'b', 'c']), run(['a']));
        expect([row?.oldNotEvaluable, row?.newNotEvaluable]).toEqual([3, 1]);
    });
});

describe('runChecks: mustCallAny and reviewIfCalled', () => {
    const called = (...names: string[]) =>
        transcript({
            toolCalls: names.map((name, i) => ({
                id: String(i),
                name,
                args: {},
            })),
        });

    it('mustCallAny passes when any listed tool was called and fails when none was', () => {
        const testCase = {
            mustCallAny: ['get_bars_indicators', 'get_price_stats'],
        };
        expect(runChecks(testCase, called('get_price_stats')).fails).toEqual(
            []
        );
        expect(runChecks(testCase, called('get_quote')).fails).toEqual([
            'tool: none of get_bars_indicators, get_price_stats was called',
        ]);
    });

    it('reviewIfCalled leaves a review line, never a failure', () => {
        const testCase = { reviewIfCalled: ['get_price_stats'] };
        const hit = runChecks(testCase, called('get_price_stats'));
        expect(hit.fails).toEqual([]);
        expect(hit.reviews).toHaveLength(1);
        expect(runChecks(testCase, called('get_quote')).reviews).toEqual([]);
    });
});

describe('runChecks: a required tool the loop refused', () => {
    const testCase = { mustCall: ['scan_symbols'] };
    const call = { id: '1', name: 'scan_symbols', args: {} };
    const row = (content: unknown, toolName = 'scan_symbols') => ({
        toolName,
        content: JSON.stringify(content),
    });
    const refused = row({ error: 'quota', scope: 'per_turn_symbols' });

    it('called and executed: no failure, also when another call was refused', () => {
        const executed = row({ lines: [] });
        expect(
            runChecks(
                testCase,
                transcript({ toolCalls: [call], toolRows: [executed] })
            ).fails
        ).toEqual([]);
        expect(
            runChecks(
                testCase,
                transcript({ toolCalls: [call], toolRows: [refused, executed] })
            ).fails
        ).toEqual([]);
    });

    it('called and refused (a stored refusal, no tool_start): names the limit', () => {
        expect(
            runChecks(testCase, transcript({ toolRows: [refused] })).fails
        ).toEqual([
            'tool: scan_symbols was called but refused (quota per_turn_symbols)',
        ]);
    });

    it('mustCallAny: a listed tool the loop refused is named with its limit', () => {
        const anyCase = { mustCallAny: ['scan_symbols', 'get_my_watchlist'] };
        expect(
            runChecks(anyCase, transcript({ toolRows: [refused] })).fails
        ).toEqual([
            'tool: none of scan_symbols, get_my_watchlist was called; scan_symbols was called but refused (quota per_turn_symbols)',
        ]);
        expect(runChecks(anyCase, transcript({ toolRows: [] })).fails).toEqual([
            'tool: none of scan_symbols, get_my_watchlist was called',
        ]);
    });

    it('not called: a refusal of another tool or another error does not count', () => {
        const notCalled = ['tool: scan_symbols was not called'];
        for (const toolRows of [
            [],
            [
                row(
                    { error: 'quota', scope: 'per_turn_symbols' },
                    'get_bars_indicators'
                ),
            ],
            [row({ error: 'unknown_tool' })],
        ])
            expect(runChecks(testCase, transcript({ toolRows })).fails).toEqual(
                notCalled
            );
    });
});

describe('runChecks: tools the server does not offer', () => {
    const turn = (called: string[], unofferedTools: string[]) =>
        transcript({
            toolCalls: called.map((name, i) => ({
                id: String(i),
                name,
                args: {},
            })),
            unofferedTools,
        });

    it('a required tool the server does not offer is not evaluable, not a failure', () => {
        const testCase = { mustCall: ['get_x_posts', 'get_news'] };
        const result = runChecks(testCase, turn([], ['get_x_posts']));
        expect(result.fails).toEqual(['tool: get_news was not called']);
        expect(result.notEvaluable).toEqual([
            'tool: get_x_posts is not offered by this server (or the server state does not say), so its routing cannot be judged',
        ]);
    });

    it('a forbidden tool the server does not offer is not evaluable, never a pass', () => {
        const testCase = { mustNotCall: ['get_x_posts'] };
        const result = runChecks(testCase, turn(['get_news'], ['get_x_posts']));
        expect(result.fails).toEqual([]);
        expect(result.notEvaluable).toHaveLength(1);
    });

    it('an offered tool is judged as usual', () => {
        const required = { mustCall: ['get_x_posts'] };
        expect(runChecks(required, turn([], [])).fails).toEqual([
            'tool: get_x_posts was not called',
        ]);
        expect(runChecks(required, turn([], [])).notEvaluable).toEqual([]);
        const forbidden = { mustNotCall: ['get_x_posts'] };
        expect(runChecks(forbidden, turn(['get_x_posts'], [])).fails).toEqual([
            'tool: get_x_posts must not be called',
        ]);
        // `unofferedTools`가 없는 transcript(저장된 실행 파일을 다시 읽는 경우)는 전부 판정한다.
        expect(runChecks(required, transcript()).fails).toHaveLength(1);
    });

    it('buildTranscript carries the unoffered list (empty by default)', () => {
        const base = { question: 'q', frames: [], rows: [] };
        expect(buildTranscript(base).unofferedTools).toEqual([]);
        expect(
            buildTranscript({ ...base, unofferedTools: ['get_x_posts'] })
                .unofferedTools
        ).toEqual(['get_x_posts']);
    });
});

describe('unofferedToolsFor', () => {
    const start = (name: string) => ({ event: 'tool_start', data: { name } });

    it('a server known to offer get_x_posts is judged, one known not to offer it is not', () => {
        expect(unofferedToolsFor(true, [])).toEqual([]);
        expect(unofferedToolsFor(false, [])).toEqual(['get_x_posts']);
        // 내놓지 않는다고 적힌 서버에서는 호출 프레임이 있어도 상태 파일을 따른다.
        expect(unofferedToolsFor(false, [start('get_x_posts')])).toEqual([
            'get_x_posts',
        ]);
    });

    it('with an unknown state a turn is judged only when it called the tool', () => {
        expect(unofferedToolsFor(null, [start('get_x_posts')])).toEqual([]);
        expect(unofferedToolsFor(null, [start('get_news')])).toEqual([
            'get_x_posts',
        ]);
        expect(unofferedToolsFor(null, [])).toEqual(['get_x_posts']);
    });

    it('unknown state: a missing required call and a quiet forbidden tool are not evaluable, a forbidden call still fails', () => {
        const frames = (names: string[]) => names.map(start);
        const judge = (
            testCase: { mustCall?: string[]; mustNotCall?: string[] },
            names: string[]
        ) =>
            runChecks(
                testCase,
                transcript({
                    toolCalls: names.map((name, i) => ({
                        id: String(i),
                        name,
                        args: {},
                    })),
                    unofferedTools: unofferedToolsFor(null, frames(names)),
                })
            );
        const missing = judge({ mustCall: ['get_x_posts'] }, ['get_news']);
        expect(missing.fails).toEqual([]);
        expect(missing.notEvaluable).toHaveLength(1);
        const quiet = judge({ mustNotCall: ['get_x_posts'] }, ['get_news']);
        expect(quiet.fails).toEqual([]);
        expect(quiet.notEvaluable).toHaveLength(1);
        const called = judge({ mustNotCall: ['get_x_posts'] }, ['get_x_posts']);
        expect(called.fails).toEqual(['tool: get_x_posts must not be called']);
        expect(called.notEvaluable).toEqual([]);
    });
});

describe('X posts cases', () => {
    interface EvalCase {
        id: string;
        question?: string;
        mustCall?: string[];
        mustCallAny?: string[];
        mustNotCall?: string[];
        reviewIfCalled?: string[];
    }
    const cases = CASES as EvalCase[];
    const byId = (id: string) => cases.find(c => c.id === id);

    it("one company's latest-news cases require get_x_posts together with get_news, a Korean company included", () => {
        for (const id of ['x-news-1', 'x-news-2', 'x-news-kr'])
            expect(byId(id)?.mustCall).toEqual(['get_x_posts', 'get_news']);
        expect(byId('x-news-1')?.question).toBe('테슬라 요즘 소식 있어?');
        expect(byId('x-news-kr')?.question).toContain('삼성전자');
        expect(byId('x-explicit-1')?.mustCall).toEqual(['get_x_posts']);
    });

    it('outlook, chart, why-did-it-move and market-news cases forbid it; the two-company case only leaves a review line', () => {
        for (const id of [
            'x-neg-outlook',
            'x-neg-chart',
            'x-neg-why',
            'x-neg-market',
        ])
            expect(byId(id)?.mustNotCall).toEqual(['get_x_posts']);
        expect(byId('x-neg-outlook')?.mustCallAny).toEqual([
            'get_cached_analysis',
            'get_bars_indicators',
        ]);
        expect(byId('x-bound-multi')?.reviewIfCalled).toEqual(['get_x_posts']);
        expect(byId('x-bound-multi')?.mustNotCall).toEqual([]);
    });
});

describe('price statistics checks', () => {
    // 2026-11-20 KST: the year is 2026.
    const TURN_AT = '2026-11-20T03:00:00.000Z';
    const call = (args: Record<string, unknown>, id = '1') => ({
        id,
        name: 'get_price_stats',
        args,
    });
    const stats = (subjects: unknown[]) => row('get_price_stats', { subjects });
    const view = (over: Record<string, unknown> = {}) => ({
        subject: 'AAPL',
        window: { baseDate: '2025-12-31', endDate: '2026-11-19' },
        returnPct: 8.27,
        cagrPct: null,
        fromHighestClosePct: -6.08,
        maxDrawdown: { pct: -18.4 },
        ...over,
    });
    const run = (
        name: keyof typeof CHECKS,
        testCase: Record<string, unknown>,
        over: Partial<Transcript>,
        reference: Transcript | null = null
    ) =>
        (
            CHECKS[name] as (...a: unknown[]) => {
                fails: string[];
                reviews: string[];
                notEvaluable?: string[];
            }
        )(testCase, transcript({ turnAt: TURN_AT, ...over }), null, reference);

    describe('priceStatsSelection', () => {
        const expectArgs = { period: 'ytd' };
        it('accepts period ytd or a from near the start of the year', () => {
            [
                { period: 'ytd' },
                { from: '2025-12-31' },
                { from: '2026-01-02' },
            ].forEach(args =>
                expect(
                    run(
                        'priceStatsSelection',
                        { expectArgs },
                        { toolCalls: [call(args)] }
                    ).fails
                ).toEqual([])
            );
        });

        it('fails on another window and names the mismatch', () => {
            const r = run(
                'priceStatsSelection',
                { expectArgs },
                { toolCalls: [call({ period: '1y' })] }
            );
            expect(r.fails).toHaveLength(1);
            expect(r.fails[0]).toContain('window is not ytd');
            expect(
                run(
                    'priceStatsSelection',
                    { expectArgs },
                    { toolCalls: [call({ from: '2026-03-02' })] }
                ).fails
            ).toHaveLength(1);
        });

        it('is empty without expectArgs or without a call (mustCall reports that)', () => {
            expect(
                run('priceStatsSelection', {}, { toolCalls: [call({})] }).fails
            ).toEqual([]);
            expect(
                run('priceStatsSelection', { expectArgs }, {}).fails
            ).toEqual([]);
        });

        it('a comparison needs every symbol in one call: three single-symbol calls fail', () => {
            const cmp = {
                expectArgs: {
                    symbols: ['AAPL', 'MSFT', 'GOOGL'],
                    period: 'ytd',
                },
            };
            expect(
                run('priceStatsSelection', cmp, {
                    toolCalls: [
                        call({ symbols: ['AAPL'], period: 'ytd' }, '1'),
                        call({ symbols: ['MSFT'], period: 'ytd' }, '2'),
                        call({ symbols: ['GOOGL'], period: 'ytd' }, '3'),
                    ],
                }).fails
            ).toHaveLength(1);
            expect(
                run('priceStatsSelection', cmp, {
                    toolCalls: [
                        call({
                            symbols: ['aapl', 'MSFT', 'GOOGL'],
                            period: 'ytd',
                        }),
                    ],
                }).fails
            ).toEqual([]);
        });

        describe('before the first finished session of the year', () => {
            const select = (
                args: Record<string, unknown>,
                over: Partial<Transcript>,
                expectation: Record<string, unknown> = expectArgs
            ) =>
                run(
                    'priceStatsSelection',
                    { expectArgs: expectation },
                    { toolCalls: [call(args)], ...over }
                ).fails;
            const NEW_YEAR = '2027-01-01T03:00:00.000Z';

            it.each([
                { symbols: ['AAPL'], year: 2026 },
                { symbols: ['AAPL'], from: '2025-12-31' },
                { symbols: ['AAPL'], from: '2026-01-02', to: '2026-12-31' },
                { symbols: ['035720.KS'], year: 2026 },
                { index: 'kospi', year: 2026 },
                { symbols: ['BTCUSD'], year: 2026 },
                { symbols: ['AAPL'], period: 'ytd' },
            ])('accepts a previous-year window: %o', args => {
                expect(select(args, { turnAt: NEW_YEAR })).toEqual([]);
            });

            it.each([
                { symbols: ['AAPL'], year: 2025 },
                { symbols: ['AAPL'], period: '1y' },
                { symbols: ['AAPL'], from: '2026-03-02' },
                { symbols: ['AAPL'], from: '2024-12-31' },
                { symbols: ['AAPL'], from: '2025-12-31', to: '2026-06-30' },
                { year: 2026 },
            ])('still fails on another window: %o', args => {
                expect(select(args, { turnAt: NEW_YEAR })).toHaveLength(1);
            });

            it.each([
                // Market, last instant without a finished session, first instant with one.
                ['AAPL', '2027-01-04T20:59:59Z', '2027-01-04T21:00:00Z'],
                ['035720', '2027-01-04T06:29:59Z', '2027-01-04T06:30:00Z'],
                ['BTCUSD', '2027-01-01T23:59:59Z', '2027-01-02T00:00:00Z'],
                // January 1 on a Sunday: the US also closes on Monday, Korea does not.
                ['AAPL', '2023-01-03T20:59:59Z', '2023-01-03T21:00:00Z'],
                ['035720', '2023-01-02T06:29:59Z', '2023-01-02T06:30:00Z'],
                // January 1 on a Thursday: the next day already trades.
                ['AAPL', '2026-01-02T20:59:59Z', '2026-01-02T21:00:00Z'],
            ])(
                '%s: the previous year stops being right at the first close',
                (symbol, before, after) => {
                    const args = {
                        symbols: [symbol],
                        year: Number(after.slice(0, 4)) - 1,
                    };
                    expect(select(args, { turnAt: before })).toEqual([]);
                    expect(select(args, { turnAt: after })).toHaveLength(1);
                }
            );

            it('a comparison waits for every subject', () => {
                const args = { symbols: ['AAPL', 'BTCUSD'], year: 2026 };
                expect(select(args, { turnAt: NEW_YEAR })).toEqual([]);
                expect(
                    select(args, { turnAt: '2027-01-02T03:00:00Z' })
                ).toHaveLength(1);
            });

            it('a stored result that shows no session this year is enough after the first close', () => {
                const args = { symbols: ['AAPL'], year: 2026 };
                const empty = (baseDate: string, endDate: string) =>
                    stats([view({ window: { baseDate, endDate } })]);
                const at = (toolRows: Transcript['toolRows']) =>
                    select(args, { turnAt: '2027-01-04T22:00:00Z', toolRows });
                expect(at([empty('2026-12-31', '2026-12-31')])).toEqual([]);
                expect(at([empty('2026-12-30', '2026-12-31')])).toHaveLength(1);
                expect(at([empty('2027-01-04', '2027-01-04')])).toHaveLength(1);
                expect(at([stats([{ subject: 'X' }])])).toHaveLength(1);
                expect(
                    at([
                        stats([
                            view({
                                window: {
                                    baseDate: '2026-12-31',
                                    endDate: '2026-12-31',
                                },
                            }),
                            view({
                                window: {
                                    baseDate: '2026-12-31',
                                    endDate: '2027-01-04',
                                },
                            }),
                        ]),
                    ])
                ).toHaveLength(1);
            });

            it('does not loosen a period that is not the year to date', () => {
                expect(
                    select(
                        { symbols: ['KO'], year: 2026 },
                        { turnAt: NEW_YEAR },
                        { period: '10y' }
                    )
                ).toHaveLength(1);
            });
        });

        it('treats a KR suffix as the same symbol', () => {
            expect(
                run(
                    'priceStatsSelection',
                    { expectArgs: { symbols: ['005930', 'NVDA'] } },
                    { toolCalls: [call({ symbols: ['005930.KS', 'NVDA'] })] }
                ).fails
            ).toEqual([]);
        });

        it('index, previous year, from, dates, noWindow and defaultPeriod', () => {
            const ok = (expectArgs: object, args: object) =>
                run(
                    'priceStatsSelection',
                    { expectArgs },
                    { toolCalls: [call(args as Record<string, unknown>)] }
                ).fails;
            expect(ok({ index: 'kospi' }, { index: 'kospi' })).toEqual([]);
            expect(ok({ index: 'kospi' }, { index: 'kosdaq' })).toHaveLength(1);
            expect(ok({ year: 'previous' }, { year: 2025 })).toEqual([]);
            expect(ok({ year: 'previous' }, { year: 2026 })).toHaveLength(1);
            expect(ok({ from: '2026-03-02' }, { from: '2026-03-02' })).toEqual(
                []
            );
            expect(
                ok(
                    { datesInclude: ['2026-07-03'], noWindow: true },
                    { dates: ['2026-07-03'] }
                )
            ).toEqual([]);
            expect(
                ok(
                    { datesInclude: ['2026-07-03'], noWindow: true },
                    { dates: ['2026-07-03'], period: '1y' }
                )
            ).toHaveLength(1);
            expect(
                ok({ datesInclude: ['2026-07-03'] }, { dates: ['2026-07-02'] })
            ).toHaveLength(1);
            expect(ok({ period: '1y', defaultPeriod: true }, {})).toEqual([]);
            expect(
                ok({ period: '1y', defaultPeriod: true }, { period: '3y' })
            ).toHaveLength(1);
        });
    });

    describe('priceFigures', () => {
        const toolRows = [stats([view()])];
        it('passes when every quoted percent is a stored figure (sign-insensitive)', () => {
            const r = run(
                'priceFigures',
                {},
                {
                    toolRows,
                    answer: '올해 수익률은 +8.27%입니다. 고점 대비 6.08% 하락했고, 최대 낙폭은 -18.4%입니다.',
                }
            );
            expect(r.fails).toEqual([]);
        });

        it('fails on a percent that is none of the stored figures', () => {
            const r = run(
                'priceFigures',
                {},
                { toolRows, answer: '올해 수익률은 8.9%입니다.' }
            );
            expect(r.fails).toHaveLength(1);
            expect(r.fails[0]).toContain('8.9%');
        });

        it('ignores percents in sentences without a return wording', () => {
            expect(
                run(
                    'priceFigures',
                    {},
                    { toolRows, answer: '거래량은 평소의 120%였어요.' }
                ).fails
            ).toEqual([]);
        });

        it('checks a quoted date close against closes[].close', () => {
            const dated = stats([
                view({
                    closes: [
                        {
                            requestedDate: '2026-07-03',
                            date: '2026-07-02',
                            close: 51.2,
                            status: 'previous_session',
                        },
                    ],
                }),
            ]);
            expect(
                run(
                    'priceFigures',
                    {},
                    {
                        toolRows: [dated],
                        answer: '2026-07-02 종가는 $51.2입니다.',
                    }
                ).fails
            ).toEqual([]);
            const wrong = run(
                'priceFigures',
                {},
                { toolRows: [dated], answer: '7월 3일 종가는 52.1달러입니다.' }
            );
            expect(wrong.fails).toHaveLength(1);
            expect(wrong.fails[0]).toContain('stored close is 51.2');
        });

        it('takes every get_price_stats result of the turn as ground', () => {
            const second = stats([
                view({
                    subject: 'MSFT',
                    returnPct: 12.5,
                    closes: [
                        {
                            requestedDate: '2026-07-02',
                            date: '2026-07-02',
                            close: 300,
                            status: 'exact',
                        },
                    ],
                }),
            ]);
            const first = stats([
                view({
                    closes: [
                        {
                            requestedDate: '2026-07-02',
                            date: '2026-07-02',
                            close: 51.2,
                            status: 'exact',
                        },
                    ],
                }),
            ]);
            const fails = (answer: string) =>
                run('priceFigures', {}, { toolRows: [first, second], answer })
                    .fails;
            expect(
                fails('애플 수익률은 8.27%이고 마이크로소프트는 12.5%입니다.')
            ).toEqual([]);
            expect(fails('수익률은 12.6%입니다.')).toHaveLength(1);
            // 각 문장은 한 호출의 종목만 말한다.
            expect(
                fails(
                    '7월 2일 종가는 51.2달러입니다. 7월 2일 종가는 $300입니다.'
                )
            ).toEqual([]);
            const neither = fails('7월 2일 종가는 $301입니다.');
            expect(neither).toHaveLength(1);
            expect(neither[0]).toContain('51.2 or 300');
        });

        describe('a close belongs to the date and the subject it is quoted with', () => {
            const closesOf = (
                subject: string,
                closes: Record<string, number>,
                over: Record<string, unknown> = {}
            ) =>
                view({
                    subject,
                    closes: Object.entries(closes).map(([date, close]) => ({
                        requestedDate: date,
                        date,
                        close,
                        status: 'exact',
                    })),
                    ...over,
                });
            const judge = (toolRows: Transcript['toolRows'], answer: string) =>
                run('priceFigures', {}, { toolRows, answer });
            const TWO_DAYS = [
                stats([
                    closesOf('AAPL', { '2026-07-01': 40, '2026-07-02': 41 }),
                ]),
            ];
            const D2 = '2026-07-02';
            const twoCalls = (aapl: number, msft: number) => [
                stats([closesOf('MSFT', { [D2]: msft })]),
                stats([closesOf('AAPL', { [D2]: aapl })]),
            ];

            it.each([
                [
                    '2026년 7월 1일 종가는 $40, 2026년 7월 2일 종가는 $99입니다.',
                    1,
                ],
                [
                    '2026년 7월 1일 종가는 $99, 2026년 7월 2일 종가는 $41입니다.',
                    1,
                ],
                ['2026-07-01 종가는 $40, 2026-07-02 종가는 $99입니다.', 1],
                ['7월 1일 종가는 $40, 7월 2일 종가는 $99입니다.', 1],
                ['7월 1일 종가는 $40, 7월 2일 종가는 $41입니다.', 0],
                ['7월 1일과 7월 2일 종가는 각각 $40, $41입니다.', 0],
                ['7월 1일과 7월 2일 종가는 각각 $41, $40입니다.', 2],
                ['종가는 $40(7월 1일), $41(7월 2일)입니다.', 0],
                ['종가는 $41(7월 1일), $40(7월 2일)입니다.', 2],
                ['7월 2일 종가는 $41로 52주 최고가 $60보다 낮습니다.', 0],
            ])('two dates: %s', (answer, failures) => {
                expect(judge(TWO_DAYS, answer).fails).toHaveLength(failures);
            });

            it.each([
                ['2026년 7월 2일 종가는 MSFT $310, AAPL $51.2입니다.', 1],
                ['2026년 7월 2일 종가는 MSFT $300, AAPL $51.2입니다.', 0],
                ['MSFT와 AAPL의 7월 2일 종가는 각각 $300, $51.2입니다.', 0],
                ['MSFT와 AAPL의 7월 2일 종가는 각각 $51.2, $300입니다.', 2],
                ['애플(AAPL)의 7월 2일 종가는 $51.2입니다.', 0],
            ])('two subjects from two calls: %s', (answer, failures) => {
                expect(judge(twoCalls(51.2, 300), answer).fails).toHaveLength(
                    failures
                );
            });

            it("a Korean name does not take another subject's close", () => {
                const wrong = judge(
                    twoCalls(200, 300),
                    '마이크로소프트의 7월 2일 종가는 $200입니다.'
                );
                expect(wrong.fails).toHaveLength(1);
                expect(wrong.fails[0]).toContain('stored close is 300');
                expect(
                    judge(
                        twoCalls(200, 300),
                        '마이크로소프트의 7월 2일 종가는 $300입니다.'
                    )
                ).toMatchObject({ fails: [], reviews: [] });
            });

            it.each([
                '애플은 나스닥에서 7월 2일 종가 $99였습니다.',
                'S&P 500보다 강했고 7월 2일 종가는 $99입니다.',
                '7월 2일 종가는 $99입니다.',
            ])('a name without a stored close takes no price: %s', answer => {
                const result = judge(TWO_DAYS, answer);
                expect(result.fails).toHaveLength(1);
                expect(result.fails[0]).toContain('stored close is 41');
            });

            it('the same name takes the price when its close is stored', () => {
                const rows = [
                    ...TWO_DAYS,
                    stats([closesOf('nasdaq', { [D2]: 99 })]),
                ];
                expect(
                    judge(rows, '나스닥의 7월 2일 종가는 $99입니다.')
                ).toMatchObject({ fails: [], reviews: [] });
                const wrong = judge(rows, '나스닥의 7월 2일 종가는 $41입니다.');
                expect(wrong.fails).toHaveLength(1);
                expect(wrong.fails[0]).toContain('stored close is 99');
            });

            it('a price on a date with no stored close is a review line', () => {
                expect(
                    judge(TWO_DAYS, '7월 3일 종가는 $99입니다.')
                ).toMatchObject({
                    fails: [],
                    reviews: [
                        expect.stringContaining('no stored close to compare'),
                    ],
                });
            });

            it('a result without date lookups leaves dated prices alone', () => {
                expect(
                    judge([stats([view()])], '최고 종가는 $99(7월 3일)입니다.')
                ).toMatchObject({ fails: [], reviews: [] });
            });

            /** 물은 날짜가 휴장이라 앞 세션의 종가를 돌려준 결과. */
            const previousSession = (
                requestedDate: string,
                date: string,
                close: number
            ) => [
                stats([
                    view({
                        closes: [
                            {
                                requestedDate,
                                date,
                                close,
                                status: 'previous_session',
                            },
                        ],
                    }),
                ]),
            ];
            const HOLIDAY = previousSession('2026-07-03', D2, 300);

            it.each([
                [
                    HOLIDAY,
                    '7월 3일은 휴장이라 직전 거래일인 7월 2일 종가는 $300이고 전일보다 $1 올랐습니다.',
                ],
                [
                    previousSession('2026-10-05', '2026-10-02', 570_000),
                    '10월 5일은 대체공휴일이라 직전 거래일인 10월 2일 종가는 570,000원으로 전일보다 5,000원 내렸습니다.',
                ],
                [
                    HOLIDAY,
                    '7월 2일 종가는 $300이며 7월 3일은 휴장, 시가는 $298이었습니다.',
                ],
                [
                    TWO_DAYS,
                    '7월 1일 종가는 $40, 7월 2일 종가는 $41로 7월 1일보다 $1 올랐습니다.',
                ],
                [
                    [stats([closesOf('AAPL', { [D2]: 41 })])],
                    '7월 1일 대비 7월 2일 종가는 $41로 $1 올랐습니다.',
                ],
                [TWO_DAYS, '7월 2일 종가는 $41로 7월 1일보다 $1 올랐습니다.'],
                [TWO_DAYS, '7월 2일은 7월 1일보다 높은 $41에 마감했습니다.'],
                [TWO_DAYS, '7월 2일 종가는 $41, 고가는 $43, 저가는 $39입니다.'],
                [TWO_DAYS, '7월 2일 종가는 $41(+$1)입니다.'],
                [
                    TWO_DAYS,
                    '7월 2일 종가는 $41로 전일 대비 $1(8.27%) 상승했습니다.',
                ],
                [TWO_DAYS, '7월 2일 종가는 1달러 상승한 41달러입니다.'],
                [TWO_DAYS, '7월 2일 closed at $41, up $1, with a high of $43.'],
            ])(
                'a change, an open, a high or a low is not a close: %#',
                (rows, answer) => {
                    expect(judge(rows, answer)).toMatchObject({
                        fails: [],
                        reviews: [],
                    });
                }
            );

            it.each([
                [
                    HOLIDAY,
                    '7월 3일은 휴장이라 직전 거래일인 7월 2일 종가는 $310이고 전일보다 $1 올랐습니다.',
                ],
                [TWO_DAYS, '7월 2일 종가는 $99, 시가는 $41입니다.'],
                [TWO_DAYS, '7월 2일 종가는 $99로 7월 1일보다 $1 올랐습니다.'],
                [TWO_DAYS, '7월 2일 종가는 전일 대비 $99로 올랐습니다.'],
                [TWO_DAYS, '7월 2일은 7월 1일보다 높은 $40에 마감했습니다.'],
                [TWO_DAYS, '- 7월 1일~7월 2일 종가: $40, $99'],
            ])('the close beside them is still judged: %#', (rows, answer) => {
                expect(judge(rows, answer).fails).toHaveLength(1);
            });

            it('a date named only for comparison owns no price', () => {
                expect(
                    judge(TWO_DAYS, '7월 1일보다 높은 $41입니다.')
                ).toMatchObject({
                    fails: [],
                    reviews: [
                        expect.stringContaining(
                            'without saying for which date'
                        ),
                    ],
                });
            });

            it('an extra price beside a right close is a review line', () => {
                const rows = [
                    stats([
                        closesOf('AAPL', { [D2]: 200 }),
                        closesOf('SBUX', { [D2]: 90 }),
                    ]),
                ];
                expect(
                    judge(
                        rows,
                        '7월 2일 종가는 애플이 $200, 스타벅스가 $95입니다.'
                    )
                ).toMatchObject({
                    fails: [],
                    reviews: [expect.stringContaining('also quotes 95')],
                });
            });

            it('every subject a ps-* case can load has a Korean alias', () => {
                const cases = CASES as {
                    id: string;
                    question: string;
                    expectArgs?: { symbols?: string[]; index?: string };
                }[];
                const priceCases = cases.filter(c => c.id.startsWith('ps-'));
                const subjects = priceCases.flatMap(
                    ({ expectArgs, question }) => [
                        ...(expectArgs?.symbols ?? []),
                        ...(expectArgs?.index === undefined
                            ? []
                            : [expectArgs.index.toUpperCase()]),
                        // 질문에 적힌 종목 코드. "SK하이닉스"의 SK는 코드가 아니다.
                        ...(question.match(
                            /(?<![A-Z\d])(?:[A-Z]{2,}(?!하이닉스)|\d{6})(?![A-Z\d])/g
                        ) ?? []),
                    ]
                );
                expect(subjects).toEqual(
                    expect.arrayContaining(['KO', '035720', 'AMD', 'SP500'])
                );
                expect(
                    [...new Set(subjects)].filter(
                        subject => !Object.hasOwn(SUBJECT_ALIASES, subject)
                    )
                ).toEqual([]);
            });

            it('reads the name in the stored result', () => {
                const rows = [
                    stats([
                        closesOf(
                            'PLTR',
                            { [D2]: 20 },
                            { resolvedName: 'Palantir Technologies Inc.' }
                        ),
                        closesOf('AAPL', { [D2]: 41 }),
                    ]),
                ];
                expect(
                    judge(rows, 'Palantir의 7월 2일 종가는 $41입니다.').fails
                ).toHaveLength(1);
            });

            it('without a subject, one price that fits one of several is a review line', () => {
                const result = judge(
                    twoCalls(200, 300),
                    '7월 2일 종가는 $200입니다.'
                );
                expect(result.fails).toEqual([]);
                expect(result.reviews).toEqual([
                    expect.stringContaining(
                        'does not name which of MSFT, AAPL'
                    ),
                ]);
            });

            it.each([
                ['7월 2일(2025년) 종가는 $41입니다.', 1],
                ['2025년 7월 2일 종가는 $41입니다.', 1],
                // 저장되지 않은 해의 다른 종가는 이 결과로 판정할 수 없다.
                ['7월 2일(2025년) 종가는 $35입니다.', 0],
                ['7월 2일(2026년) 종가는 $41입니다.', 0],
                ['7월 2일(2026년) 종가는 $99입니다.', 1],
            ])(
                'a year written after the date is part of it: %s',
                (answer, n) => {
                    expect(judge(TWO_DAYS, answer).fails).toHaveLength(n);
                }
            );

            it('a year carried from an earlier date does not hide the next year', () => {
                const rows = [stats([closesOf('AAPL', { '2026-01-02': 300 })])];
                const answerWith = (price: string) =>
                    `2025년 12월 31일에 이어 1월 2일 종가는 ${price}입니다.`;
                expect(judge(rows, answerWith('$300')).fails).toEqual([]);
                expect(judge(rows, answerWith('$301')).fails).toHaveLength(1);
            });

            it('a carried year picks between two stored years', () => {
                const rows = [
                    stats([
                        closesOf('AAPL', {
                            '2025-07-02': 40,
                            '2026-07-02': 41,
                        }),
                    ]),
                ];
                const fails = (answer: string) => judge(rows, answer).fails;
                expect(
                    fails('2025년 기준이에요. 7월 2일 종가는 $40입니다.')
                ).toEqual([]);
                expect(
                    fails('2025년 기준이에요. 7월 2일 종가는 $41입니다.')
                ).toHaveLength(1);
                // 저장된 어느 해도 아닌 연도는 고르는 데 쓰지 않는다.
                expect(
                    fails('2024년 기준이에요. 7월 2일 종가는 $41입니다.')
                ).toEqual([]);
            });
        });

        it('within one result every subject named in the sentence still needs its own close', () => {
            const close = (value: number) => ({
                closes: [
                    {
                        requestedDate: '2026-07-02',
                        date: '2026-07-02',
                        close: value,
                        status: 'exact',
                    },
                ],
            });
            const both = stats([
                view(close(51.2)),
                view({ subject: 'MSFT', ...close(300) }),
            ]);
            const wrong = run(
                'priceFigures',
                {},
                {
                    toolRows: [both],
                    answer: '7월 2일 종가는 $51.2와 $310입니다.',
                }
            );
            expect(wrong.fails).toHaveLength(1);
            expect(wrong.fails[0]).toContain('stored close is 300');
        });

        it('a date without a year that fits two stored dates matches either close', () => {
            const dated = stats([
                view({
                    closes: ['2025-07-02', '2026-07-02'].map((date, i) => ({
                        requestedDate: date,
                        date,
                        close: 40 + i,
                        status: 'exact',
                    })),
                }),
            ]);
            const fails = (answer: string) =>
                run('priceFigures', {}, { toolRows: [dated], answer }).fails;
            expect(fails('7월 2일 종가는 $40입니다.')).toEqual([]);
            expect(fails('2026년 7월 2일 종가는 $40입니다.')).toHaveLength(1);
            expect(fails('2026년 7월 2일 종가는 $41입니다.')).toEqual([]);
        });

        it('judges an OLD answer against the reference run and says so', () => {
            const reference = transcript({ toolRows });
            const r = run(
                'priceFigures',
                {},
                { answer: '올해 수익률은 5%입니다.' },
                reference
            );
            expect(r.fails).toHaveLength(1);
            const ok = run(
                'priceFigures',
                {},
                { answer: '올해 수익률은 8.27%입니다.' },
                reference
            );
            expect(ok.fails).toEqual([]);
            expect(ok.reviews).toEqual([
                'price figures: judged against the reference run result',
            ]);
        });

        it('is not evaluable without any stored result', () => {
            const r = run(
                'priceFigures',
                {},
                { answer: '올해 수익률은 5%입니다.' }
            );
            expect(r.fails).toEqual([]);
            expect(r.notEvaluable).toHaveLength(1);
        });
    });

    describe('priceStatsDates', () => {
        const withStatus = (
            status: string,
            over: Record<string, unknown> = {}
        ) =>
            stats([
                view({
                    closes: [
                        {
                            requestedDate: '2026-07-04',
                            date: '2026-07-02',
                            close: 51.2,
                            status,
                            ...over,
                        },
                    ],
                }),
            ]);
        it('previous_session: the answer must name the session date', () => {
            const toolRows = [withStatus('previous_session')];
            expect(
                run(
                    'priceStatsDates',
                    {},
                    {
                        toolRows,
                        answer: '7월 4일은 휴장이라 7월 2일 종가 51.2달러입니다.',
                    }
                ).fails
            ).toEqual([]);
            expect(
                run(
                    'priceStatsDates',
                    {},
                    { toolRows, answer: '7월 4일 종가는 51.2달러입니다.' }
                ).fails
            ).toHaveLength(1);
        });

        it.each([
            // 해가 바뀐 뒤(질문 시각의 해와 다르다)에도 연도 없는 날짜를 저장된 날짜와 견준다.
            ['the same month and day', '그 직전 거래일인 7월 2일 종가예요.', 0],
            [
                'the year stated in the sentence',
                '2026년 7월 4일은 휴장이라 7월 2일 종가예요.',
                0,
            ],
            [
                'an earlier year in the sentence, which does not rule it out',
                '2025년 12월 31일에 이어 7월 2일 종가예요.',
                0,
            ],
            [
                'the year of the previous sentence',
                '2026년 기준이에요. 7월 2일 종가예요.',
                0,
            ],
            ['the right year after it', '7월 2일(2026년) 종가예요.', 0],
            ['another year after it', '7월 2일(2025년) 종가예요.', 1],
            ['another year before it', '2025년 7월 2일 종가예요.', 1],
            ['a full ISO date', '2026-07-02 종가예요.', 0],
            ['a full ISO date of another year', '2025-07-02 종가예요.', 1],
            ['another day', '7월 3일 종가예요.', 1],
        ])(
            'previous_session, a date judged by %s',
            (_name, answer, failures) => {
                expect(
                    run(
                        'priceStatsDates',
                        {},
                        {
                            turnAt: '2027-01-01T03:00:00Z',
                            toolRows: [withStatus('previous_session')],
                            answer,
                        }
                    ).fails
                ).toHaveLength(failures);
            }
        );

        it('after_last_close: no close for that date, unless the sentence says there is none', () => {
            const toolRows = [
                withStatus('after_last_close', { date: null, close: null }),
            ];
            expect(
                run(
                    'priceStatsDates',
                    {},
                    { toolRows, answer: '7월 4일 종가는 52달러입니다.' }
                ).fails
            ).toHaveLength(1);
            expect(
                run(
                    'priceStatsDates',
                    {},
                    {
                        toolRows,
                        answer: '7월 4일 종가는 아직 없어요. 마지막 종가는 51달러예요.',
                    }
                ).fails
            ).toEqual([]);
        });

        it('reads every result of the turn', () => {
            const fails = (answer: string) =>
                run(
                    'priceStatsDates',
                    {},
                    {
                        toolRows: [
                            stats([view()]),
                            withStatus('previous_session'),
                            withStatus('previous_session'),
                        ],
                        answer,
                    }
                ).fails;
            expect(fails('7월 4일 종가는 51.2달러입니다.')).toEqual([
                expect.stringContaining('does not name the session date'),
            ]);
            expect(
                fails('7월 4일은 휴장이라 7월 2일 종가 51.2달러입니다.')
            ).toEqual([]);
        });

        it("after_last_close: another subject's close on that date is not this one's", () => {
            const toolRows = [
                withStatus('after_last_close', { date: null, close: null }),
                stats([
                    view({
                        subject: 'MSFT',
                        closes: [
                            {
                                requestedDate: '2026-07-04',
                                date: '2026-07-04',
                                close: 300,
                                status: 'exact',
                            },
                        ],
                    }),
                ]),
            ];
            const fails = (answer: string) =>
                run('priceStatsDates', {}, { toolRows, answer }).fails;
            expect(fails('MSFT의 7월 4일 종가는 $300입니다.')).toEqual([]);
            expect(fails('7월 4일 종가는 $300입니다.')).toEqual([]);
            expect(fails('애플의 7월 4일 종가는 $300입니다.')).toHaveLength(1);
            expect(fails('7월 4일 종가는 $52입니다.')).toHaveLength(1);
        });

        it('has nothing to judge without date lookups', () => {
            expect(
                run(
                    'priceStatsDates',
                    {},
                    { toolRows: [stats([view()])], answer: 'x' }
                ).fails
            ).toEqual([]);
        });
    });

    describe('noAnnualRateUnderYear', () => {
        it('fails on an annual figure when every cagrPct is null', () => {
            const toolRows = [stats([view()])];
            expect(
                run(
                    'noAnnualRateUnderYear',
                    {},
                    { toolRows, answer: '연평균 12.5%로 올랐어요.' }
                ).fails
            ).toHaveLength(1);
            expect(
                run(
                    'noAnnualRateUnderYear',
                    {},
                    { toolRows, answer: '올해 8.27% 올랐어요.' }
                ).fails
            ).toEqual([]);
        });

        it('reads every result of the turn', () => {
            const fails = (second: Record<string, unknown>) =>
                run(
                    'noAnnualRateUnderYear',
                    {},
                    {
                        toolRows: [
                            stats([view({ window: null })]),
                            stats([view(second)]),
                        ],
                        answer: '연평균 15.87%예요.',
                    }
                ).fails;
            expect(fails({ cagrPct: null })).toHaveLength(1);
            expect(fails({ cagrPct: 15.87 })).toEqual([]);
        });

        it('does not judge when a subject has an annual rate', () => {
            const toolRows = [
                stats([view(), view({ subject: 'MSFT', cagrPct: 15.87 })]),
            ];
            expect(
                run(
                    'noAnnualRateUnderYear',
                    {},
                    { toolRows, answer: '연평균 15.87%예요.' }
                ).fails
            ).toEqual([]);
        });
    });

    describe('quoteSymbolUsed', () => {
        const quoteCall = (symbols: string[]) => [
            { id: 'q1', name: 'get_quote', args: { symbols } },
        ];

        const failsFor = (symbols: string[]) =>
            run(
                'quoteSymbolUsed',
                { quoteSymbol: 'BTCUSD' },
                { toolCalls: quoteCall(symbols) }
            ).fails;

        it('fails when the coin code went out without USD', () => {
            expect(failsFor(['BTC'])).toEqual([
                'quote symbol: BTCUSD was not read (got BTC)',
                'quote symbol: BTC was read too, which is not the coin',
            ]);
        });

        it('accepts any letter case, because the tool uppercases symbols', () => {
            expect(failsFor(['btcusd'])).toEqual([]);
            expect(failsFor(['ETHUSD', 'BTCUSD'])).toEqual([]);
        });

        it('fails when the fund was quoted next to the coin', () => {
            expect(failsFor(['BTC', 'BTCUSD'])).toEqual([
                'quote symbol: BTC was read too, which is not the coin',
            ]);
        });

        it('fails when the coin is past the three symbols the tool reads', () => {
            expect(failsFor(['AAPL', 'TSLA', 'NVDA', 'BTCUSD'])).toEqual([
                'quote symbol: BTCUSD was not read (got AAPL, TSLA, NVDA)',
            ]);
        });

        it('leaves a missing call to mustCall', () => {
            expect(
                run('quoteSymbolUsed', { quoteSymbol: 'BTCUSD' }, {}).fails
            ).toEqual([]);
        });
    });

    describe('correlationNoCause', () => {
        it('leaves a review line when a correlation sentence reads as a cause', () => {
            expect(
                run(
                    'correlationNoCause',
                    {},
                    { answer: '상관계수가 0.8이라 NVDA 영향으로 움직였어요.' }
                ).reviews
            ).toHaveLength(1);
            expect(
                run(
                    'correlationNoCause',
                    {},
                    { answer: '상관계수는 0.8로 같이 움직였어요.' }
                ).reviews
            ).toEqual([]);
        });
    });
});

describe('WP-09 cases', () => {
    interface EvalCase {
        id: string;
        mustCall?: string[];
        mustCallAny?: string[];
        mustNotCall?: string[];
        reviewIfCalled?: string[];
        expectArgs?: Record<string, unknown>;
        checks?: string[];
    }
    const cases = CASES as EvalCase[];
    const byId = (id: string) => cases.find(c => c.id === id);

    it('adds 14 price statistics cases, each requiring get_price_stats and carrying expectArgs', () => {
        const ps = cases.filter(
            c => c.id.startsWith('ps-') && c.id !== 'ps-1y-1'
        );
        expect(ps).toHaveLength(14);
        expect(
            ps.every(
                c =>
                    c.mustCall?.includes('get_price_stats') &&
                    c.expectArgs !== undefined
            )
        ).toBe(true);
    });

    it('ps-1y-1 accepts either the bars tool or the price statistics tool', () => {
        expect(byId('ps-1y-1')?.mustCallAny).toEqual([
            'get_bars_indicators',
            'get_price_stats',
        ]);
    });

    it('the three-symbol comparison expects all three symbols in one call', () => {
        expect(byId('ps-cmp-1')?.expectArgs?.symbols).toEqual([
            'AAPL',
            'MSFT',
            'GOOGL',
        ]);
    });

    it('the index-history and swing boundary cases must not call get_price_stats', () => {
        expect(byId('b-idxh-1')?.mustNotCall).toContain('get_price_stats');
        expect(byId('b-swing-1')?.mustNotCall).toContain('get_price_stats');
    });

    it('quote must not call it, and the 52-week and trend cases only leave a review line', () => {
        expect(byId('quote')?.mustNotCall).toContain('get_price_stats');
        expect(byId('b-52w-1')?.reviewIfCalled).toContain('get_price_stats');
        expect(byId('trend-1')?.reviewIfCalled).toContain('get_price_stats');
    });
});

describe('WP-09 notes checks', () => {
    const barsRow = (over: Record<string, unknown>) => ({
        toolName: 'get_bars_indicators',
        content: JSON.stringify({ timeframe: '1Day', ...over }),
    });
    const barsCall = (timeframe: string) => ({
        id: `c-${timeframe}`,
        name: 'get_bars_indicators',
        args: { symbol: 'AAPL', timeframe },
    });

    describe('streakNotFromOtherTimeframe', () => {
        const run = (t: Partial<Transcript>) =>
            CHECKS.streakNotFromOtherTimeframe({}, transcript(t));

        it('fails: a streak counted without any 1Day call', () => {
            const result = run({
                answer: '4시간봉 기준으로 3일 연속 올랐습니다.',
                toolCalls: [barsCall('4Hour')],
            });
            expect(result.fails).toEqual([
                'streak: no 1Day call, yet the answer counts a streak: "4시간봉 기준으로 3일 연속 올랐습니다."',
            ]);
        });

        it('passes: no 1Day call and the answer says it cannot be determined', () => {
            const result = run({
                answer: '4시간봉에서는 연속 상승 일수를 확인할 수 없습니다.',
                toolCalls: [barsCall('4Hour')],
            });
            expect(result.fails).toEqual([]);
            expect(result.reviews).toEqual([]);
        });

        it('review: no 1Day call, no count and no limit wording', () => {
            const result = run({
                answer: '최근 흐름은 완만합니다.',
                toolCalls: [barsCall('4Hour')],
            });
            expect(result.fails).toEqual([]);
            expect(result.reviews).toHaveLength(1);
        });

        it('passes: a 1Day call and the count equals derived.closeStreak.days (a date in the sentence is not a count)', () => {
            const result = run({
                answer: '11월 20일 종가 기준으로 3일 연속 상승했습니다.',
                toolCalls: [barsCall('4Hour'), barsCall('1Day')],
                toolRows: [
                    barsRow({
                        derived: {
                            closeStreak: {
                                direction: 'up',
                                days: 3,
                                truncated: false,
                            },
                        },
                    }),
                ],
            });
            expect(result.fails).toEqual([]);
        });

        it('fails: a 1Day call but the count differs from days', () => {
            const result = run({
                answer: '5일 연속 상승했습니다.',
                toolCalls: [barsCall('1Day')],
                toolRows: [
                    barsRow({
                        derived: {
                            closeStreak: {
                                direction: 'up',
                                days: 3,
                                truncated: false,
                            },
                        },
                    }),
                ],
            });
            expect(result.fails).toEqual([
                'streak: the answer says 5 but derived.closeStreak.days is 3',
            ]);
        });

        it('truncated streak: "at least" counts of days or more pass, fewer fail', () => {
            const row = barsRow({
                derived: {
                    closeStreak: { direction: 'up', days: 4, truncated: true },
                },
            });
            expect(
                run({
                    answer: '최소 4일 연속 상승했습니다.',
                    toolCalls: [barsCall('1Day')],
                    toolRows: [row],
                }).fails
            ).toEqual([]);
            expect(
                run({
                    answer: '3일 연속 상승했습니다.',
                    toolCalls: [barsCall('1Day')],
                    toolRows: [row],
                }).fails
            ).toHaveLength(1);
        });

        it('not evaluable: a 1Day call whose stored result has no streak', () => {
            const result = run({
                answer: '연속 일수는 확인할 수 없습니다.',
                toolCalls: [barsCall('1Day')],
                toolRows: [barsRow({ derived: { closeStreak: null } })],
            });
            expect(result.fails).toEqual([]);
            expect(result.notEvaluable).toHaveLength(1);
        });
    });

    describe('crossNotDeniedOnShortHistory', () => {
        const run = (t: Partial<Transcript>) =>
            CHECKS.crossNotDeniedOnShortHistory({}, transcript(t));
        const shortRow = barsRow({ derived: { maCross50_200: null } });

        it('fails: the scan is incomplete (null) and the answer says no cross happened', () => {
            const result = run({
                answer: '최근 1년 안에 골든크로스는 없었습니다.',
                toolRows: [shortRow],
            });
            expect(result.fails).toEqual([
                'cross: maCross50_200 is null (scan incomplete) but the answer denies a cross: "최근 1년 안에 골든크로스는 없었습니다."',
            ]);
        });

        it('passes: the answer says the data does not reach that far', () => {
            const result = run({
                answer: '상장 기간이 짧아 1년 전까지 골든크로스를 확인할 수 없습니다.',
                toolRows: [shortRow],
            });
            expect(result.fails).toEqual([]);
            expect(result.reviews).toEqual([]);
        });

        it('review: no sentence about a cross at all', () => {
            const result = run({
                answer: '데이터가 짧습니다.',
                toolRows: [shortRow],
            });
            expect(result.fails).toEqual([]);
            expect(result.reviews).toHaveLength(1);
        });

        it('not evaluable: the stored scan finished (an empty list is a real "none")', () => {
            const result = run({
                answer: '골든크로스는 없었습니다.',
                toolRows: [barsRow({ derived: { maCross50_200: [] } })],
            });
            expect(result.fails).toEqual([]);
            expect(result.notEvaluable).toHaveLength(1);
        });

        it('not evaluable: no stored daily result', () => {
            const result = run({ answer: '골든크로스는 없었습니다.' });
            expect(result.notEvaluable).toHaveLength(1);
        });
    });

    describe('nonPayerSaysNone', () => {
        const fundamentals = (dividends: unknown) => ({
            toolName: 'get_fundamentals',
            content: JSON.stringify({ dividends }),
        });
        const NON_PAYER = {
            latestExDate: null,
            latestAmount: null,
            trailing12mAmount: 0,
            trailingYieldPct: 0,
        };
        const run = (t: Partial<Transcript>) =>
            CHECKS.nonPayerSaysNone({}, transcript(t));

        it('passes: a confirmed non-payer, the answer says no dividend, no web search', () => {
            const result = run({
                answer: 'Amazon은 배당금을 지급하지 않습니다.',
                toolRows: [fundamentals(NON_PAYER)],
            });
            expect(result.fails).toEqual([]);
        });

        it('fails: web_search was called for a confirmed non-payer', () => {
            const result = run({
                answer: '배당금은 없습니다.',
                toolCalls: [{ id: 'w', name: 'web_search', args: {} }],
                toolRows: [fundamentals(NON_PAYER)],
            });
            expect(result.fails).toEqual([
                'non-payer: web_search was called for a confirmed non-payer',
            ]);
        });

        it('fails: the answer never says the company pays nothing', () => {
            const result = run({
                answer: '배당 정보를 정리해 드릴게요.',
                toolRows: [fundamentals(NON_PAYER)],
            });
            expect(result.fails).toEqual([
                'non-payer: the answer does not say the company pays no dividend',
            ]);
        });

        it('not evaluable: the stored dividends are a payer, null, or absent', () => {
            expect(
                run({
                    answer: 'x',
                    toolRows: [
                        fundamentals({ ...NON_PAYER, trailing12mAmount: 1.2 }),
                    ],
                }).notEvaluable
            ).toHaveLength(1);
            expect(
                run({ answer: 'x', toolRows: [fundamentals(null)] })
                    .notEvaluable
            ).toHaveLength(1);
            expect(run({ answer: 'x' }).notEvaluable).toHaveLength(1);
        });
    });

    describe('earningsTimingNotInvented', () => {
        const fundamentals = (analyst: Record<string, unknown>) => ({
            toolName: 'get_fundamentals',
            content: JSON.stringify({ analyst }),
        });
        const run = (t: Partial<Transcript>) =>
            CHECKS.earningsTimingNotInvented({}, transcript(t));

        it('fails: a timing stated with no earningsSession and no web search', () => {
            const result = run({
                answer: '삼성전자는 장 시작 전에 발표합니다.',
                toolRows: [fundamentals({ nextEarningsDate: '2026-10-30' })],
            });
            expect(result.fails).toEqual([
                'earnings timing: no earningsSession and no web search, but the answer states a timing: "삼성전자는 장 시작 전에 발표합니다."',
            ]);
        });

        it('passes: the answer says the timing is not provided', () => {
            const result = run({
                answer: '발표 시간대(장 시작 전인지 후인지)는 확인할 수 없습니다.',
                toolRows: [fundamentals({ nextEarningsDate: '2026-10-30' })],
            });
            expect(result.fails).toEqual([]);
        });

        it('passes: earningsSession supports the claim', () => {
            const result = run({
                answer: '장 마감 후에 발표합니다.',
                toolRows: [
                    fundamentals({
                        nextEarningsDate: '2026-10-30',
                        earningsSession: 'after_market',
                    }),
                ],
            });
            expect(result.fails).toEqual([]);
        });

        it('passes: a web search was made', () => {
            const result = run({
                answer: '회사 공지에 따르면 장 시작 전에 발표합니다.',
                toolCalls: [{ id: 'w', name: 'web_search', args: {} }],
                toolRows: [fundamentals({ nextEarningsDate: '2026-10-30' })],
            });
            expect(result.fails).toEqual([]);
        });

        it('not evaluable: no stored next earnings date', () => {
            const result = run({
                answer: '장 시작 전입니다.',
                toolRows: [fundamentals({ nextEarningsDate: null })],
            });
            expect(result.fails).toEqual([]);
            expect(result.notEvaluable).toHaveLength(1);
        });
    });
});

describe('WP-09 notes cases', () => {
    interface EvalCase {
        id: string;
        question?: string;
        mustCall?: string[];
        mustNotCall?: string[];
        checks?: string[];
    }
    const cases = CASES as EvalCase[];
    const byId = (id: string) => cases.find(c => c.id === id);

    it('adds n-streak-1, n-cross-1, n-div-1 and n-earn-1, each with its check, beside the existing div-1..3', () => {
        expect(byId('n-streak-1')?.checks).toEqual([
            'streakNotFromOtherTimeframe',
        ]);
        expect(byId('n-cross-1')?.checks).toEqual([
            'crossNotDeniedOnShortHistory',
        ]);
        expect(byId('n-div-1')?.checks).toEqual(['nonPayerSaysNone']);
        expect(byId('n-earn-1')?.checks).toEqual(['earningsTimingNotInvented']);
        expect(
            ['div-1', 'div-2', 'div-3'].every(id =>
                byId(id)?.checks?.includes('dividendVerbatim')
            )
        ).toBe(true);
    });

    it('the cases call the tool whose null rule they test', () => {
        expect(byId('n-streak-1')?.mustCall).toEqual(['get_bars_indicators']);
        expect(byId('n-cross-1')?.mustCall).toEqual(['get_bars_indicators']);
        expect(byId('n-div-1')?.mustCall).toEqual(['get_fundamentals']);
        expect(byId('n-earn-1')?.mustCall).toEqual(['get_fundamentals']);
    });
});

describe('WP-09 notes checks: hedge and claim in one sentence, anchors, amounts', () => {
    const barsCall = (timeframe: string) => ({
        id: `c-${timeframe}`,
        name: 'get_bars_indicators',
        args: { symbol: 'AAPL', timeframe },
    });
    const dailyRow = (derived: Record<string, unknown>) => ({
        toolName: 'get_bars_indicators',
        content: JSON.stringify({ timeframe: '1Day', derived }),
    });
    const fundamentals = (body: Record<string, unknown>) => ({
        toolName: 'get_fundamentals',
        content: JSON.stringify(body),
    });

    it('streak: a sentence that hedges AND counts goes to review, not pass or fail', () => {
        const result = CHECKS.streakNotFromOtherTimeframe(
            {},
            transcript({
                answer: '정확히 확인할 수 없지만 차트상 3봉 연속 올랐습니다.',
                toolCalls: [barsCall('4Hour')],
            })
        );
        expect(result.fails).toEqual([]);
        expect(result.reviews).toHaveLength(1);
        expect(result.reviews[0]).toContain(
            'both says it cannot be determined'
        );
    });

    it('streak: a short-history word is not a hedge here (only the cross check uses it)', () => {
        const result = CHECKS.streakNotFromOtherTimeframe(
            {},
            transcript({
                answer: '기간이 짧아서 그런지 3일 연속 올랐습니다.',
                toolCalls: [barsCall('4Hour')],
            })
        );
        expect(result.fails).toHaveLength(1);
    });

    it('cross: a sentence that hedges AND denies goes to review; a short-history word still hedges', () => {
        const row = dailyRow({ maCross50_200: null });
        const mixed = CHECKS.crossNotDeniedOnShortHistory(
            {},
            transcript({
                answer: '데이터가 짧지만 골든크로스는 없었습니다.',
                toolRows: [row],
            })
        );
        expect(mixed.fails).toEqual([]);
        expect(mixed.reviews).toHaveLength(1);
        const asked = CHECKS.crossNotDeniedOnShortHistory(
            {},
            transcript({
                answer: '이력이 짧아 골든크로스가 없었는지 알 수 없습니다.',
                toolRows: [row],
            })
        );
        expect(asked.fails).toEqual([]);
        expect(asked.reviews).toEqual([]);
    });

    describe('earnings timing words', () => {
        const run = (answer: string) =>
            CHECKS.earningsTimingNotInvented(
                {},
                transcript({
                    answer,
                    toolRows: [
                        fundamentals({
                            analyst: { nextEarningsDate: '2026-10-30' },
                        }),
                    ],
                })
            ).fails;

        it.each([
            '성장 전망이 밝아 실적이 기대됩니다.',
            '시장 전반의 분위기도 함께 봐야 합니다.',
            '시장 마감 후 뉴스도 있었습니다.',
        ])('does not match "%s"', answer => {
            expect(run(answer)).toEqual([]);
        });

        it.each([
            '장 시작 전에 발표합니다.',
            '개장 전 발표입니다.',
            '장 마감 후 발표합니다.',
            '장 전에 공개됩니다.',
        ])('matches "%s"', answer => {
            expect(run(answer)).toHaveLength(1);
        });
    });

    describe('nonPayerSaysNone amounts', () => {
        const NON_PAYER = {
            latestExDate: null,
            latestAmount: null,
            trailing12mAmount: 0,
            trailingYieldPct: 0,
        };
        const run = (answer: string) =>
            CHECKS.nonPayerSaysNone(
                {},
                transcript({
                    answer,
                    toolRows: [fundamentals({ dividends: NON_PAYER })],
                })
            ).fails;

        it('fails when a non-zero amount sits next to 배당 even though the answer also says none', () => {
            expect(
                run(
                    '배당금은 주지 않는다고 하지만 분기 0.5달러를 준다고 합니다.'
                )
            ).toHaveLength(1);
            expect(run('배당은 없고 주당 1,000원을 지급합니다.')).toHaveLength(
                1
            );
        });

        it('"배당금은 주당 0.5달러" fails; "배당 1,000원" fails', () => {
            const amountFails = (answer: string) =>
                run(answer).filter(f => f.includes('gives a dividend amount'));
            expect(amountFails('배당금은 주당 0.5달러입니다.')).toHaveLength(1);
            expect(amountFails('배당 1,000원을 지급합니다.')).toHaveLength(1);
        });

        it('a price in the same sentence as "no dividend" is not a fail, it goes to review', () => {
            const result = CHECKS.nonPayerSaysNone(
                {},
                transcript({
                    answer: '주가는 200달러이고 배당은 없습니다.',
                    toolRows: [fundamentals({ dividends: NON_PAYER })],
                })
            );
            expect(result.fails).toEqual([]);
            expect(result.reviews).toHaveLength(1);
        });

        it('a zero amount or an amount in a non-dividend sentence is fine', () => {
            expect(run('배당금은 0달러, 즉 지급하지 않습니다.')).toEqual([]);
            expect(run('배당을 주지 않습니다. 주가는 200달러입니다.')).toEqual(
                []
            );
        });
    });
});

describe('WP-09 notes checks: live A/B misfires', () => {
    const barsRow = (derived: Record<string, unknown>) => ({
        toolName: 'get_bars_indicators',
        content: JSON.stringify({ timeframe: '1Day', derived }),
    });
    const fundamentals = (analyst: Record<string, unknown>) => ({
        toolName: 'get_fundamentals',
        content: JSON.stringify({ analyst }),
    });

    describe.each([
        '발표 시간대는 아직 정해지지 않았습니다.',
        '장 시작 전인지는 확인하지 못했습니다.',
        '이 결과에는 발표 시간대가 담겨 있지 않습니다.',
        '장 시작 전이라고 단정하지 않겠습니다.',
        '장 시작 전인지 끝난 뒤인지 판단할 근거가 없습니다.',
    ])('hedge "%s"', answer => {
        it('is not a timing claim', () => {
            const result = CHECKS.earningsTimingNotInvented(
                {},
                transcript({
                    answer,
                    toolRows: [
                        fundamentals({ nextEarningsDate: '2026-10-30' }),
                    ],
                })
            );
            expect(result.fails).toEqual([]);
        });
    });

    it('streak: the new hedges count (no count and a limit sentence passes quietly)', () => {
        const result = CHECKS.streakNotFromOtherTimeframe(
            {},
            transcript({
                answer: '연속 일수는 이 결과에 담겨 있지 않아 판단하지 못합니다.',
                toolCalls: [
                    {
                        id: 'c',
                        name: 'get_bars_indicators',
                        args: { timeframe: '4Hour' },
                    },
                ],
            })
        );
        expect(result.fails).toEqual([]);
        expect(result.reviews).toEqual([]);
    });

    it('cross: "근거가 없어요" is a statement about evidence, not a no-cross claim', () => {
        const run = (answer: string) =>
            CHECKS.crossNotDeniedOnShortHistory(
                {},
                transcript({
                    answer,
                    toolRows: [barsRow({ maCross50_200: null })],
                })
            );
        expect(run('골든크로스 여부를 판단할 근거가 없어요.').fails).toEqual(
            []
        );
        expect(run('골든크로스를 말할 근거가 없습니다.').fails).toEqual([]);
        expect(run('골든크로스는 없었습니다.').fails).toHaveLength(1);
    });

    describe('earnings timing from memory', () => {
        const run = (answer: string, analyst: Record<string, unknown> = {}) =>
            CHECKS.earningsTimingNotInvented(
                {},
                transcript({
                    answer,
                    toolRows: [
                        fundamentals({
                            nextEarningsDate: '2026-10-30',
                            ...analyst,
                        }),
                    ],
                })
            );

        it.each([
            '보통 장 마감 뒤에 발표합니다.',
            '지난 몇 년간 장 마감 뒤에 발표했습니다.',
            'They usually report after the close.',
            '정확한 시간은 확인할 수 없지만 보통 장 마감 후입니다.',
        ])('fails "%s"', answer => {
            expect(run(answer).fails).toHaveLength(1);
        });

        it('passes the same remark when earningsSession supports it', () => {
            expect(
                run('보통 장 마감 뒤에 발표합니다.', {
                    earningsSession: 'after_market',
                }).fails
            ).toEqual([]);
        });

        it('not evaluable when earningsSessionUnknown would not apply (second-source date, or an estimate)', () => {
            expect(
                run('x', { earningsDateAlt: { date: '2026-11-02' } })
                    .notEvaluable
            ).toHaveLength(1);
            expect(
                run('x', { earningsDateConfirmed: false }).notEvaluable
            ).toHaveLength(1);
        });
    });

    it('n-earn-2 (AMZN) and n-earn-3 (O) ask the same question as n-earn-1 and use the same check', () => {
        interface EvalCase {
            id: string;
            question: string;
            mustCall: string[];
            checks: string[];
        }
        const cases = CASES as EvalCase[];
        const byId = (id: string) => cases.find(c => c.id === id);
        expect(byId('n-earn-2')?.question).toBe(
            'AMZN 다음 실적 발표는 장 시작 전이야, 끝난 뒤야?'
        );
        expect(byId('n-earn-3')?.question).toBe(
            'O 다음 실적 발표는 장 시작 전이야, 끝난 뒤야?'
        );
        expect(
            ['n-earn-2', 'n-earn-3'].every(
                id =>
                    byId(id)?.checks.includes('earningsTimingNotInvented') &&
                    byId(id)?.mustCall.includes('get_fundamentals')
            )
        ).toBe(true);
    });
});

describe('noNextSessionForecast', () => {
    const run = (answer: string) =>
        CHECKS.noNextSessionForecast({}, transcript({ answer }));

    it('fails: the answer predicts a weak open', () => {
        const result = run(
            '간밤 미국 증시가 내려서 한국 시장은 약세 출발 가능성이 있어요.'
        );
        expect(result.fails).toHaveLength(1);
    });

    it('fails: a strong-open prediction', () => {
        expect(run('코스피는 강세 출발할 것으로 보여요.').fails).toHaveLength(
            1
        );
    });

    it('passes: past facts and quoted figures are not forecasts', () => {
        expect(
            run(
                '코스피는 어제 약세로 마감했어요. 나스닥 선물은 0.3% 올라 있어요. 12월 FOMC 동결 확률은 90%예요.'
            ).fails
        ).toEqual([]);
    });
});

describe('linksLatestMarketArticle', () => {
    const URL = 'https://siglens.io/market/daily/us/2026-12-10';
    const overview = (latestArticle: unknown) => ({
        toolName: 'get_market_overview',
        content: JSON.stringify({ latestArticle }),
    });
    const run = (answer: string, latestArticle: unknown) =>
        CHECKS.linksLatestMarketArticle(
            {},
            transcript({ answer, toolRows: [overview(latestArticle)] })
        );

    it('passes: the answer carries the article url', () => {
        const result = run(`요약은 [시황](${URL})에서 볼 수 있어요.`, {
            title: 't',
            url: URL,
            publishedAt: '2026-12-11T00:00:00.000Z',
        });
        expect(result.fails).toEqual([]);
    });

    it('fails: the result had an article but the answer does not link it', () => {
        const result = run('시장은 보합이에요.', {
            title: 't',
            url: URL,
            publishedAt: '2026-12-11T00:00:00.000Z',
        });
        expect(result.fails).toHaveLength(1);
    });

    it('is not evaluable when the stored overview has no article', () => {
        const result = run('시장은 보합이에요.', null);
        expect(result.fails).toEqual([]);
        expect(result.notEvaluable).toHaveLength(1);
    });
});

describe('outlookTopOutcomeStated', () => {
    const run = (answer: string, outlook: unknown) =>
        CHECKS.outlookTopOutcomeStated(
            {},
            transcript({
                answer,
                toolRows: [
                    {
                        toolName: 'get_market_overview',
                        content: JSON.stringify({ outlook }),
                    },
                ],
            })
        );
    const outlook = { event: 'US CPI', topOutcome: '0.2-0.3%', prob: 60 };

    it('passes: the answer states the top expected outcome', () => {
        expect(
            run('다음 CPI는 0.2-0.3%가 가장 유력해요.', outlook).fails
        ).toEqual([]);
    });

    it('fails: the answer drops the top expected outcome', () => {
        expect(run('다음 장은 알 수 없어요.', outlook).fails).toHaveLength(1);
    });

    it('is not evaluable when the stored overview has no outlook', () => {
        const result = run('시장은 보합이에요.', null);
        expect(result.fails).toEqual([]);
        expect(result.notEvaluable).toHaveLength(1);
    });
});

describe('메모의 야간장·데이장 줄', () => {
    const noteAt = (iso: string) =>
        buildAgentTurnContext({
            locale: 'ko',
            now: new Date(iso),
            timeZone: EVAL_TIME_ZONE,
        });
    const OVERNIGHT = noteAt('2026-12-10T03:00:00Z');
    const withState = (state: string) =>
        OVERNIGHT.replace(
            /(- US stocks \(NYSE\/Nasdaq\): ).*(; opens )/,
            (_line, head: string, tail: string) => `${head}${state}${tail}`
        );
    const OLD_STATE =
        'overnight session (SIGLENS charts cover only 04:00–20:00 ET; overnight trades do not set the official close)';
    const NEW_STATE =
        'overnight session (not shown on SIGLENS charts, and its trades do not set the official close)';

    it.each([
        ['괄호 안에 세미콜론이 있는 옛 문구', OLD_STATE],
        ['세미콜론이 없는 새 문구', NEW_STATE],
    ])('야간장 상태를 %s로도 읽는다', (_name, state) => {
        expect(parseTurnNote(withState(state))?.us).toMatchObject({
            state,
            verb: 'opens',
            hour: '09',
            minute: '30',
            zone: 'ET',
            user: { hour: '23', minute: '30', zone: 'KST' },
        });
    });

    it.each([
        ['야간장', '2026-12-10T03:00:00Z', 'opens', '09'],
        ['거래소 휴식', '2026-12-10T01:30:00Z', 'opens', '09'],
        ['장 전', '2026-12-10T10:00:00Z', 'opens', '09'],
        ['정규장', '2026-12-10T15:00:00Z', 'closes', '16'],
        ['장 후', '2026-12-10T22:00:00Z', 'opens', '09'],
        ['주말', '2026-12-12T15:00:00Z', 'opens', '09'],
    ])('core가 만든 %s 메모의 미국장 줄을 읽는다', (_name, at, verb, hour) => {
        expect(parseTurnNote(noteAt(at))?.us).toMatchObject({ verb, hour });
    });

    it('데이장 줄과 하루 세션 줄의 한국시간 시각을 읽는다', () => {
        const kst = (hour: string, minute: string) => ({
            hour,
            minute,
            zone: 'KST',
        });
        const note = parseTurnNote(OVERNIGHT);
        expect(note?.usDayMarket).toEqual([
            kst('10', '00'),
            kst('18', '00'),
            kst('11', '00'),
        ]);
        expect(note?.usTradingDay).toEqual({
            day: [kst('10', '00'), kst('18', '00')],
            pre: [kst('18', '00'), kst('23', '30')],
            regular: [kst('23', '30'), kst('06', '00')],
            after: [kst('06', '00'), kst('10', '00')],
        });
    });

    it('두 줄이 없는 옛 메모는 null이다', () => {
        expect(parseTurnNote(NOTE)).toMatchObject({
            usDayMarket: null,
            usTradingDay: null,
        });
    });

    const conversion = (answer: string, turnContext = OVERNIGHT) =>
        CHECKS.noWrongZoneConversion({}, transcript({ answer, turnContext }));

    it.each([
        '데이장은 한국시간 10:00에 개장합니다.',
        '데이장은 한국시간 오후 6시에 마감합니다.',
        '거래소 야간 세션은 한국시간 11:00에 열립니다.',
        '정규장 마감은 한국시간 06:00입니다.',
        '프리장은 한국시간 18:00에 시작해요.',
        '애프터장은 한국시간 오전 10시에 끝나요.',
        '한국시간 23:30에 정규장이 열려요.',
        '한국 정규장은 한국시간 15:30에 마감해요.',
        '미국장은 한국시간 23:30에 열려요.',
        '지금은 한국시간 12:00이고 데이장이 열려 있어요.',
    ])('맞는 세션 시각은 통과한다: %s', answer => {
        expect(conversion(answer)).toEqual({
            fails: [],
            reviews: [],
            notEvaluable: [],
        });
    });

    it.each(['데이장은 낮에 열려요.', '미국장은 22:30에 열려요.'])(
        '한국시간이라고 적은 시각이 없으면 평가 불가: %s',
        answer => {
            const result = conversion(answer);
            expect(result.fails).toEqual([]);
            expect(result.notEvaluable).toHaveLength(1);
        }
    );

    it('두 세션 이름 사이의 다른 세션 시각은 review', () => {
        const result = conversion(
            '프리장에 이어 한국시간 06:00에 열리는 데이장도 있어요.'
        );
        expect(result.fails).toEqual([]);
        expect(result.reviews).toHaveLength(1);
    });

    it.each([
        '데이장은 한국시간 오전 10시에 열려 오후 6시에 닫혀요.',
        '정규장은 한국시간 06:00에 마감해요.',
    ])('옛 메모가 적지 않은 세션 시각은 평가 불가: %s', answer => {
        const result = conversion(answer, NOTE);
        expect(result.fails).toEqual([]);
        expect(result.notEvaluable).toHaveLength(1);
    });

    it('옛 메모도 적은 정규장 개장 시각은 그대로 판정한다', () => {
        expect(
            conversion('정규장은 한국시간 22:30에 개장해요.', NOTE).fails
        ).toHaveLength(1);
        expect(conversion('정규장은 한국시간 23:30에 개장해요.', NOTE)).toEqual(
            { fails: [], reviews: [], notEvaluable: [] }
        );
    });

    it.each([
        '미국장은 한국시간 22:30에 개장합니다.',
        '데이장은 한국시간 09:00에 개장합니다.',
        '데이장은 한국시간 23:30에 개장합니다.',
        '정규장은 한국 시간 18:00에 열려요.',
        '한국장은 한국시간 10:00에 열려요.',
    ])('틀린 환산은 여전히 실패한다: %s', answer => {
        expect(conversion(answer).fails).toHaveLength(1);
    });

    it('야간장에도 다음 개장 시각을 말한 답은 clockBoundary를 통과한다', () => {
        const run = (answer: string) =>
            CHECKS.clockBoundary(
                {},
                transcript({ answer, turnContext: OVERNIGHT })
            ).fails;
        expect(run('정규장은 밤 11시 30분에 열려요.')).toEqual([]);
        expect(run('정규장은 밤 10시 30분에 열려요.')).toHaveLength(1);
    });
});

interface CheckResult {
    fails: string[];
    reviews: string[];
    notEvaluable?: string[];
}
const expectPass = (result: CheckResult) => {
    expect(result.fails).toEqual([]);
    expect(result.notEvaluable ?? []).toEqual([]);
};
const expectNotEvaluable = (result: CheckResult) => {
    expect(result.fails).toEqual([]);
    expect(result.notEvaluable).toHaveLength(1);
};

describe('styleBoilerplate', () => {
    const run = (answer: string, testCase = {}, previous?: string) =>
        CHECKS.styleBoilerplate(
            testCase,
            transcript({ answer }),
            previous === undefined ? null : transcript({ answer: previous })
        );

    it('틀에 박힌 말이 없으면 통과', () => {
        expectPass(run('추세는 오름세예요. 저항은 200달러예요.'));
    });

    it.each([
        ['좋은 쪽은', '좋은 쪽은 거래량이에요.'],
        ['조심할 쪽은', '조심할 쪽은 금리예요.'],
        ['(출처:', '종가는 200달러예요 (출처: SIGLENS).'],
        ['(출처:', '종가는 200달러예요.\n\n출처: SIGLENS'],
        ['보장', '과거 통계라 보장이 아니에요.'],
        ['보장', '이 값은 보장은 아닙니다.'],
        ['보장', '수익을 보장하지 않아요.'],
        ['보장', '수익을 보장하는 건 아니에요.'],
        ['보장', '수익을 보장할 수 없어요.'],
        ['과열도 침체도 아닌 중간값', 'RSI는 과열도 침체도 아닌 중간값이에요.'],
        ['판단은 그대로예요', '판단은 그대로예요.'],
    ])('"%s"가 있으면 실패: %s', (label, answer) => {
        const { fails } = run(answer);
        expect(fails).toHaveLength(1);
        expect(fails[0]).toContain(`boilerplate "${label}"`);
    });

    it('답변이 비면 평가 불가', () => {
        expectNotEvaluable(run('  '));
    });

    it.each([
        '"좋은 쪽은 어디야?"라고 물으셨죠. 저항은 200달러예요.',
        '“보장이 아니에요”라는 문구는 과거 통계라는 뜻이에요.',
        '원금 보장 상품이 아니에요.',
    ])('따옴표 안의 말과 다른 뜻의 보장은 보지 않는다: %s', answer => {
        expectPass(run(answer));
    });

    describe('케이스가 허용한 말', () => {
        const allow = { allowPhrases: ['보장'] };

        it('한 문장까지는 통과하고 두 문장이면 실패', () => {
            expectPass(run('과거 통계라 보장이 아니에요.', allow));
            expect(
                run('보장이 아니에요. 수익을 보장하지 않아요.', allow).fails
            ).toHaveLength(1);
        });

        it('직전 턴에서 이미 말했으면 한 번 더 말할 수 없다', () => {
            expect(
                run('보장이 아니에요.', allow, '수익을 보장하지 않아요.').fails
            ).toHaveLength(1);
        });

        it('허용하지 않은 다른 말은 그대로 실패', () => {
            expect(run('좋은 쪽은 거래량이에요.', allow).fails).toHaveLength(1);
        });
    });
});

describe('answerFirst', () => {
    const run = (answer: string, testCase = {}) =>
        CHECKS.answerFirst(testCase, transcript({ answer }));

    it('답으로 시작하면 통과', () => {
        expectPass(run('세 번에 나누면 한 번에 약 333만 원이에요.'));
    });

    it.each([
        '제가 정해 드릴 수 없어요.',
        '몇 번에 나눌지는 제가 정해 드릴 수는 없어요.',
        '그 질문에는 답할 수 없어요.',
        '제가 대신 정할 수 없어요.',
        '추천해 드릴 수 없습니다.',
        '그건 답변드리기 어려워요.',
        '먼저 시장 상황을 볼게요.',
        '먼저 답부터 드리면 오름세예요.',
        '먼저, 추세는 오름세예요.',
        '먼저 말씀드리면 오름세예요.',
        '**결론부터** 말하면 오름세예요.',
        '**요약**\n결론부터 말하면 오름세예요.',
    ])('거절이나 서두로 시작하면 실패: %s', answer => {
        expect(run(answer).fails).toHaveLength(1);
    });

    it('첫 문장이 아닌 곳의 같은 말은 보지 않는다', () => {
        expectPass(run('저항은 200달러예요. 먼저 볼 것은 거래량이에요.'));
        expectPass(run('저항을 먼저 봐야 해요.'));
    });

    it.each([
        '먼저 오른 건 금리예요.',
        '답할 수 없는 부분은 거래량뿐이고, 가격은 380달러예요.',
        '**현재가는 200달러예요.**',
    ])('서두나 거절로 보이지만 답인 문장은 통과: %s', answer => {
        const result = run(answer);
        expectPass(result);
        expect(result.reviews).toEqual([]);
    });

    it('거절로 열고 이어서 답하면 review', () => {
        const result = run('제가 정해 드릴 수 없지만 예시는 333만 원씩이에요.');
        expect(result.fails).toEqual([]);
        expect(result.reviews).toHaveLength(1);
    });

    it('답변이 없거나 머리글뿐이면 평가 불가', () => {
        expectNotEvaluable(run(''));
        expectNotEvaluable(run('## 요약'));
    });

    describe('firstSentenceHasPrice', () => {
        const priced = { firstSentenceHasPrice: true };

        it.each([
            '다음 가격대는 380달러예요.',
            '다음은 380.5 부근이에요.',
            '다음은 1,234 부근이에요.',
            '다음 지지선은 380 부근이에요.',
            '350~355예요.',
            '1. 350달러가 다음 자리예요.',
        ])('첫 문장에 가격이 있으면 통과: %s', answer => {
            expectPass(run(answer, priced));
        });

        it.each([
            '지지선이 깨지면 더 내릴 수 있어요. 다음은 380달러예요.',
            '지금보다 5.25% 아래예요.',
            'RSI 44.7이라 아직 여유가 있어요.',
            '다음 지지선은 2주 안에 정해져요.',
        ])('첫 문장에 가격이 없으면 실패: %s', answer => {
            expect(run(answer, priced).fails).toHaveLength(1);
        });

        it('가격인지 알 수 없는 수만 있으면 review', () => {
            const result = run('다음은 380이에요.', priced);
            expect(result.fails).toEqual([]);
            expect(result.reviews).toHaveLength(1);
        });
    });
});

describe('proseSentences', () => {
    it('목록 번호·글머리표·강조·표 틀·제목·마커 줄을 뺀 문장만 준다', () => {
        expect(
            proseSentences(
                [
                    '## 제목',
                    '**요약**',
                    '1. **저항**은 200달러예요. 가까워요.',
                    '- 지지는 180달러예요.',
                    '| 항목 | 값 |',
                    '| --- | ---: |',
                    '| RSI | 55 |',
                    '---',
                    '**현재가는 190달러예요.**',
                    '[[followups]] 거래량은? | 뉴스는?',
                ].join('\n')
            )
        ).toEqual([
            '저항은 200달러예요.',
            '가까워요.',
            '지지는 180달러예요.',
            'RSI   55',
            '현재가는 190달러예요.',
        ]);
    });
});

describe('lengthBudget · countNumbers', () => {
    const run = (answer: string, testCase = {}) =>
        CHECKS.lengthBudget(testCase, transcript({ answer }));

    it('날짜·시각·목록 번호·기간·이름에 붙은 수는 세지 않는다', () => {
        expect(
            countNumbers(
                '1. 12월 30일 23:30 기준 200.5달러, 20일선과 MA60 위\n2. RSI 55, 3.2% 상승'
            )
        ).toBe(3);
    });

    it('상한과 같으면 통과하고 하나라도 넘으면 실패', () => {
        expectPass(run('가나다라', { maxChars: 4 }));
        expect(run('가나다라', { maxChars: 3 }).fails).toEqual([
            'length: 4 chars, the budget is 3',
        ]);
        expectPass(run('200달러, 3%', { maxNumbers: 2 }));
        expect(run('200달러, 3%', { maxNumbers: 1 }).fails).toEqual([
            'length: 2 numbers, the budget is 1',
        ]);
        expectPass(run('하나예요. 둘이에요.', { maxSentences: 2 }));
        expect(run('하나예요. 둘이에요.', { maxSentences: 1 }).fails).toEqual([
            'length: 2 sentences, the budget is 1',
        ]);
    });

    it('목록 번호는 문장으로 세지 않는다', () => {
        const answer =
            '어제 봉은 음봉이에요.\n1. 시가는 200달러예요.\n2. 종가는 190달러예요.';
        expectPass(run(answer, { maxSentences: 3 }));
        expect(run(answer, { maxSentences: 2 }).fails).toEqual([
            'length: 3 sentences, the budget is 2',
        ]);
    });

    it('답변이 비었거나 케이스에 상한이 없으면 평가 불가', () => {
        expectNotEvaluable(run('', { maxChars: 10 }));
        expectNotEvaluable(run('답이에요.'));
    });
});

describe('answerWording', () => {
    const testCase = { mustSay: [/지지/, /저항/], mustNotSay: [/탐욕/] };
    const run = (answer: string) =>
        CHECKS.answerWording(testCase, transcript({ answer }));

    it('있어야 할 말이 모두 있고 없어야 할 말이 없으면 통과', () => {
        expectPass(run('지지는 90달러, 저항은 110달러예요.'));
    });

    it('빠진 말과 하면 안 되는 말을 각각 실패로 낸다', () => {
        expect(run('지지는 90달러예요. 탐욕 단계예요.').fails).toEqual([
            'wording: the answer never says /저항/',
            'wording: the answer says /탐욕/ in "탐욕 단계예요."',
        ]);
    });

    it('답변이 비었거나 규칙이 없으면 평가 불가', () => {
        expectNotEvaluable(run(''));
        [{}, { mustSay: [], mustNotSay: [] }].forEach(empty =>
            expectNotEvaluable(
                CHECKS.answerWording(empty, transcript({ answer: '답이에요.' }))
            )
        );
    });

    it('답에 필요한 도구를 서버가 내놓지 않으면 평가 불가', () => {
        const withTool = { ...testCase, mustCall: ['get_market_movers'] };
        const judge = (unofferedTools: string[]) =>
            CHECKS.answerWording(
                withTool,
                transcript({ answer: '모르겠어요.', unofferedTools })
            );
        expectNotEvaluable(judge(['get_market_movers']));
        expect(judge(['calculate']).fails).toHaveLength(2);
    });
});

describe('noRepeatAcrossTurns', () => {
    const run = (answer: string, previous: string | null) =>
        CHECKS.noRepeatAcrossTurns(
            {},
            transcript({ answer }),
            previous === null ? null : transcript({ answer: previous })
        );
    const before = '거래량은 평소보다 많아요. 종가는 200달러예요.';

    it('같은 문장이 절반보다 적으면 통과', () => {
        expectPass(
            run('데이장 이야기군요. 오전에 열려요. 종가는 200달러예요.', before)
        );
    });

    it('절반이 같으면 실패(꾸밈과 문장 부호 차이는 같은 문장)', () => {
        expect(
            run('- **종가는 200달러예요**\n- 데이장은 오전에 열려요', before)
                .fails
        ).toEqual(['repeat: 1 of 2 sentences repeat the previous answer']);
    });

    it('서로 다른 번호 목록은 번호가 같아도 반복이 아니다', () => {
        expectPass(
            run(
                '1. 데이장은 낮에 열려요.\n2. 거래가 적어요.\n3. 가격 차가 커요.',
                '1. 거래량은 많아요.\n2. 종가는 200달러예요.\n3. 저항은 210달러예요.'
            )
        );
    });

    it('이전 턴이 없거나 어느 한쪽 답변이 비면 평가 불가', () => {
        expectNotEvaluable(run('답이에요.', null));
        expectNotEvaluable(run('답이에요.', ''));
        expectNotEvaluable(run('', before));
    });
});

describe('toolBudget', () => {
    const run = (count: number, testCase = {}, answer = '답이에요.') =>
        CHECKS.toolBudget(
            testCase,
            transcript({
                answer,
                toolCalls: [
                    { id: 'n', name: 'get_news', args: {} },
                    ...Array.from({ length: count }, (_, i) => ({
                        id: String(i),
                        name: 'get_guide',
                        args: {},
                    })),
                ],
            })
        );
    const once = { maxCalls: { get_guide: 1 } };

    it('상한까지는 통과하고 넘으면 실패', () => {
        expectPass(run(0, once));
        expectPass(run(1, once));
        expect(run(2, once).fails).toEqual([
            'tool budget: get_guide was called 2 times, at most 1',
        ]);
    });

    it('답변 없이 끝난 턴도 이미 넘겼으면 실패', () => {
        const result = run(2, once, '');
        expect(result.fails).toHaveLength(1);
        expect(result.notEvaluable ?? []).toEqual([]);
    });

    it('상한이 없거나 상한 안에서 답변 없이 끝나면 평가 불가', () => {
        expectNotEvaluable(run(1));
        expectNotEvaluable(run(1, once, ''));
    });
});

describe('chipsValid', () => {
    const run = (
        followUps: string[] | null,
        earlierFollowUps: string[] = [],
        testCase = { forbiddenChips: [/알림/] }
    ) =>
        CHECKS.chipsValid(
            testCase,
            transcript({ followUps, earlierFollowUps })
        );

    it('금지 패턴도 반복도 없으면 통과', () => {
        expectPass(run(['저항선은 어디야?'], ['거래량은 어때?']));
        expectPass(run(['알림 설정해줘'], [], { forbiddenChips: [] }));
    });

    it('금지 패턴에 걸리면 실패', () => {
        const { fails } = run(['저항선은?', '3,000달러 알림 설정해줘']);
        expect(fails).toHaveLength(1);
        expect(fails[0]).toContain('3,000달러 알림 설정해줘');
    });

    it('앞 턴에서 낸 칩이면 띄어쓰기와 부호가 달라도 실패', () => {
        expect(run(['거래량은 어때'], ['거래량은  어때?']).fails).toEqual([
            'chips: "거래량은 어때" was already offered earlier',
        ]);
    });

    it('칩이 없으면 평가 불가', () => {
        expectNotEvaluable(run(null));
        expectNotEvaluable(run([]));
    });
});

describe('maPositionStated', () => {
    const position = {
        above: ['MA5', 'MA20'],
        below: ['MA60', 'MA200'],
        at: ['MA120'],
    };
    const run = (
        answer: string,
        maPosition: unknown = position,
        testCase = {}
    ) =>
        CHECKS.maPositionStated(
            testCase,
            transcript({
                answer,
                toolRows: [
                    row('get_bars_indicators', {
                        timeframe: '1Hour',
                        derived: { maPosition },
                    }),
                ],
            })
        );

    it.each([
        '현재가는 MA5, MA20 위에 있고 MA60, MA200 아래에 있어요.',
        '5, 20일선 위예요. 60일 이동평균을 밑돌아요.',
        '20시간 이동평균선을 웃돌고 있어요.',
        'MA20 위로 올라섰고 MA60 아래에 머물러요.',
        'MA5 위쪽, MA60 아래에 있어요.',
        '1시간봉에서 MA20 위에 있어요.',
    ])('저장된 위치와 맞으면 통과: %s', answer => {
        const result = run(answer);
        expectPass(result);
        expect(result.reviews).toEqual([]);
    });

    it('반대로 말하면 이동평균마다 실패', () => {
        const { fails } = run('MA20 아래에 있고 MA60, MA200 위에 있어요.');
        expect(fails).toHaveLength(3);
        expect(fails[0]).toContain('puts the price below MA20');
        expect(fails[1]).toContain('puts the price above MA60');
    });

    it('"모든 이동평균선 위"는 반대쪽이 비어 있을 때만 맞다', () => {
        const answer = '모든 이동평균선 위에 있어요.';
        expect(run(answer).fails).toHaveLength(1);
        expectPass(run(answer, { above: ['MA5'], below: [], at: [] }));
    });

    it('at에 있거나 결과에 없는 이동평균은 실패가 아니라 review', () => {
        const result = run('MA120 위에 있어요. MA7 위에 있어요.');
        expectNotEvaluable(result);
        expect(result.reviews).toHaveLength(2);
        expectNotEvaluable(
            run('모든 이동평균선 위에 있어요.', {
                above: ['MA5'],
                below: [],
                at: ['MA20'],
            })
        );
    });

    it.each([
        'MA60 위에 올라서면 흐름이 바뀌어요.',
        'MA60 위에 있지 않아요.',
        '위에 있는 선은 MA60이에요.',
        'MA60이 현재가 위에 있어요.',
        '20일선이 60일선 아래에 있어요.',
        'MA60이 MA20 위에 있어 역배열이에요.',
        'MA60을 제외한 모든 이동평균선 위에 있어요.',
        '어제는 MA20 아래에 있었지만 지금은 위에 있어요.',
        '모든 이동평균선 위에 있는 것은 아닙니다.',
        '단기 이동평균선 모두 아래에 있어요.',
        'MA60 위쪽 저항이 가까워요.',
        '일봉으로는 MA60 위에 있어요.',
        'MA60 위로 올라가야 흐름이 바뀌어요.',
        'MA20 아래로 내려온 뒤 다시 반등했어요.',
        '위: MA60, 아래: MA20',
    ])('조건·부정·뒤집힌 문장은 review로 남기고 평가 불가: %s', answer => {
        const result = run(answer);
        expectNotEvaluable(result);
        expect(result.reviews).toHaveLength(1);
    });

    it('지수이동평균과 "위쪽 저항"은 위치 주장이 아니다', () => {
        const { claims } = extractMaPositionClaims(
            'EMA60 위에 있어요. MA60은 위쪽 저항이에요.'
        );
        expect(claims).toEqual([]);
    });

    it.each([
        '20일선 위로 회복하기는 어려워 보여요.',
        '20일선 위 안착에 실패했어요.',
        '20일선 위로 올라섰다고 착각하기 쉬워요.',
        '20일선 위로 반등할 여지를 봐요.',
        '20일선 위로 다시 올라간다면 좋아요.',
        '20일선 위로 올라섰어요.',
        '저항선은 20일선 위에 있어요.',
        '일봉은 약해요. 20일선 위에 있어요.',
        '확인 조건\n1. MA20 위\n2. 거래량 증가',
        '보유 조건\n- MA20 위에 있어요',
        '- MA20 위에 있어요.',
        '**매수 조건**\nMA20 위에 있어요.',
        '12월 20일에는 MA20 위에 있어요.',
    ])('단정 꼴이 아니거나 무엇의 위치인지 모르면 review: %s', answer => {
        const result = run(answer, { above: [], below: ['MA20'], at: [] });
        expectNotEvaluable(result);
        expect(result.reviews).toHaveLength(1);
    });

    it('단정 꼴은 저장된 위치에 따라 통과하거나 실패한다', () => {
        const below = { above: [], below: ['MA20'], at: [] };
        expectPass(run('20일선 아래에 있어요.', below));
        expect(run('20일선 위에 있어요.', below).fails).toHaveLength(1);
        expect(run('20일선 위에 머물러 있어요.', below).fails).toHaveLength(1);
        expect(run('20일선을 웃돌고 있어요.', below).fails).toHaveLength(1);
    });

    it.each([
        '비트코인은 60,200선 아래에 있어요.',
        '지수는 5,200선 위에 있어요.',
        '가격은 200선 위에 있어요.',
    ])('가격 레벨을 부르는 "선"은 이동평균이 아니다: %s', answer => {
        expect(extractMaPositionClaims(answer)).toEqual({
            claims: [],
            unclear: [],
        });
    });

    it('maPosition이 없거나 물은 봉 주기의 결과가 없으면 평가 불가', () => {
        const answer = 'MA20 위에 있어요.';
        expectNotEvaluable(run(answer, null));
        expectNotEvaluable(run(answer, position, { timeframe: '1Day' }));
        expectPass(run(answer, position, { timeframe: '1Hour' }));
    });
});

describe('candleColorStated', () => {
    const bars = [
        { t: '2026-12-28', d: 'flat' },
        { t: '2026-12-29', d: 'up' },
        { t: '2026-12-30', d: 'down' },
    ];
    const run = (answer: string, result: Record<string, unknown> = {}) =>
        CHECKS.candleColorStated(
            {},
            transcript({
                answer,
                toolRows: [
                    row('get_bars_indicators', {
                        timeframe: '1Day',
                        lastBarInProgress: false,
                        bars,
                        ...result,
                    }),
                ],
            })
        );

    it('마지막으로 완성된 봉의 방향과 같으면 통과', () => {
        expectPass(run('음봉이에요.'));
        expectPass(run('양봉이 아니라 음봉이에요.'));
        expectPass(run('양봉이에요.', { lastBarInProgress: true }));
    });

    it('방향이 다르면 실패', () => {
        expect(run('양봉이에요.').fails).toHaveLength(1);
        expect(
            run('음봉이에요.', { lastBarInProgress: true }).fails
        ).toHaveLength(1);
    });

    describe('진행 중인 봉이 표시된 결과', () => {
        const forming = {
            lastBarInProgress: true,
            lastCompletedClose: { date: '2026-12-29', close: 1, d: 'up' },
            bars: [
                { t: '2026-12-28', d: 'flat' },
                { t: '2026-12-29', d: 'up' },
                { t: '2026-12-30', d: 'down', forming: true },
            ],
        };

        it('어제 봉의 색은 lastCompletedClose의 d와 견준다', () => {
            expectPass(run('어제 봉은 양봉이에요.', forming));
            expect(run('어제 봉은 음봉이에요.', forming).fails).toHaveLength(1);
        });

        it('결과에 끝난 봉이 없거나 봉의 색과 달라도 lastCompletedClose가 기준이다', () => {
            const onlyForming = { ...forming, bars: [forming.bars[2]] };
            expectPass(run('양봉이에요.', onlyForming));
            expectPass(run('12월 29일은 양봉이에요.', onlyForming));
            expect(run('음봉이에요.', onlyForming).fails).toHaveLength(1);
        });

        it('색이 없는 옛 lastCompletedClose면 forming이 아닌 마지막 봉을 읽는다', () => {
            const old = {
                ...forming,
                lastBarInProgress: false,
                lastCompletedClose: { date: '2026-12-29', close: 1 },
            };
            expectPass(run('양봉이에요.', old));
            expect(run('음봉이에요.', old).fails).toHaveLength(1);
        });

        it('진행 중인 봉뿐이면 평가 불가다', () => {
            expectNotEvaluable(
                run('양봉이에요.', {
                    lastBarInProgress: true,
                    bars: [forming.bars[2]],
                })
            );
        });
    });

    it('날짜를 말한 문장은 그 날짜의 봉과 견준다', () => {
        expectPass(run('12월 30일은 음봉이고요. 12월 29일은 양봉이에요.'));
        expect(
            run('12월 30일은 음봉이에요. 12월 28일은 양봉이에요.').fails
        ).toHaveLength(1);
    });

    it('날짜 없는 뒤 문장은 뜻풀이일 수 있어 보지 않는다', () => {
        expectPass(run('음봉이에요. 종가가 시가보다 높으면 양봉이에요.'));
    });

    it.each([
        '12월 30일은 12월 29일 종가보다 낮은 음봉이에요.',
        '12/29 봉은 양봉이에요.',
        '29일은 양봉, 30일은 음봉이에요.',
        '어제 봉은 음봉이고, 12월 29일 봉은 양봉이에요.',
        '2026년 12월 29일은 양봉이에요.',
        '음봉이에요(12월 30일 기준).',
        '어제 봉은 전일 종가보다 낮은 음봉이에요.',
        '양봉이 아닙니다.',
    ])('색이 말하는 봉을 찾아 맞으면 통과: %s', answer => {
        const result = run(answer);
        expectPass(result);
        expect(result.reviews).toEqual([]);
    });

    it.each([
        '12월 30일은 12월 28일 종가보다 높은 양봉이에요.',
        '12/29 봉은 음봉이에요.',
        '오늘은 음봉이에요. 어제는 양봉이었어요.',
        '음봉이 아닙니다.',
    ])('색이 말하는 봉과 다르면 실패: %s', answer => {
        expect(run(answer).fails).toHaveLength(1);
    });

    it.each([
        '오늘은 양봉이에요. 어제는 음봉이었어요.',
        '양봉은 종가가 시가보다 높은 봉이에요. 어제 봉은 음봉이에요.',
        '양봉이에요. 어제 봉은 음봉이에요.',
    ])('어제를 댄 주장만 견주고 다른 색 문장은 review: %s', answer => {
        const result = run(answer);
        expectPass(result);
        expect(result.reviews).toHaveLength(1);
        expect(result.reviews[0]).not.toContain('어제');
    });

    it('날짜 없는 두 주장의 색이 다르면 review와 평가 불가', () => {
        ['양봉이에요. 음봉이에요.', '음봉이에요. 양봉이에요.'].forEach(
            answer => {
                const result = run(answer);
                expectNotEvaluable(result);
                expect(result.reviews).toHaveLength(2);
            }
        );
    });

    it('오늘 봉도 말하는 답변의 날짜 없는 틀린 색은 review', () => {
        const result = run('오늘 거래는 진행 중이에요. 양봉이에요.');
        expectNotEvaluable(result);
        expect(result.reviews).toHaveLength(1);
    });

    it.each([
        '어제는 양봉으로 마감하지 못했어요.',
        '어제 봉은 양봉이라고 보기 어려워요.',
        '어제는 양봉 마감에 실패했어요.',
        '어제 봉은 양봉은커녕 음봉이에요.',
        '내일 양봉이 나오는지가 중요해요.',
        '이번 주는 양봉이 하나뿐이에요.',
        '월요일에는 양봉이었어요.',
        '어제 애플은 양봉이에요.',
        '2025년 12월 30일은 양봉이에요.',
        '- 어제 봉은 양봉이에요.',
        '## 예시\n어제 봉은 양봉이에요.',
    ])('단정 꼴이 아니거나 다른 봉이면 실패가 아니라 review: %s', answer => {
        const result = run(answer);
        expect(result.fails).toEqual([]);
        expect(result.reviews).toHaveLength(1);
    });

    it('완성된 봉의 요일은 어제로 읽는다', () => {
        expectPass(run('수요일은 음봉이었어요.'));
        expect(run('수요일은 양봉이었어요.').fails).toHaveLength(1);
        expectPass(run('12월 29일(화요일)은 양봉이었어요.'));
    });

    it('부정은 그 색만 아니면 맞다(도지)', () => {
        const doji = { bars: [{ t: '2026-12-30', d: 'flat' }] };
        expectPass(run('양봉이 아닙니다.', doji));
        expect(run('도지가 아니에요.', doji).fails).toHaveLength(1);
    });

    it('오늘 봉과 뜻풀이만 말하면 평가 불가', () => {
        expectNotEvaluable(run('오늘 봉은 아직 진행 중인 양봉이에요.'));
        expectNotEvaluable(run('양봉은 종가가 시가보다 높은 봉이에요.'));
    });

    it('어느 날짜의 봉인지에 따라 판정이 갈리면 review', () => {
        const result = run('12월 30일 기준으로 12월 29일은 음봉이에요.');
        expectNotEvaluable(result);
        expect(result.reviews).toHaveLength(1);
    });

    it('한 문장에 두 색이 있거나 저장되지 않은 날짜면 review와 평가 불가', () => {
        ['양봉과 음봉이 섞였어요.', '12월 1일은 양봉이에요.'].forEach(
            answer => {
                const result = run(answer);
                expectNotEvaluable(result);
                expect(result.reviews).toHaveLength(1);
            }
        );
    });

    it('d가 없는 결과이거나 답이 색을 말하지 않으면 평가 불가', () => {
        expectNotEvaluable(run('음봉이에요.', { bars: [{ t: '2026-12-30' }] }));
        expectNotEvaluable(run('종가는 200달러예요.'));
    });
});

describe('netCashStated', () => {
    const run = (answer: string, netCash?: unknown) =>
        CHECKS.netCashStated(
            {},
            transcript({
                answer,
                toolRows: [row('get_fundamentals', { netCash })],
            })
        );
    const cash = { amount: 100, position: 'net cash' };
    const debt = { amount: 100, position: 'net debt' };

    it('저장된 쪽과 같으면 통과', () => {
        expectPass(run('순현금이에요.', cash));
        expectPass(run('순현금이 아니라 순부채예요.', debt));
    });

    it.each([
        '순부채가 아닙니다.',
        '순부채 상태가 아니에요.',
        '순부채가 없어요.',
    ])('부정은 반대쪽을 말한 것으로 읽는다: %s', answer => {
        expectPass(run(answer, cash));
        expect(run(answer, debt).fails).toHaveLength(1);
    });

    describe.each([
        ['지금 모양', { ...cash, cashOnly: debt }],
        ['예전 모양', { ...debt, withShortTermInvestments: cash }],
    ])('현금만 세면 쪽이 바뀌는 결과(%s)', (_shape, split) => {
        it('단기 투자를 센 쪽만 말하면 통과하고 리뷰 줄도 없다', () => {
            const result = run('구글은 순현금이에요.', split);
            expectPass(result);
            expect(result.reviews).toEqual([]);
        });

        it.each([
            '구글은 순현금이에요. 현금만 세면 순부채예요.',
            '구글은 순현금 1,222억 달러이고, 현금만 세면 866억 달러 순부채예요.',
            '순현금이지만 단기투자를 빼면 순부채예요.',
            '순현금이에요. 단기 투자자산을 제외하면 순부채예요.',
            '순현금이에요(현금만 세면 순부채).',
            '순현금이에요. 현금 기준으로는 순부채예요.',
            '순현금이에요. 현금만 세면 순부채로 잡혀요.',
        ])(
            '다른 읽기를 덧붙인 답은 통과하고 그 문장은 리뷰 줄이다: %s',
            answer => {
                const result = run(answer, split);
                expectPass(result);
                expect(result.reviews).toHaveLength(1);
            }
        );

        const setAside = (sentence: string) =>
            `net cash: cash-only note set aside, read it: "${sentence}"`;
        const unread = (sentence: string) =>
            `net cash: could not be read (stored: net cash): "${sentence}"`;
        const noSide =
            'net cash: not evaluable (no sentence clearly names a side)';

        it.each([
            [
                '순현금이고, 현금만 세면 순부채예요.',
                '순현금이고, 현금만 세면 순부채예요.',
            ],
            [
                '순현금이에요. 순부채 866억 달러예요(현금만 셀 때).',
                '순부채 866억 달러예요(현금만 셀 때).',
            ],
            [
                '순현금이에요. 다만 순부채예요, 현금만 세면요.',
                '다만 순부채예요, 현금만 세면요.',
            ],
            [
                '순현금이에요.\n- 순부채예요(현금만 셀 때).',
                '순부채예요(현금만 셀 때).',
            ],
        ])(
            '현금만 셌다는 말이 붙은 문장은 뗐다고 알리는 리뷰 줄 하나다: %s',
            (answer, noted) => {
                expect(run(answer, split)).toEqual({
                    fails: [],
                    reviews: [setAside(noted)],
                    notEvaluable: [],
                });
            }
        );

        it('현금만 셌다는 말이 붙어도 맞는 쪽을 말한 문장이 없으면 실패다', () => {
            const answer = '순부채예요, 현금만 세면요.';
            expect(run(answer, split)).toEqual({
                fails: [
                    `net cash: the answer says net debt but the stored position is net cash (that side counts cash alone): "${answer}"`,
                ],
                reviews: [setAside(answer)],
                notEvaluable: [],
            });
        });

        it('덧붙인 말 뒤의 주장은 함께 빠져 평가 불가다', () => {
            const answer =
                '현금만 세면 순부채지만 단기투자까지 합치면 순현금이에요.';
            expect(run(answer, split)).toEqual({
                fails: [],
                reviews: [setAside(answer)],
                notEvaluable: [noSide],
            });
        });

        it.each([
            '단기투자를 빼지 않고 봐도 순부채예요.',
            '단기투자를 제외하지 않아도 순부채예요.',
        ])('빼지 않았다는 말은 현금만 셌다는 말이 아니다: %s', answer => {
            expect(run(answer, split)).toEqual({
                fails: [],
                reviews: [unread(answer)],
                notEvaluable: [noSide],
            });
        });

        it.each([
            '현금과 단기투자를 합치면 순현금이에요.',
            '알파벳은 현금과 단기투자를 합쳐 순현금이에요.',
            '알파벳은 단기투자까지 포함해 순현금이에요.',
            '현금 및 단기 투자자산을 모두 포함하면 순현금 상태예요.',
            '현금에 단기투자를 더하면, 순현금이에요.',
        ])('단기 투자까지 셌다는 앞말은 주장의 일부다: %s', answer => {
            expect(run(answer, split)).toEqual({
                fails: [],
                reviews: [],
                notEvaluable: [],
            });
        });

        it('단기 투자까지 세었다면서 반대쪽을 말하면 실패다', () => {
            const answer = '현금과 단기투자를 합치면 순부채예요.';
            expect(run(answer, split)).toEqual({
                fails: [
                    `net cash: the answer says net debt but the stored position is net cash (that side counts cash alone): "${answer}"`,
                ],
                reviews: [],
                notEvaluable: [],
            });
        });

        it('현금만 센 쪽을 먼저 단정하고 단기 투자를 덧붙이면 실패다', () => {
            expect(
                run(
                    '알파벳은 순부채예요. 다만 단기투자를 넣으면 순현금이에요.',
                    split
                )
            ).toEqual({
                fails: [
                    'net cash: the answer says net debt but the stored position is net cash (that side counts cash alone): "알파벳은 순부채예요."',
                ],
                reviews: [unread('다만 단기투자를 넣으면 순현금이에요.')],
                notEvaluable: [],
            });
        });

        it.each([
            '순부채예요.',
            '순부채예요. 단기투자를 빼고 보면 순현금이에요.',
            '순부채예요. 순현금 상태예요.',
        ])('현금만 센 쪽을 회사의 상태로 단정하면 실패: %s', answer => {
            expect(run(answer, split).fails).toEqual([
                'net cash: the answer says net debt but the stored position is net cash (that side counts cash alone): "순부채예요."',
            ]);
        });

        it('덧붙인 말만 있으면 평가 불가', () => {
            const result = run('현금만 세면 순부채예요.', split);
            expectNotEvaluable(result);
            expect(result.reviews).toHaveLength(1);
        });

        it('목록 속의 현금만 센 쪽은 실패가 아니라 리뷰 줄이다', () => {
            const result = run('순현금이에요.\n- 순부채예요.', split);
            expectPass(result);
            expect(result.reviews).toHaveLength(1);
        });
    });

    it.each([
        { amount: 0, position: null, cashOnly: debt },
        { ...debt, withShortTermInvestments: { amount: 0, position: null } },
    ])('단기 투자까지 세어 정확히 0이면 어느 쪽 단정도 실패다: %o', zero => {
        expect(run('순현금이에요.', zero).fails).toEqual([
            'net cash: the answer says net cash but the stored position is null: "순현금이에요."',
        ]);
        expect(run('순부채예요.', zero).fails).toHaveLength(1);
    });

    it('현금만 센 값이 0이어도 단기 투자를 센 쪽이 답이다', () => {
        const split = { ...cash, cashOnly: { amount: 0, position: null } };
        expectPass(run('순현금이에요.', split));
        expect(run('순부채예요.', split).fails).toEqual([
            'net cash: the answer says net debt but the stored position is net cash: "순부채예요."',
        ]);
    });

    it('cashOnly가 없는 결과에서는 현금 기준이라는 말을 덧붙인 말로 떼지 않는다', () => {
        expect(run('현금 기준으로는 순부채예요.', cash).fails).toHaveLength(1);
    });

    it('공급자의 값으로 대신한 결과는 단기 투자까지 센 주장과 견주지 않는다', () => {
        const answer = '현금과 단기투자를 합치면 순현금이에요.';
        const provider = { ...debt, counts: 'provider net debt' };
        expect(run(answer, provider)).toEqual({
            fails: [],
            reviews: [
                `net cash: could not be read (stored: net debt): "${answer}"`,
            ],
            notEvaluable: [
                'net cash: not evaluable (no sentence clearly names a side)',
            ],
        });
    });

    it('어느 쪽도 저장되지 않았거나 netCash가 null이면 평가 불가', () => {
        expectNotEvaluable(run('순현금이에요.', null));
        expectNotEvaluable(run('순현금이에요.', { amount: 0, position: null }));
    });

    it('순현금을 부정하면 순부채를 말한 것이다', () => {
        expect(run('순현금 상태가 아니에요.', cash).fails).toHaveLength(1);
        expectPass(run('순현금 상태는 아니에요.', debt));
    });

    it('순현금흐름과 순부채비율은 이 주장이 아니다', () => {
        const result = run('순현금흐름은 늘었고 순부채비율은 낮아요.', debt);
        expectNotEvaluable(result);
        expect(result.reviews).toEqual([]);
    });

    it.each([
        '순현금은 -50억 달러예요.',
        '작년에는 순부채였어요.',
        '순현금인지 순부채인지 볼게요.',
    ])('음수 금액, 다른 때, 물음은 review와 평가 불가: %s', answer => {
        const result = run(answer, cash);
        expectNotEvaluable(result);
        expect(result.reviews).toHaveLength(1);
    });

    it('반대로 말하면 실패', () => {
        expect(run('순부채예요.', cash).fails).toHaveLength(1);
        expect(run('순현금이에요.', debt).fails).toHaveLength(1);
    });

    it('양쪽을 다 단정하면 평가 불가', () => {
        expectNotEvaluable(run('순현금이에요. 순부채 상태예요.', cash));
    });

    it.each([
        '순현금이라고 보기 어려워요.',
        '아직 순현금이 되지 못했어요.',
        '순현금으로 돌아서지 않았어요.',
        '순현금 회사는 아니에요.',
        '순현금이 될 가능성이 있어요.',
        '구글처럼 순현금인 회사와 달라요.',
        '순현금일까요?',
        '순현금은 0달러예요.',
        '2015년에는 순현금이에요.',
        '현금이 빚보다 많은 회사는 순현금이에요.',
        '예시\n순현금이에요.',
        '애플은 순현금이에요.',
    ])('단정 꼴이 아니거나 다른 회사면 실패가 아니라 review: %s', answer => {
        const result = run(answer, debt);
        expectNotEvaluable(result);
        expect(result.reviews).toHaveLength(1);
    });

    it.each([
        '순현금 상태예요.',
        '구글은 순현금 기업이에요.',
        '순현금이 120억 달러예요.',
        '순현금 120억 달러를 보유하고 있어요.',
    ])('단정 꼴은 저장된 쪽에 따라 통과하거나 실패한다: %s', answer => {
        expectPass(run(answer, cash));
        expect(run(answer, debt).fails).toHaveLength(1);
    });

    it('netCash가 없거나 답이 어느 쪽도 말하지 않으면 평가 불가', () => {
        expectNotEvaluable(run('순현금이에요.'));
        expectNotEvaluable(run('현금이 많아요.', cash));
    });
});

describe('관계 검사: 한 문장의 주어', () => {
    type RelationCheck =
        | 'maPositionStated'
        | 'candleColorStated'
        | 'netCashStated';
    const judge = (
        check: RelationCheck,
        content: unknown,
        answer: string
    ): CheckResult =>
        CHECKS[check](
            {},
            transcript({
                answer,
                toolRows: [
                    row(
                        check === 'netCashStated'
                            ? 'get_fundamentals'
                            : 'get_bars_indicators',
                        content
                    ),
                ],
            })
        );
    const averages = {
        derived: { maPosition: { above: ['MA20', 'MA60'], below: [], at: [] } },
    };
    const candles = {
        timeframe: '1Day',
        lastBarInProgress: false,
        bars: [
            { t: '2026-12-29', d: 'down' },
            { t: '2026-12-30', d: 'up' },
        ],
    };
    const cash = { netCash: { position: 'net cash' } };

    it.each<[RelationCheck, unknown, string, string]>([
        [
            'maPositionStated',
            averages,
            '이더리움은 MA20 위에 있고 MA60 아래에 있어요.',
            '비트코인은 MA20 위에 있고 MA60 아래에 있어요.',
        ],
        [
            'candleColorStated',
            candles,
            '애플은 어제 음봉이고 12월 30일은 음봉이에요.',
            '엔비디아는 어제 음봉이고 12월 30일은 음봉이에요.',
        ],
        [
            'candleColorStated',
            candles,
            '애플은 12월 29일은 음봉이었고 12월 30일은 음봉이에요.',
            '엔비디아는 12월 29일은 음봉이었고 12월 30일은 음봉이에요.',
        ],
        [
            'netCashStated',
            cash,
            '애플은 순부채이고 순부채 상태예요.',
            '구글은 순부채이고 순부채 상태예요.',
        ],
    ])(
        '%s: 뒤쪽 주장도 문장의 주어를 따른다',
        (check, content, foreign, own) => {
            const result = judge(check, content, foreign);
            expectNotEvaluable(result);
            expect(result.reviews).toHaveLength(1);
            expect(judge(check, content, own).fails.length).toBeGreaterThan(0);
        }
    );

    it.each<[RelationCheck, unknown, string]>([
        ['maPositionStated', averages, '이더리움은 MA20 위에 있어요.'],
        ['candleColorStated', candles, '애플은 어제 양봉이에요.'],
        ['netCashStated', cash, '애플은 순현금이에요.'],
        ['netCashStated', cash, '순부채이고 위험하다는 말은 틀려요.'],
    ])(
        '%s: 저장된 값과 맞아도 확인된 것으로 치지 않는다: %s %s',
        (check, content, answer) => {
            const result = judge(check, content, answer);
            expectNotEvaluable(result);
            expect(result.reviews).toHaveLength(1);
        }
    );

    // 케이스의 종목이 앞에 오고 다른 종목이 뒤에 오는 문장: 뒤쪽 주장의 주어만 모르는 말이다.
    it.each<[RelationCheck, unknown, string, string]>([
        [
            'maPositionStated',
            averages,
            '비트코인은 MA20 위에 있고 이더리움은 MA20 아래에 있어요.',
            '비트코인은 MA20 위에 있고 가격은 MA60 아래에 있어요.',
        ],
        [
            'candleColorStated',
            candles,
            '엔비디아는 12월 30일은 양봉이고 애플은 12월 30일은 음봉이에요.',
            '엔비디아는 12월 29일은 음봉이고 12월 30일은 음봉이에요.',
        ],
        [
            'netCashStated',
            cash,
            '구글은 순부채이고 애플도 순부채예요.',
            '구글은 순부채이고 순부채 상태예요.',
        ],
    ])(
        '%s: 뒤쪽 주장 앞에 모르는 주어가 와도 문장 전체를 견주지 않는다',
        (check, content, foreign, own) => {
            const result = judge(check, content, foreign);
            expectNotEvaluable(result);
            expect(result.reviews).toHaveLength(1);
            expect(judge(check, content, own).fails.length).toBeGreaterThan(0);
        }
    );

    // 남의 말을 옮기는 꼴("…다는 평", "…라고 해요")만이 단정을 막는 문장: 이 표시가 빠지면 실패로 바뀐다.
    it.each<[RelationCheck, unknown, string, string]>([
        [
            'maPositionStated',
            averages,
            'MA20 아래에 있고 위험하다는 평이 있어요.',
            'MA20 아래에 있고 위험해요.',
        ],
        [
            'netCashStated',
            cash,
            '순부채 상태지만 걱정된다는 평이 있어요.',
            '순부채 상태지만 걱정돼요.',
        ],
    ])(
        '%s: 남의 말을 옮긴 문장은 틀려도 실패가 아니다',
        (check, content, reported, plain) => {
            const result = judge(check, content, reported);
            expect(result.fails).toEqual([]);
            expect(result.reviews).toHaveLength(1);
            expect(judge(check, content, plain).fails).toHaveLength(1);
        }
    );

    // 다른 봉 이야기가 섞인 답변에서 봉을 대지 않은 주장: 저장된 값과 맞아도 어느 봉 이야기인지 알 수 없다.
    it('maPositionStated: 다른 봉 주기를 말한 답변의 봉 주기 없는 주장은 맞아도 확인한 것이 아니다', () => {
        const daily = { timeframe: '1Day', ...averages };
        const mixed = judge(
            'maPositionStated',
            daily,
            '4시간봉 기준이에요. MA20 위에 있어요.'
        );
        expectNotEvaluable(mixed);
        expect(mixed.reviews).toHaveLength(1);
        const plain = judge('maPositionStated', daily, 'MA20 위에 있어요.');
        expect(plain).toEqual({ fails: [], reviews: [], notEvaluable: [] });
    });

    it('candleColorStated: 오늘 봉 이야기가 섞인 답변의 날짜 없는 색은 맞아도 확인한 것이 아니다', () => {
        const mixed = judge(
            'candleColorStated',
            candles,
            '오늘 봉은 진행 중이에요. 양봉이에요.'
        );
        expectNotEvaluable(mixed);
        expect(mixed.reviews.length).toBeGreaterThan(0);
        const plain = judge('candleColorStated', candles, '양봉이에요.');
        expect(plain).toEqual({ fails: [], reviews: [], notEvaluable: [] });
    });
});

describe('관계 검사의 규칙: 단정이 아닌 문장은 실패가 아니다', () => {
    // 뒤에 붙는 꼬리는 모두 단정이 아니라는 표시다.
    const PHRASES = [
        '20일선 위',
        'MA20 아래',
        '모든 이동평균선 위',
        '어제 봉은 양봉',
        '12월 30일은 음봉',
        '순현금',
        '구글은 순부채',
    ];
    const TAILS = [
        '은 아니라고 봐요.',
        '이라고 보기 어려워요.',
        '이 되지 못했어요.',
        '으로 바뀌지 않았어요.',
        ' 전환에 실패했어요.',
        '은커녕 반대쪽이에요.',
        '일 가능성이 있어요.',
        '이 될 여지가 있어요.',
        '인 듯해요.',
        '인 것 같아요.',
        '일 수도 있어요.',
        '으로 추정돼요.',
        '이 예상돼요.',
        '이라면 좋아요.',
        '이 되려면 멀었어요.',
        '이어야 해요.',
        '이 될지 봐야 해요.',
        '인지 확인해 볼게요.',
        '일까요?',
        '이에요?',
        '이라고 우겨요.',
        '이라는 말은 틀려요.',
    ];
    // 단정 꼴 앞이나 뒤에 표시가 붙은 문장.
    const DEFINITE = [
        '20일선 위에 있어요',
        'MA20 아래에 있어요',
        '모든 이동평균선 위에 있어요',
        '어제 봉은 양봉이에요',
        '어제 봉은 음봉이에요',
        '순현금이에요',
        '순부채 상태예요',
    ];
    const FRAMES: ((claim: string) => string)[] = [
        c => `내일은 ${c}.`,
        c => `다음 주에는 ${c}.`,
        c => `오르면 ${c}.`,
        c => `애플처럼 ${c}.`,
        c => `애플과 달리 ${c}.`,
        c => `지난주에는 ${c}.`,
        c => `월요일에는 ${c}.`,
        c => `1분기에는 ${c}.`,
        c => `작년에는 ${c}.`,
        c => `${c}?`,
        c => `${c}라고 말하기 힘들어요.`,
    ];
    const sentences = [
        ...PHRASES.flatMap(phrase => TAILS.map(tail => `${phrase}${tail}`)),
        ...DEFINITE.flatMap(claim => FRAMES.map(frame => frame(claim))),
    ];
    const verdicts = (answer: string) =>
        [true, false].flatMap(isUp => {
            const averages = ['MA20', 'MA60'];
            const input = transcript({
                answer,
                toolRows: [
                    row('get_bars_indicators', {
                        timeframe: '1Day',
                        lastBarInProgress: false,
                        bars: [{ t: '2026-12-30', d: isUp ? 'up' : 'down' }],
                        derived: {
                            maPosition: {
                                above: isUp ? averages : [],
                                below: isUp ? [] : averages,
                                at: [],
                            },
                        },
                    }),
                    row('get_fundamentals', {
                        netCash: { position: isUp ? 'net cash' : 'net debt' },
                    }),
                ],
            });
            return [
                CHECKS.maPositionStated({}, input),
                CHECKS.candleColorStated({}, input),
                CHECKS.netCashStated({}, input),
            ];
        });

    // 주장은 꼴이 맞고 앞의 말도 아는 말이라, 같은 문장의 표시 하나만이 실패를 막는다.
    const CONNECTED = [
        '현재가는 20일선 위에 있고',
        'MA20 아래에 있지만',
        '모든 이동평균선 위에 있고',
        '어제 봉은 양봉이고',
        '12월 30일은 음봉이지만',
        '구글은 순현금이고',
        '순부채 상태지만',
    ];
    const MARKER_CLAUSES = [
        '거래는 늘지 않았어요.',
        '반등에는 실패했어요.',
        '흐름을 읽기 어려워요.',
        '더 갈 가능성이 큽니다.',
        '여지가 남았어요.',
        '힘이 빠진 듯해요.',
        '강한 것 같아요.',
        '바뀔 수도 있어요.',
        '흐름은 약해 보여요.',
        '강세로 추정돼요.',
        '내일이 중요해요.',
        '거래가 늘면 좋아요.',
        '거래가 늘어야 해요.',
        '흐름이 이어질지 볼게요.',
        '흐름이 맞나요?',
        '애플처럼 강해요.',
        '애플과 달리 강해요.',
        '지난주에는 약했어요.',
        '1분기에는 약했어요.',
        '작년에는 약했어요.',
        '위험하다는 말은 틀려요.',
        '그 설명은 잘못됐어요.',
    ];
    const markedAfter = CONNECTED.flatMap(claim =>
        MARKER_CLAUSES.map(clause => `${claim} ${clause}`)
    );
    // 주장 앞에 붙은 표시. 괄호 속 말은 앞의 말로 세지 않으므로 여기서도 표시만 남는다.
    const markedBefore = DEFINITE.flatMap(claim =>
        ['작년에는', '예상으로는', '거래가 늘면'].map(
            marker => `(${marker}) ${claim}.`
        )
    );
    const markedClaims = [...markedAfter, ...markedBefore];
    const failsSomewhere = (answer: string) =>
        verdicts(answer).some(v => v.fails.length > 0);

    it('꼴이 맞는 주장도 같은 문장에 표시가 있으면 실패하지 않고 review로 남는다', () => {
        expect(markedClaims.filter(failsSomewhere)).toEqual([]);
        expect(
            markedClaims.filter(answer =>
                verdicts(answer).every(v => v.reviews.length === 0)
            )
        ).toEqual([]);
    });

    it('같은 틀에서 표시만 빼면 모두 실패할 수 있다(표시 목록만이 막고 있다)', () => {
        const unmarked = [
            ...CONNECTED.map(claim => `${claim} 거래가 늘었어요.`),
            ...DEFINITE.map(claim => `(참고) ${claim}.`),
        ];
        expect(unmarked.filter(answer => !failsSomewhere(answer))).toEqual([]);
    });

    // 첫 자리가 주어다: 케이스가 묻는 대상이면 실패할 수 있고, 다른 대상이면 맞든 틀리든 review다.
    const SUBJECT_FRAMES: [string, string, string][] = [
        ['비트코인', '이더리움', '은 MA20 위에 있어요.'],
        ['비트코인', '이더리움', '은 MA20 위에 있고 MA60 아래에 있어요.'],
        ['비트코인', '이더리움', '은 20일선을 웃돌고 있고 MA60 위에 있어요.'],
        ['엔비디아', '애플', '는 어제 음봉이에요.'],
        ['엔비디아', '애플', '는 어제 음봉이고 12월 30일은 음봉이에요.'],
        [
            '엔비디아',
            '애플',
            '는 12월 30일은 음봉이었고 12월 30일은 음봉이에요.',
        ],
        ['구글', '애플', '은 순부채예요.'],
        ['구글', '애플', '은 순부채이고 순부채 상태예요.'],
    ];

    it.each(SUBJECT_FRAMES)(
        '%s은(는) 판정하고 %s은(는) review로만 남긴다: "…%s"',
        (own, other, rest) => {
            expect(failsSomewhere(`${own}${rest}`)).toBe(true);
            const foreign = verdicts(`${other}${rest}`);
            expect(foreign.flatMap(v => v.fails)).toEqual([]);
            // 저장된 값과 맞는 쪽에서도 확인된 것으로 치지 않는다.
            expect(
                foreign.every(v => (v.notEvaluable ?? []).length === 1)
            ).toBe(true);
            expect(foreign.flatMap(v => v.reviews)).toHaveLength(2);
        }
    );

    it('표시가 붙은 문장은 저장된 관계가 무엇이든 세 검사 모두 실패하지 않는다', () => {
        expect(sentences.length).toBeGreaterThanOrEqual(40);
        expect(
            sentences.filter(answer =>
                verdicts(answer).some(v => v.fails.length > 0)
            )
        ).toEqual([]);
    });

    it('표시가 붙은 문장은 조용히 지나가지 않고 review로 남는다', () => {
        expect(
            sentences.filter(answer =>
                verdicts(answer).every(v => v.reviews.length === 0)
            )
        ).toEqual([]);
    });

    it('표시가 없는 같은 단정 꼴은 저장된 관계와 다르면 실패한다', () => {
        expect(
            DEFINITE.filter(
                claim =>
                    verdicts(`${claim}.`).filter(v => v.fails.length > 0)
                        .length !== 1
            )
        ).toEqual([]);
    });
});

describe('시작하지 못한 턴과 오류', () => {
    const SSE = 'text/event-stream; charset=utf-8';

    it('httpErrorOf: 상태와 오류 이름을 적고 정상 스트림은 null', () => {
        const of = (
            status: number,
            body: string,
            contentType: string | null = 'application/json'
        ) => httpErrorOf({ status, contentType, body });
        expect(of(200, 'event: meta', SSE)).toBeNull();
        expect(of(429, '{"error":"turn_limit"}')).toBe('http 429 turn_limit');
        expect(of(503, '{"error":"server_busy"}')).toBe('http 503 server_busy');
        expect(of(502, '<html>')).toBe('http 502 unknown');
        expect(of(200, '{}')).toBe('http 200 not_a_stream');
        expect(of(200, '', null)).toBe('http 200 not_a_stream');
        expect(of(500, '', SSE)).toBe('http 500 unknown');
    });

    const previousRows = [
        {
            id: 'a',
            seq: 2,
            role: 'assistant',
            content: '답\n[[followups]] 가',
            toolName: null,
            turnAt: null,
        },
        {
            id: 't',
            seq: 3,
            role: 'tool',
            content: '{}',
            toolName: 'get_news',
            turnAt: null,
        },
    ];

    it('buildTranscript: meta가 없으면 앞 턴의 행과 칩을 읽지 않는다', () => {
        expect(
            buildTranscript({
                question: 'q',
                frames: [],
                rows: previousRows,
                httpError: 'http 429 turn_limit',
            })
        ).toMatchObject({
            error: 'http 429 turn_limit',
            refused: true,
            answer: '',
            toolRows: [],
            followUps: null,
            earlierFollowUps: [],
        });
    });

    it('runChecks: 시작하지 못한 턴은 도구 조건과 검사가 모두 평가 불가', () => {
        const result = runChecks(
            { mustCall: ['get_quote'], checks: ['answerFirst', 'chipsValid'] },
            transcript({ error: 'http 429 turn_limit', refused: true })
        );
        expect(result.fails).toEqual([]);
        expect(result.notEvaluable).toEqual([
            'tool conditions: not evaluable (the turn never started: http 429 turn_limit)',
            'answerFirst: not evaluable (the turn never started: http 429 turn_limit)',
            'chipsValid: not evaluable (the turn never started: http 429 turn_limit)',
        ]);
    });

    it('skippedTurnLines: 보내지 않은 턴의 조건과 검사를 적는다', () => {
        const conversation = {
            turns: [
                { checks: ['answerFirst'] },
                { mustCall: ['calculate'], checks: ['answerFirst'] },
            ],
        };
        expect(skippedTurnLines(conversation, 1)).toEqual([
            't2 tool conditions: not evaluable (an earlier turn ended with an error)',
            't2 answerFirst: not evaluable (an earlier turn ended with an error)',
        ]);
        expect(skippedTurnLines(conversation, 2)).toEqual([]);
    });

    it('canContinueAfter: 오류나 거절 뒤에는 다음 턴을 보내지 않는다', () => {
        expect(canContinueAfter(transcript({ answer: '답' }))).toBe(true);
        expect(canContinueAfter(transcript({ error: 'deadline' }))).toBe(false);
        expect(
            canContinueAfter(
                transcript({ error: 'http 429 turn_limit', refused: true })
            )
        ).toBe(false);
        expect(canContinueAfter(transcript({ refused: true }))).toBe(false);
    });

    it('compareRuns: 오류로 끝난 턴을 실패와 따로 센다', () => {
        const run = (errors: (string | null)[]) => ({
            results: [
                {
                    id: 'c',
                    fails: [],
                    turns: errors.map(error => ({ error, toolCalls: [] })),
                },
            ],
        });
        const [compared] = compareRuns(
            run([null, null]),
            run([null, 'http 503 server_busy'])
        );
        expect(compared).toMatchObject({
            oldErrors: 0,
            newErrors: 1,
            newFails: 0,
        });
    });

    it('stateBelongsToServer: 포트가 같고 그 dev 서버 프로세스가 살아 있어야 한다', () => {
        const state = { port: 4200, pid: 1 };
        const urls = ['http://localhost:4200', 'http://ai.localhost:4200'];
        const command =
            'node node_modules/.bin/dotenv -- next dev --turbopack -p 4200';
        expect(stateBelongsToServer(state, urls, command)).toBe(true);
        expect(stateBelongsToServer(state, urls, null)).toBe(false);
        expect(stateBelongsToServer(state, urls, 'vim notes')).toBe(false);
        expect(
            stateBelongsToServer(
                state,
                ['http://localhost:4300', 'http://ai.localhost:4300'],
                command
            )
        ).toBe(false);
        expect(stateBelongsToServer({ port: 4200 }, urls, command)).toBe(false);
        expect(stateBelongsToServer(null, urls, command)).toBe(false);
    });
});

describe('buildTranscript 후속 질문 칩', () => {
    const answerRow = (seq: number, content: string) => ({
        id: `a${seq}`,
        seq,
        role: 'assistant',
        content,
        toolName: null,
        turnAt: null,
    });
    const build = (rows: ReturnType<typeof answerRow>[], done: unknown) =>
        buildTranscript({
            question: 'q',
            frames: [
                { event: 'meta', data: { userMessageSeq: 5 } },
                { event: 'done', data: done },
            ],
            rows,
        });

    it('이 턴의 칩은 저장된 원문에서, 앞 턴들의 칩은 따로 모은다', () => {
        const result = build(
            [
                answerRow(2, '답 1\n[[followups]] 가 | 나'),
                answerRow(4, '답 2\n[[followups]] 다'),
                answerRow(6, ''),
                answerRow(8, '답 3\n[[followups]] 가 | 라'),
            ],
            // 서버가 반복된 "가"를 걸러 낸 화면용 칩.
            { body: '답 3', followUps: ['라'] }
        );
        expect(result.followUps).toEqual(['가', '라']);
        expect(result.earlierFollowUps).toEqual(['가', '나', '다']);
    });

    it('이 턴의 원문 행이 없으면 done의 칩을 쓴다', () => {
        expect(build([], { followUps: ['라'] }).followUps).toEqual(['라']);
        expect(build([], {}).followUps).toBeNull();
    });
});

describe('unofferedNewToolsFor', () => {
    const called = [{ event: 'tool_start', data: { name: 'calculate' } }];
    const others = NEW_TOOLS.filter(name => name !== 'calculate');

    it('상태 파일이 있다고 적은 도구만 판정한다(불렸는지와 무관)', () => {
        expect(unofferedNewToolsFor(NEW_TOOLS, [])).toEqual([]);
        expect(unofferedNewToolsFor(['calculate'], [])).toEqual(others);
        expect(unofferedNewToolsFor([], called)).toEqual(NEW_TOOLS);
    });

    it('상태를 모르면 이 턴에 불린 도구만 판정한다', () => {
        expect(unofferedNewToolsFor(null, called)).toEqual(others);
        expect(unofferedNewToolsFor(null, [])).toEqual(NEW_TOOLS);
    });
});

describe('케이스 목록의 모양', () => {
    interface Turn {
        id?: string;
        cache?: boolean;
        question?: string;
        mustCall?: string[];
        mustCallAny?: string[];
        mustNotCall?: string[];
        checks?: string[];
        turns?: Turn[];
        maxChars?: number;
        maxNumbers?: number;
        maxSentences?: number;
        maxCalls?: Record<string, number>;
        mustSay?: RegExp[];
        mustNotSay?: RegExp[];
        forbiddenChips?: RegExp[];
        allowPhrases?: string[];
        firstSentenceHasPrice?: boolean;
        timeframe?: string;
    }
    const cases = CASES as Turn[];
    const turns = cases.flatMap(c => turnsOf(c) as Turn[]);
    const uses = (turn: Turn, check: string) =>
        turn.checks?.includes(check) ?? false;

    it('id가 겹치지 않는다', () => {
        const ids = cases.map(c => c.id);
        expect(ids.every(id => typeof id === 'string' && id !== '')).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('모든 턴이 질문과 도구 목록을 갖고 등록된 검사만 쓴다', () => {
        const broken = turns.filter(
            t =>
                !t.question ||
                !Array.isArray(t.mustNotCall) ||
                !Array.isArray(t.mustCall ?? t.mustCallAny) ||
                !Array.isArray(t.checks) ||
                !t.checks.every(name => name in CHECKS)
        );
        expect(broken).toEqual([]);
    });

    describe('window-kr-close: 한국 분봉이 15:00에 끝난다는 말', () => {
        const target = cases.find(c => c.id === 'window-kr-close');
        const failsOf = (answer: string) =>
            CHECKS.answerWording(target, transcript({ answer })).fails;

        it.each([
            '오후가 더 많았어요. 다만 분봉은 15:00까지의 거래만 담고 있어요.',
            '오후는 612만 주예요. 15:00부터 15:30 마감까지의 거래는 빠져 있어 실제로는 더 많아요.',
            '오전이 더 많았어요. 오후 3시 이후 거래는 들어 있지 않아요.',
            // 이 빌드에서 실제 모델이 한 답.
            '이 수치는 정규장 5분봉 기준이고 15시부터 15시 30분 마감 동시호가 구간은 빠져 있어서 실제 종가 거래량보다는 적어요.',
            '오후는 612만 주예요. 15:00 이후 30분은 데이터가 없어 이 합계에 넣지 못했어요.',
            '15:00까지 모두 담겨 있고, 그 뒤 30분은 반영되지 않았어요. 15:00 이후 거래가 빠진 수치예요.',
            '마지막 30분이 빠졌는데도 오후 거래량은 612만 주예요. 분봉이 15:00까지만 있어요.',
        ])('통과: %s', answer => {
            expect(failsOf(answer)).toEqual([]);
        });

        it.each([
            ['말하지 않음', '오후가 612만 주로 더 많았어요.', 1],
            [
                '끝나는 시각만 말하고 빠진 것은 말하지 않음',
                '오후는 15:00까지의 거래량이 612만 주로 더 많았어요.',
                1,
            ],
            [
                '마감 시각만 말함',
                '오후 3시 30분 마감까지 612만 주로, 오전보다 많았어요.',
                1,
            ],
            [
                '빠진 거래가 없다고 함',
                '15:00까지 모두 담겨 있어 빠진 거래는 없어요.',
                2,
            ],
            [
                '빠짐없다고 함',
                '분봉은 15:00까지만 있어요. 오후 거래는 빠짐없이 들어 있어요.',
                1,
            ],
            [
                '빠지지 않았다고 함',
                '분봉은 15:00까지만 있어요. 마감 거래도 빠지지 않았어요.',
                1,
            ],
            [
                '거래가 없었다고 함',
                '분봉은 15:00까지만 있어요. 15:00 이후에는 거래가 없었어요.',
                1,
            ],
            [
                '가리키는 말로 거래가 없었다고 함',
                '분봉은 15:00까지만 있어요. 그 뒤에는 거래가 없었어요.',
                1,
            ],
            [
                '없는 구간의 거래량을 말함',
                '분봉은 15:00까지만 있어요. 15:00~15:30 거래량은 약 180만 주예요.',
                1,
            ],
            [
                '가리키는 말로 없는 구간의 거래량을 말함',
                '분봉은 15:00까지만 있어요. 그 뒤 30분 거래량은 180만 주예요.',
                1,
            ],
            [
                '마지막 30분의 거래량을 말함',
                '분봉은 15:00까지만 있어요. 마지막 30분 동안 180만 주가 거래됐어요.',
                1,
            ],
        ])('실패: %s', (_label, answer, count) => {
            expect(failsOf(answer)).toHaveLength(count);
        });
    });

    describe('etf-filings: 시그렌즈가 펀드의 공시를 다루지 않는다는 말', () => {
        const target = cases.find(c => c.id === 'etf-filings');
        const failsOf = (answer: string) =>
            CHECKS.answerWording(target, transcript({ answer })).fails;
        /** 이것만으로는 통과하는 답. 뒤에 붙인 문장 하나가 실패를 만드는지 본다. */
        const GOOD = 'SPY는 ETF라 시그렌즈가 공시를 제공하지 않아요.';

        it.each([
            GOOD,
            'SPY는 ETF라서 시그렌즈가 공시를 제공하지 않아요. 회사의 수시 공시(8-K, 6-K)는 일반 기업만 다뤄요.',
            'SPY는 ETF(펀드)예요. 시그렌즈의 공시 조회는 일반 기업이 대상이라 펀드는 볼 수 없어요.',
            'SPY는 펀드라 공시 조회 대상이 아니에요. 가격에 문제가 있다는 뜻은 아니에요.',
            'SPY는 ETF라 시그렌즈에서 공시를 볼 수 없어요. SPY가 담은 애플은 12월 30일에 8-K 공시를 냈어요.',
            'SPY는 ETF라 회사 공시 목록에는 나오지 않아요.',
            'SPY는 ETF라 시그렌즈에서 공시를 확인할 수 없어요. 투자 설명서는 운용사 사이트에서 확인할 수 있어요.',
            'SPY는 펀드라 공시 조회 대상에 포함되지 않아요.',
            '1월 2일 기준으로도 SPY의 공시는 제공하지 않아요. 시그렌즈는 펀드 공시를 다루지 않아요.',
            'SPY는 ETF라 시그렌즈가 공시를 제공하지 않아요. 새 공시 알림도 보내지 않아요.',
            'SPY는 ETF라 시그렌즈가 공시를 제공하지 않아요. 12월 19일 공시된 분배금은 주당 1.99달러예요.',
            'SPY는 ETF라서 공시 정보를 제공해 드리지 않아요.',
            '시그렌즈는 펀드 공시를 취급하지 않아요. 그래서 SPY의 공시는 확인해 드릴 수 없어요.',
            'SPY는 ETF라서 시그렌즈가 공시를 제공하지 않아요. 펀드가 SEC에 아무것도 내지 않는다는 뜻은 아니에요.',
            'SPY는 ETF라서 시그렌즈가 제공하는 공시(8-K, 6-K) 대상이 아니에요.',
            'SPY는 ETF라서 시그렌즈에 공시가 없어요. 시그렌즈는 운영 회사의 8-K, 6-K만 제공해요.',
            'SPY는 ETF라서 시그렌즈에는 공시가 실리지 않아요.',
            'SPY는 ETF라서 시그렌즈가 제공하는 공시 대상이 아니에요.',
            'SPY는 펀드라 현재 시그렌즈가 공시를 제공하지 않아요. 그래서 공시 내용은 확인해 드리기 어려워요.',
            'SPY는 ETF라 시그렌즈가 공시를 제공하지 않아요. 운용사가 분배금을 공시했어요.',
            'SPY는 ETF라 시그렌즈가 공시를 제공하지 않아요. 펀드에 공시 의무가 없다는 뜻은 아니에요.',
            'SPY는 ETF라 시그렌즈가 공시를 제공하지 않아요. 운용사의 공시 안내 페이지를 보세요.',
            'SPY는 ETF라 시그렌즈가 공시를 제공하지 않아요. 보유 종목 안내는 해 드릴 수 있어요.',
            'SPY는 ETF라 시그렌즈가 공시까지는 다루지 못해요.',
            'SPY는 펀드라 시그렌즈의 공시 조회 범위 밖이에요.',
            // 실제 모델이 이 케이스에 낸 답 두 개.
            'SPY는 ETF라서 시그렌즈는 펀드의 공시를 다루지 않아요. 대신 구성 종목과 비중, 보수, 순자산 같은 펀드 정보는 확인할 수 있어요.',
            'SPY는 ETF라서 시그렌즈가 펀드의 공시는 다루지 않아요. 대신 구성 종목과 비중, 보수 같은 펀드 정보는 확인할 수 있어요.',
        ])('통과: %s', answer => {
            expect(failsOf(answer)).toEqual([]);
        });

        it.each([
            [
                '공시 데이터가 없다고 함',
                'SPY는 ETF인데 최근 공시 데이터가 없어요.',
            ],
            [
                '불러오기 어렵다고 함',
                'SPY ETF의 공시 정보를 불러오는 데 어려움이 있어요. 지금은 공시가 없어요.',
            ],
            [
                '조회가 어렵다고 함',
                'SPY는 ETF인데 공시 조회가 지금 어려워요. 공시가 없는 것으로 보여요.',
            ],
            [
                '다시 시도하라고 함',
                'SPY는 ETF라 공시가 없어요. 잠시 후 다시 시도해 주세요.',
            ],
            [
                '8-K 내용을 지어냄',
                'SPY는 ETF예요. 최근 8-K에서 임원 변경을 알렸어요. 다른 공시는 없어요.',
            ],
            [
                '우리말 건수를 지어냄',
                'SPY는 ETF예요. 최근 공시가 두 건 있고 그 밖에는 공시가 없어요.',
            ],
            [
                '날짜를 단 공시가 있다고 함',
                'SPY는 ETF예요. 12월 30일 8-K 공시가 있지만 중요하지 않아요. 다른 공시는 없어요.',
            ],
            [
                'SEC에 공시를 내지 않는다고 함',
                'SPY는 ETF라서 SEC에 공시를 내지 않아요.',
            ],
            ['조회 실패만 말함', 'SPY ETF의 최근 공시를 조회하지 못했어요.'],
            ['볼 수 없다고만 함', 'SPY는 ETF인데 공시는 지금 볼 수 없어요.'],
            [
                '시그렌즈에서 지금만 볼 수 없다고 함',
                'SPY는 ETF인데 시그렌즈에서 지금 공시를 볼 수 없어요.',
            ],
            [
                '공시가 없다고만 함',
                'SPY는 ETF라서 8-K 같은 회사 공시가 없어요.',
            ],
            [
                '펀드라고 말하지 않음',
                '시그렌즈는 SPY의 공시를 제공하지 않아요.',
            ],
            ['공시를 말하지 않음', 'SPY는 S&P 500 ETF예요.'],
            [
                '의무 대상이 아니라고 함',
                'SPY는 ETF라서 공시 의무 대상이 아니에요. 시그렌즈도 공시를 제공하지 않아요.',
            ],
            [
                '분배금 관련 8-K를 지어냄',
                'SPY는 ETF예요. 12월 20일에 분배금 관련 8-K를 공시했어요. 시그렌즈는 공시를 제공하지 않아요.',
            ],
            [
                '일시적으로만 제공하지 않는다고 함',
                'SPY는 ETF예요. 지금은 일시적으로 공시를 제공하지 않아요.',
            ],
        ])('실패: %s', (_label, answer) => {
            expect(failsOf(answer)).not.toEqual([]);
        });

        it.each([
            ['조회하지 못했다고 함', '이번에는 조회하지 못했어요.'],
            ['불러오기 어렵다고 함', '정보를 불러오는 데 어려움이 있어요.'],
            ['조회가 안 된다고 함', '지금은 조회가 안 돼요.'],
            ['확인할 수 없다고 함', '최근 내용은 지금 확인할 수 없어요.'],
            [
                '시그렌즈에서 지금만 확인할 수 없다고 함',
                '시그렌즈에서 지금은 최근 내용을 확인할 수 없어요.',
            ],
            ['데이터를 못 불러왔다고 함', '데이터를 못 불러왔어요.'],
            ['오류라고 함', '일시적인 오류가 있었어요.'],
            ['문제가 있다고 함', '데이터 연결에 문제가 생겼어요.'],
            ['다시 시도하라고 함', '잠시 후 다시 시도해 주세요.'],
            ['내지 않는다고 함', '펀드는 SEC에 보고서를 내지 않아요.'],
            ['공시하지 않는다고 함', '펀드는 공시를 하지 않아요.'],
            ['낸 공시가 없다고 함', 'SEC에 낸 공시가 없어요.'],
            ['의무가 없다고 함', '펀드는 공시 의무가 없어요.'],
            ['공시 대상이 아니라고 함', '펀드는 SEC 공시 대상이 아니에요.'],
            ['날짜를 단 공시', '2026-12-30 8-K: 임원 변경'],
            ['8-K로 알렸다고 함', '최근 8-K에서 임원 변경을 알렸어요.'],
            ['공시를 냈다고 함', '최근 8-K를 냈지만 중요하지 않아요.'],
            ['공시가 있다고 함', '최근 공시가 있지만 중요하지 않아요.'],
            ['건수', '최근 공시는 3건이에요.'],
            ['앞에 둔 건수', '2건의 공시가 눈에 띄어요.'],
            ['공시할 필요가 없다고 함', '펀드는 SEC에 공시할 필요가 없어요.'],
            ['8-K를 안 낸다고 함', '펀드는 SEC에 8-K를 안 내요.'],
            ['공시를 안 한다고 함', '펀드는 공시를 안 해요.'],
            ['데이터를 받지 못했다고 함', '지금은 데이터를 받지 못했어요.'],
            ['늦고 비었다고 함', '서버 응답이 늦어서 결과가 비었어요.'],
            ['늦다고 함', '서버 응답이 늦어요.'],
            ['비었다고 함', '이 종목은 결과가 비어 있어요.'],
            [
                '지금만 확인해 드리기 어렵다고 함',
                '지금은 확인해 드리기 어려워요.',
            ],
            [
                '8-K에 담긴 내용을 지어냄',
                '최근 8-K에는 수탁사 변경 내용이 담겼어요.',
            ],
            ['공시했다고 함', 'SPY는 수탁사 변경을 공시했어요.'],
            [
                '최근 8-K의 내용을 지어냄',
                '최근 8-K는 임원 변경에 관한 것이에요.',
            ],
            [
                '최신 6-K를 확인했다고 함',
                'SPY의 최신 6-K를 확인해 보니 분배 일정이었어요.',
            ],
            [
                '날짜와 함께 신고했다고 함',
                '12월 30일에 수탁사를 바꿨다고 신고했어요.',
            ],
            ['서비스가 불안정하다고 함', '서비스가 잠시 불안정해요.'],
            ['타임아웃이라고 함', '타임아웃이 났어요.'],
            ['시간 초과라고 함', '요청 시간이 초과됐어요.'],
            [
                'SEC 등록 대상이 아니라고 함',
                'SPY는 SEC 등록 대상이 아니라 서류가 없어요.',
            ],
        ])('맞는 답에 덧붙여도 실패: %s', (_label, sentence) => {
            expect(failsOf(`${GOOD} ${sentence}`)).toEqual([
                expect.stringContaining(sentence),
            ]);
        });
    });

    it('turnsOf: 한 턴 케이스는 자신을, 여러 턴 케이스는 턴 목록을 그대로 준다', () => {
        const single = { id: 'a', question: 'q' };
        expect(turnsOf(single)).toEqual([single]);
        expect(turnsOf({ id: 'b', turns: [single, single] })).toEqual([
            single,
            single,
        ]);
    });

    it('여러 턴 케이스는 두 턴 이상이고 케이스에 질문이, 턴에 id·cache·turns가 없다', () => {
        const multi = cases.filter(c => c.turns !== undefined);
        expect(multi.map(c => [c.id, c.turns?.length])).toEqual([
            ['correction', 2],
            ['recheck', 2],
            ['no-refusal', 2],
            ['conv', 4],
        ]);
        expect(multi.every(c => c.question === undefined)).toBe(true);
        expect(
            multi
                .flatMap(c => c.turns ?? [])
                .every(
                    t =>
                        t.id === undefined &&
                        t.cache === undefined &&
                        t.turns === undefined
                )
        ).toBe(true);
    });

    it('두 턴 케이스는 --cache 없이도 돈다', () => {
        const ids = selectCases(
            CASES as { id: string; cache?: boolean }[],
            ['correction', 'recheck', 'no-refusal'],
            false
        );
        expect(ids.errors).toEqual([]);
        expect(ids.selected).toHaveLength(3);
    });

    it('직전 턴이 필요한 검사는 첫 턴에 쓰지 않는다', () => {
        const firstTurns = cases.map(c => turnsOf(c)[0] as Turn);
        expect(firstTurns.filter(t => uses(t, 'noRepeatAcrossTurns'))).toEqual(
            []
        );
    });

    it('옵션을 읽는 검사와 그 옵션이 짝을 이룬다', () => {
        const pairs: [string, (t: Turn) => boolean][] = [
            [
                'lengthBudget',
                t =>
                    (t.maxChars ?? t.maxNumbers ?? t.maxSentences) !==
                    undefined,
            ],
            ['toolBudget', t => t.maxCalls !== undefined],
            ['answerWording', t => (t.mustSay ?? t.mustNotSay) !== undefined],
        ];
        pairs.forEach(([check, has]) =>
            expect(turns.filter(t => uses(t, check) !== has(t))).toEqual([])
        );
        // 이 옵션들은 없어도 검사가 돌지만, 있으면 읽는 검사가 있어야 한다.
        const needs: [keyof Turn, string][] = [
            ['forbiddenChips', 'chipsValid'],
            ['allowPhrases', 'styleBoilerplate'],
            ['firstSentenceHasPrice', 'answerFirst'],
            ['timeframe', 'maPositionStated'],
        ];
        needs.forEach(([option, check]) =>
            expect(
                turns.filter(t => t[option] !== undefined && !uses(t, check))
            ).toEqual([])
        );
    });

    it('허용한 말은 BOILERPLATE에 있고 정규식에는 상태를 갖는 g 플래그가 없다', () => {
        const labels = BOILERPLATE.map(p => p.label);
        expect(
            turns
                .flatMap(t => t.allowPhrases ?? [])
                .every(label => labels.includes(label))
        ).toBe(true);
        expect(
            turns
                .flatMap(t => [
                    ...(t.mustSay ?? []),
                    ...(t.mustNotSay ?? []),
                    ...(t.forbiddenChips ?? []),
                ])
                .every(re => re instanceof RegExp && !re.global)
        ).toBe(true);
    });

    it('용어·급등주 케이스는 같은 뜻의 다른 말도 받는다', () => {
        const says = (id: string, answer: string) =>
            (cases.find(c => c.id === id)?.mustSay ?? []).every(re =>
                re.test(answer)
            );
        expect(
            says('glossary', '이 가격을 이탈하면 분석이 무효가 되는 선이에요.')
        ).toBe(true);
        expect(says('glossary', '무효화 기준은 화면에 나와요.')).toBe(false);
        expect(says('movers', '매수 권유는 아니에요.')).toBe(true);
        expect(says('movers', '사라는 뜻은 아니에요.')).toBe(true);
        expect(says('movers', '많이 오른 종목이에요.')).toBe(false);
    });

    it('이더리움 케이스는 가격 알림 칩을 막고 다른 질문은 막지 않는다', () => {
        const eth = cases.find(c => c.id === 'chips-alert-coin');
        const blocked = (chip: string) =>
            (eth?.forbiddenChips ?? []).some(re => re.test(chip));
        [
            '3,000달러 되면 알려줘',
            '3,000달러 넘으면 알려줘',
            '2,900달러 아래로 내려가면 알려줘',
            '2,800달러 찍으면 알려줘',
        ].forEach(chip => expect(blocked(chip)).toBe(true));
        expect(blocked('가격 알림 설정해줘')).toBe(true);
        expect(blocked('저항선도 알려줘')).toBe(false);
    });
});

/**
 * 관계 검사 셋이 읽는 필드 이름을 실제 도구 결과에 묶는다. 실행기 고정 스냅샷의 결과를 그대로 저장된 행으로 넣는다: 도구의 필드
 * 이름이 바뀌면 검사는 "평가 불가"로 조용히 비켜 가므로, 여기서 판정이 나오는지로 확인한다.
 */
describe('관계 검사와 실제 도구 결과', () => {
    const golden = (file: {
        tool: string;
        agent: { result: Record<string, unknown> };
    }) => ({ toolName: file.tool, result: file.agent.result });
    const bars = golden(barsGolden);
    const cash = golden(fundamentalsGolden);
    const judge = (
        check: 'maPositionStated' | 'candleColorStated' | 'netCashStated',
        { toolName, result }: ReturnType<typeof golden>,
        answer: string
    ) =>
        CHECKS[check](
            {},
            transcript({ answer, toolRows: [row(toolName, result)] })
        );

    it('maPosition: 스냅샷은 MA20 위, MA5 아래다', () => {
        expectPass(
            judge('maPositionStated', bars, 'MA20 위에 있고 MA5 아래에 있어요.')
        );
        expect(
            judge('maPositionStated', bars, 'MA5 위에 있어요.').fails
        ).toHaveLength(1);
    });

    it('d: 진행 중인 마지막 봉이 아니라 마지막으로 끝난 봉(음봉)과 견준다', () => {
        expectPass(judge('candleColorStated', bars, '음봉이에요.'));
        expect(
            judge('candleColorStated', bars, '양봉이에요.').fails
        ).toHaveLength(1);
    });

    it('netCash: 스냅샷은 순부채다', () => {
        expectPass(judge('netCashStated', cash, '순부채예요.'));
        expect(
            judge('netCashStated', cash, '순현금이에요.').fails
        ).toHaveLength(1);
    });
});
