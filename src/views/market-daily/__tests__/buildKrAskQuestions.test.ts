import {
    KR_FIXTURE_NEXT_ROW,
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import type { QuoteRow } from '@/entities/market-article/model';
import {
    krCloseAskQuestions,
    krPreopenAskQuestions,
} from '../lib/buildKrAskQuestions';

const DATE = '2026년 12월 11일';

const sector = (nameKo: string, changePct: number): QuoteRow => ({
    symbol: nameKo,
    nameKo,
    price: 1,
    changePct,
    asOf: null,
});

describe('krCloseAskQuestions', () => {
    it('그날 한국 장 질문, 가장 크게 움직인 섹터, 다음 거래일 지표 순이다', () => {
        expect(krCloseAskQuestions(buildKrCloseSnapshot(), DATE)).toEqual([
            { key: 'krAskQuestion', date: DATE },
            { key: 'askSectorUp', date: DATE, sector: '반도체' },
            { key: 'askEvent', event: '무역수지' },
        ]);
    });

    it('가장 크게 움직인 섹터가 내렸으면 내린 이유를 묻는다', () => {
        const specs = krCloseAskQuestions(
            buildKrCloseSnapshot({
                sectors: [sector('은행', -3), sector('반도체', 1)],
            }),
            DATE
        );

        expect(specs[1]).toEqual({
            key: 'askSectorDown',
            date: DATE,
            sector: '은행',
        });
    });

    it.each([
        [
            '가장 큰 섹터가 마지막이다',
            [sector('반도체', 0.6), sector('2차전지', 2), sector('은행', -3)],
            '은행',
        ],
        [
            '가장 큰 섹터가 처음이다',
            [sector('은행', -3), sector('2차전지', 2), sector('반도체', 0.6)],
            '은행',
        ],
        [
            '가장 큰 섹터가 가운데다',
            [sector('반도체', 0.6), sector('은행', -3), sector('2차전지', 2)],
            '은행',
        ],
        [
            '오른 섹터가 가장 크다',
            [sector('반도체', 0.6), sector('은행', -2), sector('2차전지', 3)],
            '2차전지',
        ],
    ])(
        '섹터가 여럿이면 등락 폭이 가장 큰 것을 고른다: %s',
        (_label, sectors, expected) => {
            const specs = krCloseAskQuestions(
                buildKrCloseSnapshot({ sectors }),
                DATE
            );

            expect(specs[1]).toMatchObject({ sector: expected });
        }
    );

    it('섹터가 모두 0.5% 미만이면 섹터 질문이 없다', () => {
        const specs = krCloseAskQuestions(
            buildKrCloseSnapshot({
                sectors: [sector('은행', 0.49), sector('반도체', -0.1)],
            }),
            DATE
        );

        expect(specs.map(spec => spec.key)).toEqual([
            'krAskQuestion',
            'askEvent',
        ]);
    });

    it('정확히 0.5%인 섹터는 질문 대상이다', () => {
        const specs = krCloseAskQuestions(
            buildKrCloseSnapshot({ sectors: [sector('은행', 0.5)] }),
            DATE
        );

        expect(specs[1]).toMatchObject({ key: 'askSectorUp', sector: '은행' });
    });

    it('중요도 High 지표를 먼저 고른다', () => {
        const specs = krCloseAskQuestions(
            buildKrCloseSnapshot({
                nextSession: {
                    date: '2026-12-14',
                    economic: [
                        {
                            ...KR_FIXTURE_NEXT_ROW,
                            impact: 'Medium',
                            nameKo: '중간 지표',
                        },
                        {
                            ...KR_FIXTURE_NEXT_ROW,
                            impact: 'High',
                            nameKo: '핵심 지표',
                        },
                    ],
                },
            }),
            DATE
        );

        expect(specs.at(-1)).toEqual({ key: 'askEvent', event: '핵심 지표' });
    });

    it('한국어 이름이 비어 있는 지표는 질문에 쓰지 않는다', () => {
        const specs = krCloseAskQuestions(
            buildKrCloseSnapshot({
                sectors: [],
                nextSession: {
                    date: '2026-12-14',
                    economic: [{ ...KR_FIXTURE_NEXT_ROW, nameKo: '' }],
                },
            }),
            DATE
        );

        expect(specs).toEqual([{ key: 'krAskQuestion', date: DATE }]);
    });

    it('최대 세 개다', () => {
        expect(
            krCloseAskQuestions(buildKrCloseSnapshot(), DATE).length
        ).toBeLessThanOrEqual(3);
    });
});

describe('krPreopenAskQuestions', () => {
    it('오늘 개장 질문과 오늘 중요 지표 질문이다', () => {
        expect(krPreopenAskQuestions(buildKrPreopenSnapshot(), DATE)).toEqual([
            { key: 'krPreopenAskQuestion', date: DATE },
            { key: 'askEvent', event: '실업률' },
        ]);
    });

    it('오늘 지표가 없으면 개장 질문만이다', () => {
        expect(
            krPreopenAskQuestions(
                buildKrPreopenSnapshot({
                    today: { date: '2026-12-11', economic: [] },
                }),
                DATE
            )
        ).toEqual([{ key: 'krPreopenAskQuestion', date: DATE }]);
    });
});
