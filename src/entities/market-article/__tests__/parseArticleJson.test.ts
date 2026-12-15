import { describe, expect, it } from 'vitest';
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
