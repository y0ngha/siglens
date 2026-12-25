import { describe, expect, it } from 'vitest';
import type { NaverIndexClose } from '@/shared/api/naver/naverIndexMarket';
import { krOfficialCloseOf } from '../lib/krOfficialIndex';

/** 2026-12-15(화) 15:30 KST. */
const CLOSE_AT_MS = Date.parse('2026-12-15T06:30:00Z');
const PROVIDER = { price: 5262.37, changePct: 0.75 };

const naver = (over: Partial<NaverIndexClose> = {}): NaverIndexClose => ({
    market: 'KOSPI',
    price: 5246.43,
    changePct: 0.44,
    tradedAt: '2026-12-15T11:15:00.000Z',
    ...over,
});

const judge = (value: NaverIndexClose | null | undefined) =>
    krOfficialCloseOf({
        provider: PROVIDER,
        naver: value,
        closeAtMs: CLOSE_AT_MS,
    });

describe('krOfficialCloseOf', () => {
    it('그 세션의 종가면 네이버의 가격·등락률·시각을 낸다', () => {
        expect(judge(naver())).toEqual({
            status: 'official',
            price: 5246.43,
            changePct: 0.44,
            tradedAt: '2026-12-15T11:15:00.000Z',
        });
    });

    it.each([
        ['null', null],
        ['undefined', undefined],
    ])('네이버 값이 %s이면 확인하지 못한 것이다', (_label, value) => {
        expect(judge(value)).toEqual({ status: 'unconfirmed' });
    });

    it.each([
        ['2026-12-15T06:29:59.999Z', 'unconfirmed'],
        ['2026-12-15T06:30:00.000Z', 'official'],
    ])('값의 시각이 %s이면 %s다(마감 시각부터)', (tradedAt, status) => {
        expect(judge(naver({ tradedAt })).status).toBe(status);
    });

    it.each([
        // KST로 같은 날의 마지막 순간과 다음 날의 첫 순간.
        ['2026-12-15T14:59:59.000Z', 'official'],
        ['2026-12-15T15:00:00.000Z', 'unconfirmed'],
        ['2026-12-16T00:00:00.000Z', 'unconfirmed'],
    ])('값의 시각이 %s이면 %s다(KST 세션 날짜)', (tradedAt, status) => {
        expect(judge(naver({ tradedAt })).status).toBe(status);
    });

    it('시각이 읽히지 않으면 확인하지 못한 것이다', () => {
        expect(judge(naver({ tradedAt: 'soon' }))).toEqual({
            status: 'unconfirmed',
        });
    });

    it.each([
        [1.0099, 'official'],
        [1.0101, 'mismatch'],
        [0.9901, 'official'],
        [0.9899, 'mismatch'],
    ])('네이버 가격이 공급자의 %s배면 %s다', (ratio, status) => {
        expect(judge(naver({ price: PROVIDER.price * ratio })).status).toBe(
            status
        );
    });
});
