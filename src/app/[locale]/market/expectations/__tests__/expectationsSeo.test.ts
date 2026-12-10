import { describe, expect, it } from 'vitest';
import {
    expectation,
    FIXTURE_AS_OF,
    FOMC_PREDICTION,
    fullInput,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type { ExpectationsDisplay } from '@/entities/market-expectations/lib/displayModel';
import ko from '../../../../../../messages/ko.json';
import { buildExpectationsSeo } from '../_lib/expectationsSeo';

function predictionOnly(
    outcomes: { key: string; prob: number }[]
): ExpectationsDisplay {
    return buildExpectationsDisplay(
        fullInput({
            zqRaw: null,
            latest: {
                policy_rate: {
                    asOf: FIXTURE_AS_OF,
                    items: [
                        expectation({
                            ...FOMC_PREDICTION,
                            outcomes: outcomes.map(outcome => ({
                                ...outcome,
                                label: null,
                            })),
                        }),
                    ],
                },
            },
        })
    );
}

describe('buildExpectationsSeo', () => {
    it('인상이 가장 높으면 "금리 인상 확률"이고 회의 월과 기준일(KST)이 든다', async () => {
        const seo = await buildExpectationsSeo(
            buildExpectationsDisplay(fullInput())
        );

        expect(seo.title).toBe(
            '시장 기대: 1월 FOMC 금리 인상 확률 75% (12월 10일 기준)'
        );
    });

    it('동결이 가장 높으면 "금리 동결 확률"이다', async () => {
        const seo = await buildExpectationsSeo(
            predictionOnly([
                { key: 'H0', prob: 0.9 },
                { key: 'H25', prob: 0.1 },
            ])
        );

        expect(seo.title).toBe(
            '시장 기대: 1월 FOMC 금리 동결 확률 90% (12월 10일 기준)'
        );
    });

    it('인하가 가장 높으면 "금리 인하 확률"이다', async () => {
        const seo = await buildExpectationsSeo(
            predictionOnly([
                { key: 'C25', prob: 0.8 },
                { key: 'H0', prob: 0.2 },
            ])
        );

        expect(seo.title).toBe(
            '시장 기대: 1월 FOMC 금리 인하 확률 80% (12월 10일 기준)'
        );
    });

    it('기준일은 KST 날짜다: UTC로는 전날인 시각도 한국 날짜로 쓴다', async () => {
        const display = {
            ...buildExpectationsDisplay(fullInput()),
            asOf: '2026-12-10T16:30:00.000Z',
        };

        const seo = await buildExpectationsSeo(display);

        expect(seo.title).toContain('(12월 11일 기준)');
    });

    it('제목에 쓸 사실이 없으면 사실 없는 제목이다', async () => {
        const display = {
            ...buildExpectationsDisplay(fullInput()),
            titleFact: null,
        };

        const seo = await buildExpectationsSeo(display);

        expect(seo.title).toBe(
            '시장 기대: 금리, 물가, 시장 전망 (12월 10일 기준)'
        );
    });

    it.each([
        null,
        buildExpectationsDisplay(fullInput({ latest: {}, zqRaw: null })),
    ])('값이 없으면 이름만 쓴다', async display => {
        const seo = await buildExpectationsSeo(display);

        expect(seo.title).toBe('시장 기대');
        expect(seo.description.length).toBeGreaterThan(20);
    });
});

describe('buildExpectationsSeo - 설명', () => {
    const DIRECTION_WORDS = ['인상', '인하', '동결'];
    const copy = ko.app.market.expectations;
    const WEEK_AGO = {
        'fomc:2027-01-27': [
            {
                source: 'kalshi' as const,
                scalar: null,
                outcomes: [
                    { key: 'H0', label: 'Hold', prob: 0.5 },
                    { key: 'H25', label: 'Hike 25bps', prob: 0.5 },
                ],
            },
        ],
    };

    it.each([
        ['인상', () => buildExpectationsDisplay(fullInput()), '금리 인상 확률'],
        [
            '동결',
            () =>
                predictionOnly([
                    { key: 'H0', prob: 0.9 },
                    { key: 'H25', prob: 0.1 },
                ]),
            '금리 동결 확률',
        ],
        [
            '인하',
            () =>
                predictionOnly([
                    { key: 'C25', prob: 0.8 },
                    { key: 'H0', prob: 0.2 },
                ]),
            '금리 인하 확률',
        ],
    ])(
        '제목이 %s이어도 설명은 방향을 말하지 않아 제목과 어긋나지 않는다',
        async (_direction, build, titleWord) => {
            const seo = await buildExpectationsSeo(build());

            expect(seo.title).toContain(titleWord);
            for (const word of DIRECTION_WORDS) {
                expect(seo.description).not.toContain(word);
            }
        }
    );

    it('1주 전 값이 예측시장 줄에만 있으면 선물 설명이고 1주 전 비교는 말하지 않는다', async () => {
        const seo = await buildExpectationsSeo(
            buildExpectationsDisplay(fullInput({ weekAgo: WEEK_AGO }))
        );

        expect(seo.description).toBe(copy.descriptionFutures);
        expect(seo.description).not.toContain('1주 전');
    });

    it('선물 줄에 1주 전 값이 있을 때만 "1주 전 값과 비교"를 말한다', async () => {
        const input = fullInput({
            weekAgoFedPath: {
                currentTarget: { lower: 3.5, upper: 3.75 },
                meetings: [
                    {
                        meeting: '2027-01-27',
                        hasProjections: true,
                        expectedRate: 3.6,
                        outcomes: [
                            { lower: 3.5, upper: 3.75, steps: 0, prob: 0.5 },
                            { lower: 3.75, upper: 4, steps: 1, prob: 0.5 },
                        ],
                    },
                ],
            },
        });
        const seo = await buildExpectationsSeo(buildExpectationsDisplay(input));

        expect(seo.description).toBe(copy.descriptionFuturesWeekAgo);
        expect(seo.description).toContain('1주 전 값과 비교');
    });

    it('선물 줄이 없으면 금리 선물 가격이나 반영 정도를 약속하지 않는다', async () => {
        const seo = await buildExpectationsSeo(
            predictionOnly([
                { key: 'H0', prob: 0.9 },
                { key: 'H25', prob: 0.1 },
            ])
        );

        expect(seo.description).toBe(copy.descriptionPredictions);
        expect(seo.description).not.toContain('선물');
        expect(seo.description).not.toContain('반영');
        expect(seo.description).not.toContain('1주 전');
    });

    it('금리 줄이 하나도 없으면 중립 설명이고 CPI, 선물, 1주 전을 말하지 않는다', async () => {
        const input = fullInput();
        const seo = await buildExpectationsSeo(
            buildExpectationsDisplay({
                ...input,
                zqRaw: null,
                latest: {
                    bond_implied: input.latest.bond_implied,
                    positioning: input.latest.positioning,
                },
            })
        );

        expect(seo.description).toBe(copy.description);
        for (const word of ['선물', '반영', '1주 전', 'CPI', '고용']) {
            expect(seo.description).not.toContain(word);
        }
    });
});
