import { describe, expect, it } from 'vitest';
import {
    KR_FIXTURE_PROVISIONAL_EARNING,
    KR_FIXTURE_PROVISIONAL_LOSS,
} from '@/entities/kr-earnings/__tests__/fixtures/provisionalEarnings';
import {
    MarketArticleRowError,
    parseKrCloseSnapshot,
    parseKrPreopenSnapshot,
} from '../lib/parseArticleJson';
import {
    KR_FIXTURE_ECONOMIC_ROW,
    KR_FIXTURE_FX,
    KR_FIXTURE_US_OVERNIGHT,
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from './fixtures/krSnapshots';

const SLUG = '2026-12-11';

/** 배열은 plain record가 아니다. 필드를 모두 실은 배열도 행으로 받으면 안 된다. */
const asArray = (fields: object): unknown => Object.assign([], fields);

const closeBase = (): Record<string, unknown> => ({
    ...buildKrCloseSnapshot(),
});
const preopenBase = (): Record<string, unknown> => ({
    ...buildKrPreopenSnapshot(),
});

const QUOTE_ROW = KR_FIXTURE_FX[0];

describe('parseKrCloseSnapshot: 행 모양 검사', () => {
    const reject = (data: unknown) =>
        expect(() => parseKrCloseSnapshot(data, SLUG)).toThrow(
            MarketArticleRowError
        );

    it.each([
        ['null 행', null],
        ['필드를 모두 실은 배열 행', asArray(QUOTE_ROW)],
        ['심볼이 문자열이 아니다', { ...QUOTE_ROW, symbol: 1 }],
        ['시각이 숫자다', { ...QUOTE_ROW, asOf: 1 }],
        ['시각이 없다(undefined)', { ...QUOTE_ROW, asOf: undefined }],
    ])('시세 행: %s', (_label, row) => {
        reject({ ...closeBase(), indices: [row] });
    });

    it('시각이 null인 시세 행은 받는다', () => {
        const data = {
            ...closeBase(),
            indices: [{ ...QUOTE_ROW, asOf: null }],
        };

        expect(parseKrCloseSnapshot(data, SLUG)).toBe(data);
    });

    it.each([
        ['null 행', null],
        ['필드를 모두 실은 배열 행', asArray(KR_FIXTURE_ECONOMIC_ROW)],
        ['날짜가 문자열이 아니다', { ...KR_FIXTURE_ECONOMIC_ROW, date: 1 }],
        ['이벤트가 문자열이 아니다', { ...KR_FIXTURE_ECONOMIC_ROW, event: 1 }],
        [
            '한글 이름이 문자열이 아니다',
            { ...KR_FIXTURE_ECONOMIC_ROW, nameKo: 1 },
        ],
        ['중요도가 문자열이 아니다', { ...KR_FIXTURE_ECONOMIC_ROW, impact: 1 }],
    ])('발표된 지표 행: %s', (_label, row) => {
        reject({ ...closeBase(), releasedToday: [row] });
    });

    it.each([
        ['undefined', undefined],
        ['필드를 모두 실은 배열', asArray(KR_FIXTURE_US_OVERNIGHT)],
        [
            '세션 날짜가 문자열이 아니다',
            { ...KR_FIXTURE_US_OVERNIGHT, sessionDate: 1 },
        ],
        ['제목이 문자열이 아니다', { ...KR_FIXTURE_US_OVERNIGHT, title: 1 }],
        ['경로가 숫자다', { ...KR_FIXTURE_US_OVERNIGHT, path: 1 }],
        [
            '경로가 없다(undefined)',
            { ...KR_FIXTURE_US_OVERNIGHT, path: undefined },
        ],
    ])('간밤 미국 장: %s', (_label, overnight) => {
        reject({ ...closeBase(), usOvernight: overnight });
    });

    it('미국 글 없이 시세로 만든 간밤 미국 장(경로 null)은 받는다', () => {
        const data = {
            ...closeBase(),
            usOvernight: { ...KR_FIXTURE_US_OVERNIGHT, path: null },
        };

        expect(parseKrCloseSnapshot(data, SLUG)).toBe(data);
    });

    it('순매수 행의 세션 날짜가 문자열이 아니면 던진다', () => {
        reject({
            ...closeBase(),
            investorFlows: [
                {
                    market: 'kospi',
                    sessionDate: 1,
                    foreignNet: 1,
                    institutionNet: 2,
                    individualNet: 3,
                },
            ],
        });
    });

    it.each([
        ['시장이 kr이 아니다', { market: 'us' }],
        ['종류가 close가 아니다', { kind: 'preopen' }],
        ['세션 날짜가 문자열이 아니다', { sessionDate: 1 }],
        ['스키마 버전이 1이 아니다', { schemaVersion: 2 }],
    ])('최상위: %s', (_label, patch) => {
        reject({ ...closeBase(), ...patch });
    });

    it.each([
        ['null', null],
        ['필드를 모두 실은 배열', asArray(closeBase())],
    ])('스냅샷 자체가 %s이면 던진다', (_label, data) => {
        reject(data);
    });
});

describe('parseKrPreopenSnapshot: 행 모양 검사', () => {
    const reject = (data: unknown) =>
        expect(() => parseKrPreopenSnapshot(data, SLUG)).toThrow(
            MarketArticleRowError
        );

    it('올바른 스냅샷은 그대로 돌려준다', () => {
        const data = preopenBase();

        expect(parseKrPreopenSnapshot(data, SLUG)).toBe(data);
    });

    it.each([
        ['시장이 kr이 아니다', { market: 'us' }],
        ['종류가 preopen이 아니다', { kind: 'close' }],
        ['세션 날짜가 문자열이 아니다', { sessionDate: 1 }],
        ['스키마 버전이 1이 아니다', { schemaVersion: 2 }],
    ])('최상위: %s', (_label, patch) => {
        reject({ ...preopenBase(), ...patch });
    });

    it.each([
        ['null', null],
        ['필드를 모두 실은 배열', asArray(preopenBase())],
    ])('스냅샷 자체가 %s이면 던진다', (_label, data) => {
        reject(data);
    });
});

describe('한국 스냅샷: 잠정 실적 모양 검사', () => {
    const EARNING = KR_FIXTURE_PROVISIONAL_EARNING;
    const FIGURE = EARNING.revenue;

    it.each([
        ['마감', closeBase, parseKrCloseSnapshot],
        ['개장 전', preopenBase, parseKrPreopenSnapshot],
    ] as const)(
        '%s: 올바른 잠정 실적은 그대로 받는다',
        (_label, base, parse) => {
            const data = {
                ...base(),
                provisionalEarnings: [
                    { ...EARNING, sessionChangePct: 2.1 },
                    KR_FIXTURE_PROVISIONAL_LOSS,
                ],
            };

            expect(parse(data, SLUG)).toBe(data);
        }
    );

    it.each([
        ['빈 배열', []],
        ['배열이 아니다', EARNING],
        ['null 행', [null]],
        ['필드를 모두 실은 배열 행', [asArray(EARNING)]],
        ['심볼이 문자열이 아니다', [{ ...EARNING, symbol: 1 }]],
        ['종목명이 비었다', [{ ...EARNING, nameKo: '' }]],
        ['종목명이 문자열이 아니다', [{ ...EARNING, nameKo: 1 }]],
        ['접수번호가 문자열이 아니다', [{ ...EARNING, rceptNo: 1 }]],
        ['접수일이 문자열이 아니다', [{ ...EARNING, rceptDate: 1 }]],
        ['기준이 모르는 값이다', [{ ...EARNING, basis: 'group' }]],
        ['기간이 숫자다', [{ ...EARNING, periodLabel: 4 }]],
        ['기간이 없다(undefined)', [{ ...EARNING, periodLabel: undefined }]],
        ['매출이 배열이다', [{ ...EARNING, revenue: asArray(FIGURE ?? {}) }]],
        [
            '영업이익 금액이 문자열이다',
            [{ ...EARNING, operatingIncome: { ...FIGURE, value: '1' } }],
        ],
        [
            '순이익 증감률이 문자열이다',
            [{ ...EARNING, netIncome: { ...FIGURE, yoyPct: '1' } }],
        ],
        [
            '증감 말이 모르는 값이다',
            [{ ...EARNING, revenue: { ...FIGURE, yoyTurn: 'surprise' } }],
        ],
        [
            '증감 말이 문자열이 아니다',
            [{ ...EARNING, revenue: { ...FIGURE, yoyTurn: 1 } }],
        ],
        ['등락률이 무한대다', [{ ...EARNING, sessionChangePct: Infinity }]],
        ['등락률이 null이다', [{ ...EARNING, sessionChangePct: null }]],
    ])('%s이면 던진다', (_label, provisionalEarnings) => {
        for (const [base, parse] of [
            [closeBase, parseKrCloseSnapshot],
            [preopenBase, parseKrPreopenSnapshot],
        ] as const) {
            expect(() =>
                parse({ ...base(), provisionalEarnings }, SLUG)
            ).toThrow(MarketArticleRowError);
        }
    });
});
