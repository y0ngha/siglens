import { describe, expect, it } from 'vitest';
import {
    FIXTURE_ECONOMIC_ROW,
    buildUsCloseSnapshot,
    buildUsCloseSnapshotV3,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    FIXTURE_TODAY_ECONOMIC_ROW,
    buildUsPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import type { QuoteRow } from '@/entities/market-article/model';
import {
    closeAskQuestions,
    preopenAskQuestions,
} from '../lib/buildAskQuestions';

const sector = (nameKo: string, changePct: number): QuoteRow => ({
    symbol: nameKo,
    nameKo,
    price: 100,
    changePct,
    asOf: null,
});

const DATE = '2026년 12월 9일';

describe('closeAskQuestions', () => {
    it('그날 시장 질문이 먼저이고, 가장 크게 내린 섹터를 "빠졌는지"로 묻는다', () => {
        const specs = closeAskQuestions(
            buildUsCloseSnapshotV3({
                sectors: [
                    sector('에너지', 0.9),
                    sector('기술', -2.4),
                    sector('금융', 1.1),
                ],
            }),
            DATE
        );

        expect(specs[0]).toEqual({ key: 'askQuestion', date: DATE });
        expect(specs[1]).toEqual({
            key: 'askSectorDown',
            date: DATE,
            sector: '기술',
        });
    });

    it('가장 크게 오른 섹터는 "올랐는지"로 묻는다', () => {
        const specs = closeAskQuestions(
            buildUsCloseSnapshotV3({
                sectors: [sector('에너지', 3.2), sector('기술', -0.6)],
            }),
            DATE
        );

        expect(specs[1]).toEqual({
            key: 'askSectorUp',
            date: DATE,
            sector: '에너지',
        });
    });

    it('움직임이 작은 섹터는 묻지 않는다', () => {
        const specs = closeAskQuestions(
            buildUsCloseSnapshot({
                sectors: [sector('기술', 0.1), sector('금융', -0.2)],
            }),
            DATE
        );

        expect(specs.map(spec => spec.key)).not.toContain('askSectorUp');
        expect(specs.map(spec => spec.key)).not.toContain('askSectorDown');
    });

    it('시장 기대에 FOMC 줄이 있는 글(v3)은 FOMC 확률을 묻는다', () => {
        const specs = closeAskQuestions(buildUsCloseSnapshotV3(), DATE);

        expect(specs.map(spec => spec.key)).toContain('askFomc');
        expect(specs.map(spec => spec.key)).not.toContain('askEvent');
    });

    it('시장 기대가 없는 옛 글(v1)은 다음 거래일 중요 지표를 묻는다', () => {
        const v1 = buildUsCloseSnapshot();
        const snapshot = {
            ...v1,
            nextSession: {
                ...v1.nextSession,
                economic: [FIXTURE_ECONOMIC_ROW],
            },
        };

        const specs = closeAskQuestions(snapshot, DATE);

        expect(specs.map(spec => spec.key)).not.toContain('askFomc');
        expect(specs).toContainEqual({
            key: 'askEvent',
            event: FIXTURE_ECONOMIC_ROW.nameKo,
        });
    });

    it('질문은 1개 이상 3개 이하다', () => {
        const specs = closeAskQuestions(
            buildUsCloseSnapshotV3({
                sectors: [sector('기술', -3), sector('금융', 2)],
            }),
            DATE
        );

        expect(specs.length).toBeGreaterThanOrEqual(1);
        expect(specs.length).toBeLessThanOrEqual(3);
    });
});

describe('preopenAskQuestions', () => {
    it('프리마켓 특징 종목이 있으면 가장 큰 움직임의 종목을 묻는다', () => {
        const specs = preopenAskQuestions(
            buildUsPreopenSnapshot({
                premarketMovers: [
                    {
                        symbol: 'NVDA',
                        nameKo: '엔비디아',
                        price: 140,
                        changePct: -4,
                        asOf: null,
                    },
                    {
                        symbol: 'TSLA',
                        nameKo: '테슬라',
                        price: 300,
                        changePct: 2.5,
                        asOf: null,
                    },
                ],
            }),
            DATE
        );

        expect(specs[0]?.key).toBe('preopenAskQuestion');
        expect(specs).toContainEqual({
            key: 'askPremarketMover',
            name: '엔비디아',
        });
    });

    it('특징 종목이 없으면 그 질문이 없고, 오늘 중요 지표를 묻는다', () => {
        const specs = preopenAskQuestions(
            buildUsPreopenSnapshot({ expectations: null }),
            DATE
        );

        expect(specs.map(spec => spec.key)).not.toContain('askPremarketMover');
        expect(specs).toContainEqual({
            key: 'askEvent',
            event: FIXTURE_TODAY_ECONOMIC_ROW.nameKo,
        });
    });

    it('시장 기대에 FOMC 줄이 있으면 지표 대신 FOMC 확률을 묻는다', () => {
        const specs = preopenAskQuestions(buildUsPreopenSnapshot(), DATE);

        expect(specs.map(spec => spec.key)).toContain('askFomc');
        expect(specs.map(spec => spec.key)).not.toContain('askEvent');
    });
});

describe('질문용 지표 이름', () => {
    it('한국어 이름이 비어 있으면 그 지표 질문은 만들지 않는다(영문 원문을 끼우지 않는다)', () => {
        const row = { ...FIXTURE_TODAY_ECONOMIC_ROW, nameKo: '' };

        const specs = preopenAskQuestions(
            buildUsPreopenSnapshot({
                expectations: null,
                today: {
                    date: '2026-12-10',
                    economic: [row],
                    earnings: [],
                    exDividends: [],
                },
            }),
            DATE
        );

        expect(specs.map(spec => spec.key)).not.toContain('askEvent');
    });

    it('이름 없는 High 지표보다 이름 있는 Medium 지표를 고른다', () => {
        const unnamedHigh = { ...FIXTURE_TODAY_ECONOMIC_ROW, nameKo: '' };
        const namedMedium = {
            ...FIXTURE_TODAY_ECONOMIC_ROW,
            impact: 'Medium',
            nameKo: '중간 지표',
        };

        const specs = preopenAskQuestions(
            buildUsPreopenSnapshot({
                expectations: null,
                today: {
                    date: '2026-12-10',
                    economic: [unnamedHigh, namedMedium],
                    earnings: [],
                    exDividends: [],
                },
            }),
            DATE
        );

        expect(specs).toContainEqual({ key: 'askEvent', event: '중간 지표' });
    });

    it('중요도 High 지표를 먼저 고른다', () => {
        const medium = {
            ...FIXTURE_TODAY_ECONOMIC_ROW,
            impact: 'Medium',
            nameKo: '중간 지표',
        };

        const specs = preopenAskQuestions(
            buildUsPreopenSnapshot({
                expectations: null,
                today: {
                    date: '2026-12-10',
                    economic: [medium, FIXTURE_TODAY_ECONOMIC_ROW],
                    earnings: [],
                    exDividends: [],
                },
            }),
            DATE
        );

        expect(specs).toContainEqual({
            key: 'askEvent',
            event: FIXTURE_TODAY_ECONOMIC_ROW.nameKo,
        });
    });
});
