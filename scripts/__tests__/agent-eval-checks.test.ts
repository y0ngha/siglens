/**
 * Unit tests for scripts/agent-eval/checks.mjs — the pure judging functions of the SiglensAI regression eval.
 * No network, no DB, no clock: every transcript below is a hand-written fixture in the shape `run.mjs`
 * builds from the SSE frames and the stored rows.
 */
import { describe, expect, it, vi } from 'vitest';
import { CASES } from '../agent-eval/cases.mjs';
import {
    buildTranscript,
    CACHE_TOLERANCE_TOKENS,
    CHECKS,
    answerHasClock,
    extractClockTimes,
    extractEarningsDayCounts,
    extractNearestClaims,
    EVAL_TIME_ZONE,
    compareRuns,
    hasDateToken,
    isFigureSentence,
    inferWebSearchAvailable,
    isLocalUrl,
    mentionsWeekday,
    OFFER_RE,
    parseSseFrames,
    parseTurnNote,
    periodForms,
    periodStartFor,
    runChecks,
    sideEffects,
    selectCases,
    splitSentences,
    storedOscillatorZones,
    unofferedToolsFor,
} from '../agent-eval/checks.mjs';

interface Transcript {
    question: string;
    answer: string;
    error: string | null;
    toolCalls: { id: string; name: string; args: Record<string, unknown> }[];
    toolRows: { toolName: string; content: string }[];
    turnAt: string | null;
    turnContext: string | null;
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
            toolCalls: [
                { id: 't1', name: 'get_quote', args: { symbols: ['AAPL'] } },
            ],
            toolRows: [{ toolName: 'get_quote', content: '{"price":1}' }],
            turnAt: '2026-11-20T14:09:00.000Z',
            turnContext: `${NOTE}\n(2026-11-20T14:09:00.000Z)`,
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
