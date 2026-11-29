import type {
    FearGreedLabel,
    FearGreedReading,
    FearGreedSnapshot,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { describe, it, expect, beforeAll } from 'vitest';
import jaMessages from '@/../messages/ja.json';
import koMessages from '@/../messages/ko.json';
import { scoredHistory } from '@/entities/bars/lib/fearGreedWindow';
import type { EnumLabelTranslator } from '@/shared/lib/enumLabelTranslator';
import { formatFactorRaw } from '@/shared/lib/fearGreedLabels';
import {
    buildFearGreedFactorTable,
    buildFearGreedGroupComparisonLine,
    buildFearGreedFactorRankingLine,
    buildFearGreedPeriodComparisonLine,
    buildFearGreedRegimeDistributionLine,
    buildFearGreedYearRangeLine,
    buildFearGreedTransitionLine,
    buildFearGreedMarketGapLine,
    buildExtremeZoneRecord,
    EXTREME_ZONE_RECORD_MAX_ROWS,
} from '../utils/fearGreedFacts';

/**
 * 실제 ko 카탈로그를 읽는 번역자. `views.symbol.fearGreedFacts` 아래의 값을
 * 그대로 쓰고 `{v0}` 자리를 치환한다 — 키가 빠지면 키 문자열이 그대로 나와
 * 단언이 실패한다(스텁이면 조용히 통과한다).
 */
const lookup = (
    root: unknown,
    key: string,
    values?: Record<string, string | number>
) => {
    const raw = key
        .split('.')
        .reduce<unknown>(
            (node, seg) =>
                node && typeof node === 'object'
                    ? (node as Record<string, unknown>)[seg]
                    : undefined,
            root
        ) as string | undefined;
    if (raw === undefined) return key;
    return Object.entries(values ?? {}).reduce(
        (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
        raw
    );
};

const tFacts = (key: string, values?: Record<string, string | number>) =>
    lookup(koMessages.views.symbol.fearGreedFacts, key, values);

/** 팩터 라벨은 `shared.lib.fearGreedFactor`에 있다. */
const tFactor = (key: string, values?: Record<string, string | number>) =>
    lookup(koMessages.shared.lib.fearGreedFactor, key, values);

// t는 필수 인자다(§design EnumLabelTranslator required-param). ko로 고정한
// 실제 번역자를 한 번 만들어 모든 호출에 재사용한다.
let t: EnumLabelTranslator;
beforeAll(async () => {
    t = await getTranslations({ locale: 'ko', namespace: 'shared.enumLabel' });
});

/**
 * 지표 표는 평소 범위(25~75 퍼센타일) 밖만 해석 대상으로 올린다. 경계값(24/25, 74/75)을
 * 포함해 세 구간을 모두 검증한다 — <25 구간은 한때 어떤 테스트에서도 실행된 적이 없었다.
 */
function buildSnapshot(percentile: number): FearGreedSnapshot {
    return {
        score: 50,
        label: 'NEUTRAL',
        groups: [
            {
                name: 'Flow',
                score: 50,
                factors: [{ key: 'volume_z', rawValue: 1.2345, percentile }],
            },
        ],
        confidence: 'normal',
        sampleSize: 220,
        warning: null,
    };
}

const volumeLabel = (
    koMessages.shared.lib.fearGreedFactor as unknown as {
        symbolLabel: Record<string, string>;
    }
).symbolLabel.volume_z;

describe('buildFearGreedFactorTable', () => {
    it('행에 일반어 라벨·서식 적용된 현재 값·반올림한 퍼센타일을 싣는다', () => {
        const { rows } = buildFearGreedFactorTable(
            buildSnapshot(83.6),
            tFactor,
            'ko'
        );

        expect(rows).toEqual([
            {
                label: volumeLabel,
                value: formatFactorRaw('volume_z', 1.2345, 'ko'),
                percentile: 84,
            },
        ]);
        // 일반어 라벨 — 약어(`MA200`·`POC`·`z`)를 그대로 노출하지 않는다.
        expect(volumeLabel).not.toMatch(/\bz\b/);
    });

    it('ma200_distance 행은 스냅샷의 ma200DistancePct가 있으면 그 값을, 없으면 팩터 raw를 보여 준다', () => {
        const snapshot: FearGreedSnapshot = {
            ...buildSnapshot(50),
            groups: [
                {
                    name: 'Trend',
                    score: 50,
                    factors: [
                        {
                            key: 'ma200_distance',
                            rawValue: 0.055,
                            percentile: 50,
                        },
                    ],
                },
            ],
        };

        const withDisplay = buildFearGreedFactorTable(
            { ...snapshot, ma200DistancePct: 5.57 },
            tFactor,
            'ko'
        );
        const fallback = buildFearGreedFactorTable(snapshot, tFactor, 'ko');
        const nullDisplay = buildFearGreedFactorTable(
            { ...snapshot, ma200DistancePct: null },
            tFactor,
            'ko'
        );

        expect(withDisplay.rows[0]?.value).toBe('5.57%');
        expect(fallback.rows[0]?.value).toBe('5.50%');
        expect(nullDisplay.rows[0]?.value).toBe('5.50%');
    });

    it.each([
        [10, 'low'],
        [24, 'low'],
        [75, 'high'],
        [84, 'high'],
    ] as const)('퍼센타일 %i는 평소 범위 밖(%s)이다', (percentile, level) => {
        const { outliers } = buildFearGreedFactorTable(
            buildSnapshot(percentile),
            tFactor,
            'ko'
        );

        expect(outliers).toEqual([{ label: volumeLabel, level }]);
    });

    it.each([25, 50, 74])(
        '퍼센타일 %i는 평소 범위 안이라 해석 대상이 아니다',
        percentile => {
            const { outliers } = buildFearGreedFactorTable(
                buildSnapshot(percentile),
                tFactor,
                'ko'
            );

            expect(outliers).toEqual([]);
        }
    );

    it('groups 원 순서(Flow → Trend)를 따라 행을 만들고 범위 밖 지표만 outliers에 담는다', () => {
        const snapshot: FearGreedSnapshot = {
            score: 50,
            label: 'NEUTRAL',
            groups: [
                {
                    name: 'Flow',
                    score: 50,
                    factors: [
                        { key: 'volume_z', rawValue: 1.2, percentile: 10 },
                        {
                            key: 'buysell_imbalance',
                            rawValue: 0.12,
                            percentile: 50,
                        },
                    ],
                },
                {
                    name: 'Trend',
                    score: 50,
                    factors: [
                        {
                            key: 'ma200_distance',
                            rawValue: 0.05,
                            percentile: 90,
                        },
                    ],
                },
            ],
            confidence: 'normal',
            sampleSize: 220,
            warning: null,
        };

        const { rows, outliers } = buildFearGreedFactorTable(
            snapshot,
            tFactor,
            'ko'
        );

        const labels = (
            koMessages.shared.lib.fearGreedFactor as unknown as {
                symbolLabel: Record<string, string>;
            }
        ).symbolLabel;
        expect(rows.map(r => r.label)).toEqual([
            labels.volume_z,
            labels.buysell_imbalance,
            labels.ma200_distance,
        ]);
        expect(outliers).toEqual([
            { label: labels.volume_z, level: 'low' },
            { label: labels.ma200_distance, level: 'high' },
        ]);
    });
});

// FIX 6 (audit, option b): the per-symbol raw values already exist
// (group scores, factor ranking) but weren't surfaced — this thin-content
// shape (~45 unique chars vs ~270 boilerplate per line) mirrors the shape
// that triggered the 2026-07 ranking collapse. These two functions add
// genuinely per-symbol narrative sentences built from those existing numbers.
function buildFlowTrendSnapshot(
    flowScore: number,
    trendScore: number
): FearGreedSnapshot {
    return {
        score: (flowScore + trendScore) / 2,
        label: 'NEUTRAL',
        groups: [
            {
                name: 'Flow',
                score: flowScore,
                factors: [
                    { key: 'volume_z', rawValue: 1.2, percentile: flowScore },
                ],
            },
            {
                name: 'Trend',
                score: trendScore,
                factors: [
                    {
                        key: 'ma200_distance',
                        rawValue: 0.05,
                        percentile: trendScore,
                    },
                ],
            },
        ],
        confidence: 'normal',
        sampleSize: 220,
        warning: null,
    };
}

describe('buildFearGreedGroupComparisonLine', () => {
    it('Flow 그룹 점수가 더 높으면 Flow 우위 문장을 생성한다', () => {
        const line = buildFearGreedGroupComparisonLine(
            buildFlowTrendSnapshot(70, 40),
            tFacts
        );
        expect(line).toBe(
            '수급 그룹 점수(70점)가 추세 그룹(40점)보다 30점 높습니다.'
        );
    });

    it('Trend 그룹 점수가 더 높으면 Trend 우위 문장을 생성한다', () => {
        const line = buildFearGreedGroupComparisonLine(
            buildFlowTrendSnapshot(35, 80),
            tFacts
        );
        expect(line).toBe(
            '추세 그룹 점수(80점)가 수급 그룹(35점)보다 45점 높습니다.'
        );
    });

    it('두 그룹 점수가 같으면 균형 문장을 생성한다', () => {
        const line = buildFearGreedGroupComparisonLine(
            buildFlowTrendSnapshot(55, 55),
            tFacts
        );
        expect(line).toBe(
            '수급 그룹과 추세 그룹이 모두 55점으로 균형 잡힌 흐름을 보이고 있습니다.'
        );
    });

    it('Flow/Trend 그룹 중 하나라도 없으면 null을 반환한다', () => {
        const snapshot: FearGreedSnapshot = {
            score: 50,
            label: 'NEUTRAL',
            groups: [
                {
                    name: 'Flow',
                    score: 50,
                    factors: [
                        { key: 'volume_z', rawValue: 1.2, percentile: 50 },
                    ],
                },
            ],
            confidence: 'normal',
            sampleSize: 220,
            warning: null,
        };
        expect(buildFearGreedGroupComparisonLine(snapshot, tFacts)).toBeNull();
    });
});

describe('buildFearGreedFactorRankingLine', () => {
    it('50에서 가장 멀리 떨어진(가장 두드러진) factor를 지목한다 — 고percentile', () => {
        const snapshot = buildFlowTrendSnapshot(52, 92);
        const line = buildFearGreedFactorRankingLine(snapshot, tFacts, tFactor);
        expect(line).toBe(
            `2개 지표 중 평소와 가장 다른 것은 ${(koMessages.shared.lib.fearGreedFactor as unknown as { symbolLabel: Record<string, string> }).symbolLabel.ma200_distance}입니다. 과거 값의 92% 지점으로 평소보다 높게 나와 있습니다.`
        );
    });

    it('50에서 가장 멀리 떨어진(가장 두드러진) factor를 지목한다 — 저percentile', () => {
        const snapshot = buildFlowTrendSnapshot(8, 48);
        const line = buildFearGreedFactorRankingLine(snapshot, tFacts, tFactor);
        expect(line).toBe(
            `2개 지표 중 평소와 가장 다른 것은 ${(koMessages.shared.lib.fearGreedFactor as unknown as { symbolLabel: Record<string, string> }).symbolLabel.volume_z}입니다. 과거 값의 8% 지점으로 평소보다 낮게 나와 있습니다.`
        );
    });

    it('factor가 하나도 없으면 null을 반환한다', () => {
        const snapshot: FearGreedSnapshot = {
            score: 50,
            label: 'NEUTRAL',
            groups: [],
            confidence: 'normal',
            sampleSize: 220,
            warning: null,
        };
        expect(
            buildFearGreedFactorRankingLine(snapshot, tFacts, tFactor)
        ).toBeNull();
    });
});

describe('FIX 6 — 두 심볼의 서로 다른 입력이 실질적으로 다른 텍스트를 만든다', () => {
    it('Flow 우위 심볼과 Trend 우위 심볼의 그룹 비교/랭킹 문장이 숫자 치환을 넘어 구조적으로 다르다', () => {
        const flowLeadSnapshot = buildFlowTrendSnapshot(85, 45);
        const trendLeadSnapshot = buildFlowTrendSnapshot(45, 85);

        const flowComparison = buildFearGreedGroupComparisonLine(
            flowLeadSnapshot,
            tFacts
        );
        const trendComparison = buildFearGreedGroupComparisonLine(
            trendLeadSnapshot,
            tFacts
        );
        expect(flowComparison).not.toBe(trendComparison);
        expect(flowComparison).toBe(
            '수급 그룹 점수(85점)가 추세 그룹(45점)보다 40점 높습니다.'
        );
        expect(trendComparison).toBe(
            '추세 그룹 점수(85점)가 수급 그룹(45점)보다 40점 높습니다.'
        );

        const flowRanking = buildFearGreedFactorRankingLine(
            flowLeadSnapshot,
            tFacts,
            tFactor
        );
        const trendRanking = buildFearGreedFactorRankingLine(
            trendLeadSnapshot,
            tFacts,
            tFactor
        );
        expect(flowRanking).not.toBe(trendRanking);
        expect(flowRanking).toContain(
            (
                koMessages.shared.lib.fearGreedFactor as unknown as {
                    symbolLabel: Record<string, string>;
                }
            ).symbolLabel.volume_z
        );
        expect(trendRanking).toContain(
            (
                koMessages.shared.lib.fearGreedFactor as unknown as {
                    symbolLabel: Record<string, string>;
                }
            ).symbolLabel.ma200_distance
        );
    });
});

describe('시계열 문장 (P1/P2/P5)', () => {
    /** `computeFearGreedHistory` 출력 형태를 그대로 흉내 낸 픽스처. */
    function history(
        scores: (number | null)[]
    ): { date: string; score: number | null; label: FearGreedLabel | null }[] {
        return scores.map((score, i) => ({
            // 2026-01-01부터 하루씩 — 실제 거래일 달력이 아니어도 문장 생성엔 무관.
            date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
            score,
            label: score === null ? null : labelOf(score),
        }));
    }

    function labelOf(score: number): FearGreedLabel {
        if (score < 25) return 'EXTREME_FEAR';
        if (score < 45) return 'FEAR';
        if (score < 55) return 'NEUTRAL';
        if (score < 75) return 'GREED';
        return 'EXTREME_GREED';
    }

    it('scoredHistory는 warm-up(null)을 걷어낸다', () => {
        const points = scoredHistory(history([null, null, 50, 60]));
        expect(points).toHaveLength(2);
        expect(points.map(p => p.score)).toEqual([50, 60]);
    });

    describe('buildFearGreedPeriodComparisonLine', () => {
        it('1주/1개월/1년 전을 모두 갖추면 셋 다 언급한다', () => {
            // 마지막이 현재. 인덱스 -6=1주전, -22=1개월전, -253=1년전.
            const scores = Array.from({ length: 260 }, () => 50);
            scores[260 - 1 - 5] = 61; // 1주 전
            scores[260 - 1 - 21] = 30; // 1개월 전
            scores[260 - 1 - 252] = 43; // 1년 전
            scores[259] = 43; // 현재
            const line = buildFearGreedPeriodComparisonLine(
                scoredHistory(history(scores)),
                t,
                tFacts
            )!;

            expect(line).toContain('현재 43점');
            expect(line).toContain('1주 전 61점');
            // 마지막 절이 아니면 연결어미.
            expect(line).toContain('18점 낮고');
            expect(line).toContain('1개월 전 30점');
            expect(line).toContain('13점 높고');
            // 1년 전이 현재와 같으면 크기 없이 '같습니다'만.
            // 마지막 절만 종결어미. 차이가 0이면 `대비`가 아니라 조사를 붙인다
            // (`대비 같고`는 비문). `공포`는 받침이 없어 `와`.
            expect(line).toContain('1년 전 43점(공포)와 같습니다.');
        });

        it('절 구분자는 로케일 카탈로그(clauseJoin)를 따른다 — ja는 `、`', () => {
            const tFactsJa = (
                key: string,
                values?: Record<string, string | number>
            ) => lookup(jaMessages.views.symbol.fearGreedFacts, key, values);
            const scores = Array.from({ length: 30 }, () => 50);
            scores[30 - 1 - 5] = 61;
            scores[30 - 1 - 21] = 30;
            scores[29] = 43;
            const line = buildFearGreedPeriodComparisonLine(
                scoredHistory(history(scores)),
                t,
                tFactsJa
            )!;

            expect(line).toContain(
                jaMessages.views.symbol.fearGreedFacts.clauseJoin
            );
            expect(line).not.toContain(', ');
        });

        it('시계열이 짧으면 확보된 기간만 말한다', () => {
            const line = buildFearGreedPeriodComparisonLine(
                scoredHistory(history(Array.from({ length: 10 }, () => 50))),
                t,
                tFacts
            )!;
            expect(line).toContain('1주 전');
            expect(line).not.toContain('1개월 전');
            expect(line).not.toContain('1년 전');
        });

        it('비교 대상이 하나도 없으면 null', () => {
            expect(
                buildFearGreedPeriodComparisonLine(
                    scoredHistory(history([50])),
                    t,
                    tFacts
                )
            ).toBeNull();
        });
    });

    describe('buildFearGreedYearRangeLine', () => {
        it('최저·최고를 날짜와 함께, 현재 위치를 백분위로 말한다', () => {
            const scores = Array.from({ length: 100 }, (_, i) => 40 + (i % 20));
            scores[3] = 12; // 최저
            scores[70] = 88; // 최고
            scores[99] = 43; // 현재
            const line = buildFearGreedYearRangeLine(
                scoredHistory(history(scores)),
                tFacts
            )!;

            expect(line).toContain('최저 12점(2026년 1월 4일)');
            expect(line).toContain('최고 88점(2026년 3월 12일)');
            // 중앙값·백분위는 이 문장에서 **계산되는** 유일한 두 값이다. 정규식
            // `\d+`로 두면 `<=`를 `<`로 바꾸거나 분모를 n-1로 해도 통과한다.
            // 픽스처가 완전히 결정적이므로 정확한 값을 박는다.
            // scores = 40 + (i % 20), i=0..99, 단 [3]=12 [70]=88 [99]=43.
            expect(line).toContain('가운데 값은 49점');
            expect(line).toContain(
                '현재 43점은 이 기간 점수 중 21% 지점입니다'
            );
        });

        it('표본 수가 홀수면 가운데 한 값이 중앙값이다', () => {
            // 1..61: 가운데 값은 31. 짝수 표본의 평균 경로로 계산하면 다른 값이 나온다.
            const line = buildFearGreedYearRangeLine(
                scoredHistory(
                    history(Array.from({ length: 61 }, (_, i) => i + 1))
                ),
                tFacts
            )!;
            expect(line).toContain('가운데 값은 31점');
        });

        it('표본이 60개 미만이면 분포를 말하지 않는다', () => {
            expect(
                buildFearGreedYearRangeLine(
                    scoredHistory(
                        history(Array.from({ length: 59 }, () => 50))
                    ),
                    tFacts
                )
            ).toBeNull();
        });
    });

    describe('buildFearGreedRegimeDistributionLine', () => {
        it('라벨별 체류일과 비율을 말하고, 0일 구간은 뺀다', () => {
            // 60일: 공포 30 + 탐욕 30. 중립/극단은 0일이라 등장하면 안 된다.
            const scores = [
                ...Array.from({ length: 30 }, () => 30),
                ...Array.from({ length: 30 }, () => 65),
            ];
            const line = buildFearGreedRegimeDistributionLine(
                scoredHistory(history(scores)),
                t,
                tFacts
            )!;

            // 표본이 252거래일에 못 미치면 "최근 1년"이라고 쓰지 않는다.
            expect(line).toContain('최근 60거래일 중');
            expect(line).not.toContain('최근 1년');
            expect(line).toContain('공포 30일(50%)');
            expect(line).toContain('탐욕 30일(50%)');
            expect(line).not.toContain('중립');
            expect(line).not.toContain('극심한');
        });

        it('1% 미만으로 반올림되는 구간은 비율을 생략한다 (1일(0%) 방지)', () => {
            const scores = [
                10, // 극심한 공포 1일 → 1/201 = 0.5% → 0%로 반올림
                ...Array.from({ length: 200 }, () => 50),
            ];
            const line = buildFearGreedRegimeDistributionLine(
                scoredHistory(history(scores)),
                t,
                tFacts
            )!;

            expect(line).toContain('극심한 공포 1일,');
            expect(line).not.toContain('(0%)');
        });

        it('표본이 252거래일 이상이면 "최근 1년"이라고 쓴다', () => {
            const line = buildFearGreedRegimeDistributionLine(
                scoredHistory(history(Array.from({ length: 300 }, () => 50))),
                t,
                tFacts
            )!;

            // 300개를 넣어도 창은 마지막 252개다.
            expect(line).toContain('최근 1년 252거래일 중');
        });
    });
});

/** 라벨 순서대로 하루씩 이어지는 판독 시계열(2026-01-01부터). */
function readings(labels: (FearGreedLabel | null)[]): FearGreedReading[] {
    const scoreOf: Record<FearGreedLabel, number> = {
        EXTREME_FEAR: 10,
        FEAR: 35,
        NEUTRAL: 50,
        GREED: 65,
        EXTREME_GREED: 85,
    };
    return labels.map((label, i) => ({
        date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
        score: label === null ? null : scoreOf[label],
        label,
    }));
}

describe('buildFearGreedTransitionLine', () => {
    it('최근 전환을 날짜·이전·이후 라벨로 나열한다', () => {
        const line = buildFearGreedTransitionLine(
            readings(['FEAR', 'NEUTRAL', 'NEUTRAL']),
            t,
            tFacts
        );

        expect(line).toBe(
            '최근 점수 구간이 바뀐 기록은 2026년 1월 2일 공포 → 중립입니다.'
        );
    });

    it('전환이 없으면 null이다', () => {
        expect(
            buildFearGreedTransitionLine(readings(['FEAR', 'FEAR']), t, tFacts)
        ).toBeNull();
    });
});

describe('buildFearGreedMarketGapLine', () => {
    const history = readings(['GREED']); // 2026-01-01, 65점

    it('종목 점수가 높으면 차이를 "높습니다"로 쓴다', () => {
        const line = buildFearGreedMarketGapLine(
            history,
            { date: '2026-01-01', score: 50, label: 'NEUTRAL' },
            '미국 증시',
            tFacts
        );

        expect(line).toBe(
            '같은 날(2026년 1월 1일) 미국 증시 공포 탐욕 지수 50점보다 15점 높습니다.'
        );
    });

    it('종목 점수가 낮으면 "낮습니다"로 쓴다', () => {
        const line = buildFearGreedMarketGapLine(
            history,
            { date: '2026-01-01', score: 70, label: 'GREED' },
            '미국 증시',
            tFacts
        );

        expect(line).toContain('5점 낮습니다');
    });

    it('반올림한 점수가 같으면 "같습니다"로 쓴다', () => {
        const line = buildFearGreedMarketGapLine(
            history,
            { date: '2026-01-01', score: 65.2, label: 'GREED' },
            '미국 증시',
            tFacts
        );

        expect(line).toBe(
            '같은 날(2026년 1월 1일) 미국 증시 공포 탐욕 지수 65점과 같습니다.'
        );
    });

    it('시장 판독이 없거나 같은 날짜가 없으면 null이다', () => {
        expect(
            buildFearGreedMarketGapLine(history, null, '미국 증시', tFacts)
        ).toBeNull();
        expect(
            buildFearGreedMarketGapLine(
                history,
                { date: '2026-01-02', score: 50, label: 'NEUTRAL' },
                '미국 증시',
                tFacts
            )
        ).toBeNull();
    });
});

describe('buildExtremeZoneRecord', () => {
    /** 진입 하나 = 중립 하루 + 구간 `stay`일 + 중립 25일(재진입 간격 20보다 길게). */
    const episode = (
        zone: 'EXTREME_FEAR' | 'EXTREME_GREED',
        stay: number
    ): FearGreedLabel[] => [
        'NEUTRAL',
        ...Array<FearGreedLabel>(stay).fill(zone),
        ...Array<FearGreedLabel>(25).fill('NEUTRAL'),
    ];

    it('점수가 계산된 첫·마지막 거래일을 기간으로 담는다', () => {
        const record = buildExtremeZoneRecord(
            readings([null, 'NEUTRAL', 'FEAR']),
            t,
            tFacts
        );

        expect(record?.from).toBe('2026년 1월 2일');
        expect(record?.to).toBe('2026년 1월 3일');
        expect(record?.sections).toEqual([]);
    });

    it('진입이 있는 구간만 담고, 행에는 진입일·마지막 날·머문 거래일·극값을 둔다', () => {
        const record = buildExtremeZoneRecord(
            readings(episode('EXTREME_FEAR', 3)),
            t,
            tFacts
        );

        expect(record?.sections).toEqual([
            {
                zone: 'EXTREME_FEAR',
                label: '극심한 공포',
                entryCount: 1,
                medianSessions: 3,
                rows: [
                    {
                        startDate: '2026년 1월 2일',
                        endDate: '2026년 1월 4일',
                        sessions: 3,
                        peakScore: 10,
                        ongoing: false,
                    },
                ],
                omittedCount: 0,
            },
        ]);
    });

    it('마지막 거래일까지 구간에 있으면 진행 중으로 표시한다', () => {
        const record = buildExtremeZoneRecord(
            readings(['NEUTRAL', 'EXTREME_GREED', 'EXTREME_GREED']),
            t,
            tFacts
        );

        expect(record?.sections[0]?.rows[0]).toEqual(
            expect.objectContaining({ ongoing: true, peakScore: 85 })
        );
    });

    it(`기록이 ${EXTREME_ZONE_RECORD_MAX_ROWS}개를 넘으면 최신 것만 싣고 나머지는 개수로 남긴다`, () => {
        const total = EXTREME_ZONE_RECORD_MAX_ROWS + 2;
        const labels = Array.from({ length: total }, (_, k) =>
            episode('EXTREME_FEAR', k + 1)
        ).flat();

        const section = buildExtremeZoneRecord(readings(labels), t, tFacts)
            ?.sections[0];

        expect(section?.entryCount).toBe(total);
        expect(section?.rows).toHaveLength(EXTREME_ZONE_RECORD_MAX_ROWS);
        expect(section?.omittedCount).toBe(2);
        // 최신순 — 마지막에 넣은(가장 오래 머문) 기록이 맨 앞이다.
        expect(section?.rows[0]?.sessions).toBe(total);
    });

    it('점수가 계산된 날이 없으면 null이다', () => {
        expect(
            buildExtremeZoneRecord(readings([null, null]), t, tFacts)
        ).toBeNull();
    });
});
