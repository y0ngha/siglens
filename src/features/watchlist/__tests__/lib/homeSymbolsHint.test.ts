// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    HOME_SYMBOLS_ATTRIBUTE,
    HOME_SYMBOLS_HINT_SCRIPT,
} from '@/features/watchlist/lib/homeSymbolsHint';
import {
    LOCAL_STORAGE_RECENT_SYMBOLS_KEY,
    LOCAL_STORAGE_WATCHLIST_KEY,
} from '@/shared/lib/storageKeys';

/** 인라인 스크립트는 HTML에 문자열로 실린다 — 실제로 실행해서 표식이 섰는지 본다. */
function runScript(): boolean {
    new Function(HOME_SYMBOLS_HINT_SCRIPT)();
    return document.documentElement.hasAttribute(HOME_SYMBOLS_ATTRIBUTE);
}

const ENTRY = JSON.stringify([{ symbol: 'AAPL', label: '애플', viewedAt: 1 }]);

afterEach(() => {
    document.documentElement.removeAttribute(HOME_SYMBOLS_ATTRIBUTE);
    localStorage.clear();
    vi.restoreAllMocks();
});

describe('HOME_SYMBOLS_HINT_SCRIPT', () => {
    it('두 키가 모두 없으면 표식을 찍지 않는다(처음 온 사람의 배치)', () => {
        expect(runScript()).toBe(false);
    });

    it('최근 본 종목만 있어도 표식을 찍는다', () => {
        localStorage.setItem(LOCAL_STORAGE_RECENT_SYMBOLS_KEY, ENTRY);
        expect(runScript()).toBe(true);
    });

    it('관심종목만 있어도 표식을 찍는다', () => {
        localStorage.setItem(LOCAL_STORAGE_WATCHLIST_KEY, ENTRY);
        expect(runScript()).toBe(true);
    });

    it('빈 배열이나 배열이 아닌 값은 비어 있는 것으로 본다', () => {
        localStorage.setItem(LOCAL_STORAGE_WATCHLIST_KEY, '[]');
        localStorage.setItem(
            LOCAL_STORAGE_RECENT_SYMBOLS_KEY,
            '{"symbol":"AAPL"}'
        );
        expect(runScript()).toBe(false);
    });

    it('한 키의 값이 깨져 있어도 다른 키로 판정한다', () => {
        localStorage.setItem(LOCAL_STORAGE_WATCHLIST_KEY, '{not json');
        localStorage.setItem(LOCAL_STORAGE_RECENT_SYMBOLS_KEY, ENTRY);
        expect(runScript()).toBe(true);
    });

    it('저장소 접근이 막혀도 페이지를 깨지 않고 표식을 찍지 않는다', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('SecurityError');
        });
        expect(() => runScript()).not.toThrow();
        expect(
            document.documentElement.hasAttribute(HOME_SYMBOLS_ATTRIBUTE)
        ).toBe(false);
    });

    it('저장된 값을 바꾸거나 새 항목을 만들지 않는다', () => {
        localStorage.setItem(LOCAL_STORAGE_RECENT_SYMBOLS_KEY, ENTRY);
        runScript();
        expect(localStorage.length).toBe(1);
        expect(localStorage.getItem(LOCAL_STORAGE_RECENT_SYMBOLS_KEY)).toBe(
            ENTRY
        );
    });
});
