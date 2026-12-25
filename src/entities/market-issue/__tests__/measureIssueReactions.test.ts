import type {
    MarketIssueReaction,
    MarketIssueReactionMetric,
} from '@y0ngha/siglens-core';
import {
    measureIssueReactions,
    type ReactionPoint,
} from '../lib/measureIssueReactions';

const T0 = Date.parse('2026-12-10T10:00:00Z');
const at = (minutes: number): Date => new Date(T0 + minutes * 60_000);

/** `minutes`(T0 기준) 슬롯의 신선한 점. */
const point = (minutes: number, price: number): ReactionPoint => ({
    slotAt: at(minutes),
    price,
    quoteAt: at(minutes),
});

/** 반응이 그 지표 하나뿐이고 값이 기대와 부동소수점 오차 안에서 같은지 본다. */
function expectOnly(
    reactions: readonly MarketIssueReaction[],
    metric: MarketIssueReactionMetric,
    value: number
): void {
    expect(reactions.map(r => r.metric)).toEqual([metric]);
    expect(reactions[0]?.value).toBeCloseTo(value, 9);
}

describe('measureIssueReactions', () => {
    // 첫 보도 T0+60분, 기준은 그 60분 전인 T0 직전 슬롯, 반응 끝은 T0+120분.
    const anchor = at(60);
    const now = at(150);

    it('기준 슬롯은 보도 60분 전보다 앞선 마지막 슬롯이고 같은 시각의 슬롯은 쓰지 않는다', () => {
        const series = {
            index_futures: [
                point(-15, 100),
                point(0, 200), // 정확히 보도 60분 전: 기준이 아니다
                point(60, 100),
                point(120, 102),
            ],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expectOnly(reactions, 'index_futures', 2);
    });

    it('반응 끝은 보도 60분 뒤 정각 슬롯까지이고 그 뒤 슬롯은 쓰지 않는다', () => {
        const series = {
            index_futures: [
                point(-15, 100),
                point(60, 100),
                point(120, 101), // 보도 + 60분: 포함
                point(135, 150), // 그 뒤: 제외
            ],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expectOnly(reactions, 'index_futures', 1);
    });

    it('보도 60분 뒤가 아직 안 왔으면 지금까지 모인 마지막 슬롯으로 잰다', () => {
        const series = {
            index_futures: [
                point(-15, 100),
                point(60, 100),
                point(75, 99),
                point(90, 98),
            ],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now: at(90),
        });

        expectOnly(reactions, 'index_futures', -2);
    });

    it('보도 뒤 슬롯이 없으면 그 지표는 반응에서 빠진다', () => {
        const series = { index_futures: [point(-15, 100), point(45, 100)] };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(reactions).toEqual([]);
    });

    it('금리는 가격 차이 × 100을 bp로, 나머지는 기준 대비 %로 돌려준다', () => {
        const series = {
            us10y: [point(-15, 4.0), point(60, 4.0), point(120, 4.09)],
            dxy: [point(-15, 100), point(60, 100), point(120, 100.5)],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        const byMetric = new Map(reactions.map(r => [r.metric, r.value]));
        expect(byMetric.get('us10y')).toBeCloseTo(9, 9);
        expect(byMetric.get('dxy')).toBeCloseTo(0.5, 9);
    });

    it('하락은 음수로 나온다', () => {
        const series = {
            gold: [point(-15, 2000), point(60, 2000), point(120, 1970)],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expectOnly(reactions, 'gold', -1.5);
    });

    it('기준 가격이 0이면 %가 정의되지 않아 뺀다', () => {
        const series = {
            wti: [point(-15, 0), point(60, 1), point(120, 2)],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(reactions).toEqual([]);
    });

    it('기준 슬롯이 없는 지표는 뺀다', () => {
        const series = { vix: [point(60, 20), point(120, 24)] };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(reactions).toEqual([]);
    });

    it('입력 순서가 뒤섞여도 같은 값이다', () => {
        const ordered = [point(-15, 100), point(60, 100), point(120, 103)];
        const shuffled = [ordered[2], ordered[0], ordered[1]];

        const a = measureIssueReactions({
            market: 'us',
            series: { index_futures: ordered },
            anchor,
            now,
        });
        const b = measureIssueReactions({
            market: 'us',
            series: { index_futures: shuffled },
            anchor,
            now,
        });

        expect(b).toEqual(a);
    });

    it('시세가 슬롯보다 30분 넘게 낡은 슬롯은 닫힌 시장으로 보고 뺀다', () => {
        const stale = (minutes: number, price: number): ReactionPoint => ({
            slotAt: at(minutes),
            price,
            quoteAt: at(minutes - 31),
        });
        const series = {
            index_futures: [point(-15, 100), stale(60, 500), stale(120, 500)],
        };

        const { reactions, marketsClosed } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(reactions).toEqual([]);
        expect(marketsClosed).toBe(true);
    });

    it('시세 시각이 없는 슬롯은 신선한 것으로 읽는다', () => {
        const noQuoteAt = (minutes: number, price: number): ReactionPoint => ({
            slotAt: at(minutes),
            price,
            quoteAt: null,
        });
        const series = {
            index_futures: [
                noQuoteAt(-15, 100),
                noQuoteAt(60, 100),
                noQuoteAt(120, 103),
            ],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expectOnly(reactions, 'index_futures', 3);
    });

    it('지금보다 뒤 슬롯만 있는 지표는 열려 있는 시장으로 세지 않는다', () => {
        const series = {
            index_futures: [point(-15, 100), point(160, 200)],
        };

        const { reactions, marketsClosed } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(reactions).toEqual([]);
        expect(marketsClosed).toBe(true);
    });

    it('시세가 슬롯보다 정확히 30분 앞선 슬롯은 아직 신선하다', () => {
        const edge: ReactionPoint = {
            slotAt: at(120),
            price: 104,
            quoteAt: at(90),
        };
        const series = {
            index_futures: [point(-15, 100), point(60, 100), edge],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expectOnly(reactions, 'index_futures', 4);
    });

    it('보도 시각에 닫혀 있던 지표는 다시 열린 슬롯부터 60분을 잰다(주말 사건의 월요일 반응)', () => {
        // 보도 T0+60분, 시장은 T0+300분에 다시 열려 그 슬롯부터 +60분(T0+360)까지 잰다.
        const series = {
            index_futures: [
                point(-15, 100),
                point(300, 101),
                point(360, 103),
                point(375, 130),
            ],
        };

        const { reactions, marketsClosed } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now: at(400),
        });

        expectOnly(reactions, 'index_futures', 3);
        expect(marketsClosed).toBe(false);
    });

    it('보도 뒤 첫 슬롯이 정확히 30분 늦은 지표는 닫혔던 것으로 보지 않는다', () => {
        const series = {
            index_futures: [
                point(-15, 100),
                point(90, 100), // 보도 + 30분: 경계
                point(120, 102),
                point(150, 150),
            ],
        };

        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now: at(170),
        });

        expectOnly(reactions, 'index_futures', 2);
    });

    it('비트코인 말고 보도 뒤 데이터가 있는 시장이 없으면 marketsClosed다', () => {
        const series = {
            index_futures: [point(-15, 100)],
            btc: [point(-15, 100), point(60, 100), point(120, 106)],
        };

        const { reactions, marketsClosed } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(marketsClosed).toBe(true);
        expectOnly(reactions, 'btc', 6);
    });

    it('비트코인이 아닌 지표 하나라도 열려 있으면 marketsClosed가 아니다', () => {
        const series = {
            btc: [point(-15, 100), point(60, 100), point(120, 106)],
            dxy: [point(-15, 100), point(60, 100), point(120, 100.1)],
        };

        const { marketsClosed } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(marketsClosed).toBe(false);
    });

    it('아무 데이터가 없어도 던지지 않고 닫힌 시장으로 돌려준다', () => {
        expect(
            measureIssueReactions({ market: 'us', series: {}, anchor, now })
        ).toEqual({
            reactions: [],
            marketsClosed: true,
        });
    });
});

describe('measureIssueReactions: 한국 시장', () => {
    const anchor = at(60);
    const now = at(150);
    const series = {
        kospi: [point(-15, 100), point(60, 100), point(120, 98.5)],
        kosdaq: [point(-15, 100), point(60, 100), point(120, 97)],
        usdkrw: [point(-15, 100), point(60, 100), point(120, 100.8)],
        // 미국 S&P 500 선물은 한국 판정의 `index_futures`(코스피 200 선물)가 아니라 읽지 않는다.
        index_futures: [point(-15, 100), point(60, 100), point(120, 90)],
    };

    it('코스피·코스닥·원/달러를 읽고 미국 선물 값은 읽지 않는다', () => {
        const { reactions, marketsClosed } = measureIssueReactions({
            market: 'kr',
            series,
            anchor,
            now,
        });

        expect(reactions.map(r => r.metric)).toEqual([
            'kospi',
            'kosdaq',
            'usdkrw',
        ]);
        expect(reactions.find(r => r.metric === 'kospi')?.value).toBeCloseTo(
            -1.5,
            9
        );
        expect(marketsClosed).toBe(false);
    });

    it('미국 시장은 코스피·코스닥 시계열이 있어도 읽지 않는다', () => {
        const { reactions } = measureIssueReactions({
            market: 'us',
            series,
            anchor,
            now,
        });

        expect(reactions.map(r => r.metric)).toEqual([
            'index_futures',
            'usdkrw',
        ]);
    });

    it('한국 거래소가 닫혀 있으면(코스피·코스닥 보도 뒤 데이터 없음) 환율이 움직여도 닫힌 시장이다', () => {
        const { marketsClosed } = measureIssueReactions({
            market: 'kr',
            series: { usdkrw: series.usdkrw, dxy: series.usdkrw },
            anchor,
            now,
        });

        expect(marketsClosed).toBe(true);
    });

    it('한국 지수의 시세가 낡았으면(장 마감 뒤 마지막 체결가의 복사) 그 슬롯을 빼고 닫힌 시장이다', () => {
        const stale = (minutes: number, price: number): ReactionPoint => ({
            slotAt: at(minutes),
            price,
            quoteAt: at(minutes - 120),
        });

        const { marketsClosed, reactions } = measureIssueReactions({
            market: 'kr',
            series: {
                kospi: [point(-15, 100), stale(60, 100), stale(120, 100)],
            },
            anchor,
            now,
        });

        expect(marketsClosed).toBe(true);
        expect(reactions).toEqual([]);
    });

    describe('이전 슬롯이 없는 장 시작 갭', () => {
        const withChange = (
            minutes: number,
            price: number,
            changePct: number | null
        ): ReactionPoint => ({ ...point(minutes, price), changePct });

        it('보도 60분 전 이전 슬롯이 없으면 첫 슬롯의 전일 대비 등락률로 전일 종가를 역산해 기준으로 잰다', () => {
            // 전일 종가 100 → 시초 95(-5%) → 60분 뒤 90. 기준은 전일 종가라 -10%다.
            const { reactions, marketsClosed } = measureIssueReactions({
                market: 'kr',
                series: {
                    kospi: [
                        withChange(65, 95, -5),
                        withChange(90, 92, -8),
                        withChange(120, 90, -10),
                    ],
                },
                anchor,
                now,
            });

            expectOnly(reactions, 'kospi', -10);
            expect(marketsClosed).toBe(false);
        });

        it('이전 슬롯이 있으면 등락률이 있어도 그 슬롯을 기준으로 쓴다', () => {
            const { reactions } = measureIssueReactions({
                market: 'kr',
                series: {
                    kospi: [
                        withChange(-15, 98, 1),
                        withChange(65, 95, -5),
                        withChange(120, 90, -10),
                    ],
                },
                anchor,
                now,
            });

            expectOnly(reactions, 'kospi', (90 / 98 - 1) * 100);
        });

        it('이전 슬롯도 전일 대비 등락률도 없으면 반응이 없다(후보로 남는다)', () => {
            const { reactions } = measureIssueReactions({
                market: 'kr',
                series: {
                    kospi: [withChange(65, 95, null), point(120, 90)],
                },
                anchor,
                now,
            });

            expect(reactions).toEqual([]);
        });

        it('가장 이른 슬롯의 등락률이 없으면 더 늦은 슬롯의 등락률로 기준을 만들지 않는다', () => {
            const { reactions } = measureIssueReactions({
                market: 'kr',
                series: {
                    kospi: [
                        withChange(65, 95, null),
                        withChange(90, 92, -8),
                        withChange(120, 90, -10),
                    ],
                },
                anchor,
                now,
            });

            expect(reactions).toEqual([]);
        });

        it('첫 슬롯의 전일 대비 등락률이 -100%면 전일 종가를 역산할 수 없어 기준이 없다', () => {
            const { reactions } = measureIssueReactions({
                market: 'kr',
                series: {
                    kospi: [withChange(65, 95, -100), point(120, 90)],
                },
                anchor,
                now,
            });

            expect(reactions).toEqual([]);
        });

        it('슬롯이 아예 없으면 반응이 없고 닫힌 시장이다', () => {
            const { reactions, marketsClosed } = measureIssueReactions({
                market: 'kr',
                series: { kospi: [], kosdaq: [] },
                anchor,
                now,
            });

            expect(reactions).toEqual([]);
            expect(marketsClosed).toBe(true);
        });

        it('미국 시장은 등락률로 기준을 만들지 않는다', () => {
            const { reactions } = measureIssueReactions({
                market: 'us',
                series: {
                    index_futures: [
                        withChange(65, 95, -5),
                        withChange(120, 90, -10),
                    ],
                },
                anchor,
                now,
            });

            expect(reactions).toEqual([]);
        });
    });
});

describe('measureIssueReactions: 연속 선물의 월물 교체', () => {
    const series = (endChangePct: number) => ({
        index_futures: [
            { ...point(-15, 100), changePct: 0.1 },
            { ...point(60, 100), changePct: 0.1 },
            { ...point(75, 102), changePct: endChangePct },
            { ...point(120, 102), changePct: endChangePct },
        ],
    });
    const measure = (endChangePct: number) =>
        measureIssueReactions({
            market: 'us',
            series: series(endChangePct),
            anchor: at(60),
            now: at(150),
        });

    it('구간 안에서 월물이 바뀐 지표는 반응을 내지 않지만 시장은 열려 있다', () => {
        expect(measure(0.1)).toEqual({ reactions: [], marketsClosed: false });
    });

    it('같은 월물의 움직임이면 그대로 잰다', () => {
        expectOnly(measure(2.1).reactions, 'index_futures', 2);
    });
});
