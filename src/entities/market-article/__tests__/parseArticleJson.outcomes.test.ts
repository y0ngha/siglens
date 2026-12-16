import { describe, expect, it } from 'vitest';
import {
    MarketArticleRowError,
    parseKrCloseSnapshot,
    parsePreopenSnapshot,
    parseSnapshot,
} from '../lib/parseArticleJson';
import { buildKrCloseSnapshot } from './fixtures/krSnapshots';

const SLUG = '2026-12-09';

const OUTCOME = {
    symbol: 'ORCL',
    nameKo: '오라클',
    timing: 'amc',
    epsActual: 1.2,
    epsEstimated: 1.1,
    revenueActual: 1,
    revenueEstimated: null,
    reaction: { session: 'after-hours', changePct: 2 },
};
const REMARK = {
    speaker: '월러',
    role: '연준 인사',
    event: null,
    items: [{ summary: '요약', outlet: 'Reuters', sourceId: 'news-1' }],
};

const REMARK_ITEM = { summary: '요약', outlet: 'Reuters', sourceId: 'news-1' };

const usClose = (extra: Record<string, unknown> = {}) => ({
    schemaVersion: 3,
    market: 'us',
    kind: 'close',
    sessionDate: SLUG,
    indices: [],
    sectors: [],
    assets: [],
    releasedToday: [],
    news: [],
    missing: [],
    nextSession: {},
    expectations: null,
    ...extra,
});

