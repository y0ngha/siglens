import { describe, expect, it } from 'vitest';
import {
    MarketArticleRowError,
    parseKrCloseSnapshot,
    parseKrPreopenSnapshot,
    parsePreopenSnapshot,
    parseSnapshot,
} from '../lib/parseArticleJson';
import {
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from './fixtures/krSnapshots';
import { buildUsCloseSnapshotV3 } from './fixtures/usCloseSnapshot';
import { buildUsPreopenSnapshot } from './fixtures/usPreopenSnapshot';

const SLUG = '2026-12-10';

const VIX_9D = {
    symbol: '^VIX9D',
    nameKo: 'VIX 9일물',
    price: 15.8,
    changePct: -2.1,
    asOf: '2026-12-10T21:15:00.000Z',
};

describe('옵션 만기 표시 검사', () => {
    it.each(['monthly', 'quarterly'])(
        '미국 마감 다음 세션 %s는 읽힌다',
        kind => {
            const base = buildUsCloseSnapshotV3();
            const data = {
                ...base,
                nextSession: { ...base.nextSession, optionExpiry: kind },
            };

            expect(parseSnapshot(data, SLUG)).toBe(data);
        }
    );

    it('미국 마감 다음 세션 만기가 주간물(weekly)이면 던진다', () => {
        const base = buildUsCloseSnapshotV3();
        const data = {
            ...base,
            nextSession: { ...base.nextSession, optionExpiry: 'weekly' },
        };

        expect(() => parseSnapshot(data, SLUG)).toThrow(MarketArticleRowError);
    });

    it('미국 장 전 오늘 일정의 만기는 월물·분기만 받는다', () => {
        const base = buildUsPreopenSnapshot();
        const ok = {
            ...base,
            today: { ...base.today, optionExpiry: 'monthly' },
        };
        const bad = { ...base, today: { ...base.today, optionExpiry: 1 } };

        expect(parsePreopenSnapshot(ok, SLUG)).toBe(ok);
        expect(() => parsePreopenSnapshot(bad, SLUG)).toThrow(
            MarketArticleRowError
        );
    });

    it('한국 마감 다음 세션과 장 전 오늘 일정의 만기도 같은 규칙으로 본다', () => {
        const close = buildKrCloseSnapshot();
        const preopen = buildKrPreopenSnapshot();
        const okClose = {
            ...close,
            nextSession: { ...close.nextSession, optionExpiry: 'quarterly' },
        };
        const badPreopen = {
            ...preopen,
            today: { ...preopen.today, optionExpiry: 'weekly' },
        };

        expect(parseKrCloseSnapshot(okClose, SLUG)).toBe(okClose);
        expect(() => parseKrPreopenSnapshot(badPreopen, SLUG)).toThrow(
            MarketArticleRowError
        );
    });
});

describe('VIX 기간구조 검사', () => {
    it('없거나 모양이 맞는 줄이면 읽힌다', () => {
        const withTerm = buildUsCloseSnapshotV3({ volatilityTerm: [VIX_9D] });

        expect(parseSnapshot(buildUsCloseSnapshotV3(), SLUG)).toBeTruthy();
        expect(parseSnapshot(withTerm, SLUG)).toBe(withTerm);
    });

    it.each([
        ['배열이 아니다', { symbol: '^VIX9D' }],
        ['가격이 숫자가 아니다', [{ ...VIX_9D, price: '15.8' }]],
        ['등락률이 NaN이다', [{ ...VIX_9D, changePct: Number.NaN }]],
        ['null 행', [null]],
    ])('%s면 던진다', (_label, volatilityTerm) => {
        const data = { ...buildUsCloseSnapshotV3(), volatilityTerm };

        expect(() => parseSnapshot(data, SLUG)).toThrow(MarketArticleRowError);
    });
});