describe('스냅샷의 선택 필드(실적 결과·발언)', () => {
    it('옛 행(필드 없음)은 그대로 읽힌다', () => {
        const data = usClose();

        expect(parseSnapshot(data, SLUG)).toBe(data);
    });

    it('올바른 실적·발언은 읽힌다', () => {
        const data = usClose({ todayEarnings: [OUTCOME], remarks: [REMARK] });

        expect(parseSnapshot(data, SLUG)).toBe(data);
    });

    it('정규장 반응과 시간외 반응, 기사 발행 시각이 함께 있어도 읽힌다', () => {
        const data = usClose({
            todayEarnings: [
                {
                    ...OUTCOME,
                    reaction: { session: 'regular', changePct: 0.4 },
                    afterHoursReaction: {
                        session: 'after-hours',
                        changePct: -3,
                    },
                },
            ],
            remarks: [
                {
                    ...REMARK,
                    items: [
                        {
                            ...REMARK.items[0],
                            publishedAt: '2026-12-09T15:00:00.000Z',
                        },
                    ],
                },
            ],
        });

        expect(parseSnapshot(data, SLUG)).toBe(data);
    });

    it.each([
        ['빈 실적 배열', { todayEarnings: [] }],
        [
            '반응 세션이 틀림',
            {
                todayEarnings: [
                    { ...OUTCOME, reaction: { session: 'x', changePct: 1 } },
                ],
            },
        ],
        ['발표 시점이 틀림', { todayEarnings: [{ ...OUTCOME, timing: 'x' }] }],
        [
            '전 거래일 표시가 true가 아님',
            { todayEarnings: [{ ...OUTCOME, reportedPriorDay: false }] },
        ],
        [
            '시간외 반응 모양이 틀림',
            {
                todayEarnings: [
                    {
                        ...OUTCOME,
                        afterHoursReaction: { session: 'x', changePct: 1 },
                    },
                ],
            },
        ],
        [
            '발행 시각이 글자가 아님',
            {
                remarks: [
                    {
                        ...REMARK,
                        items: [{ ...REMARK.items[0], publishedAt: 1 }],
                    },
                ],
            },
        ],
        ['객체가 아닌 실적 항목', { todayEarnings: [null] }],
        [
            '종목 코드가 글자가 아님',
            { todayEarnings: [{ ...OUTCOME, symbol: 1 }] },
        ],
        [
            '한국어 이름이 글자가 아님',
            { todayEarnings: [{ ...OUTCOME, nameKo: 1 }] },
        ],
        ['객체가 아닌 발언', { remarks: [null] }],
        ['화자가 글자가 아님', { remarks: [{ ...REMARK, speaker: 1 }] }],
        ['직함이 글자가 아님', { remarks: [{ ...REMARK, role: 1 }] }],
        [
            '일정 이름이 글자도 null도 아님',
            { remarks: [{ ...REMARK, event: 1 }] },
        ],
        ['객체가 아닌 기사 항목', { remarks: [{ ...REMARK, items: [null] }] }],
        [
            '요약이 글자가 아님',
            {
                remarks: [
                    { ...REMARK, items: [{ ...REMARK_ITEM, summary: 1 }] },
                ],
            },
        ],
        [
            '요약이 빈 글자',
            {
                remarks: [
                    { ...REMARK, items: [{ ...REMARK_ITEM, summary: '' }] },
                ],
            },
        ],
        [
            '매체가 글자가 아님',
            {
                remarks: [
                    { ...REMARK, items: [{ ...REMARK_ITEM, outlet: 1 }] },
                ],
            },
        ],
        [
            '매체가 빈 글자',
            {
                remarks: [
                    { ...REMARK, items: [{ ...REMARK_ITEM, outlet: '' }] },
                ],
            },
        ],
        [
            'sourceId가 글자가 아님',
            {
                remarks: [
                    { ...REMARK, items: [{ ...REMARK_ITEM, sourceId: 1 }] },
                ],
            },
        ],
        ['빈 발언 배열', { remarks: [] }],
        ['기사 없는 인물', { remarks: [{ ...REMARK, items: [] }] }],
        [
            'sourceId 빈 글자',
            {
                remarks: [
                    {
                        ...REMARK,
                        items: [{ summary: 'a', outlet: 'b', sourceId: '' }],
                    },
                ],
            },
        ],
    ])('모양이 틀리면 던진다: %s', (_label, extra) => {
        expect(() => parseSnapshot(usClose(extra), SLUG)).toThrow(
            MarketArticleRowError
        );
    });

    it('장 시작 전 반응(pre-market)과 장 전 발표(bmo)도 올바른 값이다', () => {
        const data = usClose({
            todayEarnings: [
                {
                    ...OUTCOME,
                    timing: 'bmo',
                    reaction: { session: 'pre-market', changePct: 1.5 },
                },
                { ...OUTCOME, timing: null, reaction: null },
            ],
            remarks: [{ ...REMARK, event: '연준 이사 연설' }],
        });

        expect(parseSnapshot(data, SLUG)).toBe(data);
    });

    it('전 거래일 장후 발표 표시(reportedPriorDay: true)도 읽힌다', () => {
        const data = usClose({
            todayEarnings: [
                {
                    ...OUTCOME,
                    reportedPriorDay: true,
                    reaction: { session: 'regular', changePct: -4 },
                },
            ],
        });

        expect(parseSnapshot(data, SLUG)).toBe(data);
    });

    it('v3가 아닌 옛 글은 이 선택 필드를 검사하지 않는다', () => {
        const data = usClose({
            schemaVersion: 2,
            todayEarnings: [],
            remarks: [],
        });

        expect(parseSnapshot(data, SLUG)).toBe(data);
    });

    it('한국 마감 글의 발언도 검사한다', () => {
        const ok = { ...buildKrCloseSnapshot(), remarks: [REMARK] };
        const bad = { ...buildKrCloseSnapshot(), remarks: [{ speaker: 1 }] };

        expect(parseKrCloseSnapshot(ok, SLUG)).toBe(ok);
        expect(() => parseKrCloseSnapshot(bad, SLUG)).toThrow(
            MarketArticleRowError
        );
    });

    it('장 시작 전 글의 밤사이 실적은 모양이 틀리면 던진다', () => {
        const preopen = {
            schemaVersion: 1,
            market: 'us',
            kind: 'preopen',
            sessionDate: SLUG,
            futures: [],
            today: { date: SLUG, economic: [], earnings: [], exDividends: [] },
            previousClose: null,
            expectations: null,
            news: [],
            missing: [],
        };

        expect(
            parsePreopenSnapshot(
                { ...preopen, overnightEarnings: [OUTCOME] },
                SLUG
            )
        ).toBeDefined();
        expect(() =>
            parsePreopenSnapshot({ ...preopen, overnightEarnings: [{}] }, SLUG)
        ).toThrow(MarketArticleRowError);
    });
});
