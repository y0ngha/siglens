import { CRYPTO_TRACKED_SYMBOLS } from '@/shared/config/dashboard-tickers-crypto';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';

/** `scan_symbols`가 받는 종목 묶음. */
export const SCAN_UNIVERSES = [
    'crypto_tracked',
    'popular',
    'watchlist',
    'custom',
] as const;
export type ScanUniverse = (typeof SCAN_UNIVERSES)[number];

export function isScanUniverse(value: unknown): value is ScanUniverse {
    return SCAN_UNIVERSES.some(universe => universe === value);
}

/** `custom` 묶음이 받는 종목 수 상한. 넘는 항목은 앞에서부터 이 수만큼만 읽는다. */
export const SCAN_CUSTOM_MAX = 30;

/**
 * `popular` 묶음의 크기. `POPULAR_TICKERS`는 인기 순서로 선언된 수백 개 목록이라(메가캡·지수 → 반도체·AI → …) 앞쪽
 * 일부만 쓴다. 스캔 1회가 종목당 봉 읽기 1회라 호출 수가 곧 이 값이고, 시간 상한(`scanSymbols`의 전체 시간 예산)
 * 안에 끝나는 크기여야 한다.
 */
export const SCAN_POPULAR_COUNT = 40;

/** `watchlist` 묶음이 읽는 종목 수 상한. 관심종목이 더 많으면 최근에 담은 순서로 이만큼만 읽는다. */
export const SCAN_WATCHLIST_MAX = 50;

/** 한 번의 스캔이 읽는 종목 수의 절대 상한(어느 묶음이든). */
export const SCAN_MAX_SYMBOLS = 50;

/** 고정 묶음(`crypto_tracked`·`popular`)의 심볼. 회원·인자에 따라 정해지는 묶음은 `null`이다. */
export function fixedUniverseSymbols(
    universe: ScanUniverse
): readonly string[] | null {
    switch (universe) {
        case 'crypto_tracked':
            return CRYPTO_TRACKED_SYMBOLS;
        case 'popular':
            return POPULAR_TICKERS.slice(0, SCAN_POPULAR_COUNT);
        case 'watchlist':
        case 'custom':
            return null;
        default: {
            const exhausted: never = universe;
            return exhausted;
        }
    }
}

/** 직접 지정한 목록 정리 결과. `ignored`는 상한(`SCAN_CUSTOM_MAX`) 때문에 읽지 않은 항목 수다. */
export interface CustomSymbols {
    symbols: string[];
    ignored: number;
}

/**
 * 모델이 넘긴 `symbols`를 읽을 목록으로 만든다: 문자열만, 공백을 걷고 대문자로, 중복은 먼저 나온 것만, 앞에서부터
 * {@link SCAN_CUSTOM_MAX}개. 형태 검증(`isAdmissibleSymbolShape`)은 실행기가 이미 했다.
 */
export function normalizeCustomSymbols(raw: unknown): CustomSymbols {
    const unique = [
        ...new Set(
            (Array.isArray(raw) ? raw : [])
                .filter((s): s is string => typeof s === 'string')
                .map(s => s.trim().toUpperCase())
                .filter(s => s !== '')
        ),
    ];
    return {
        symbols: unique.slice(0, SCAN_CUSTOM_MAX),
        ignored: Math.max(unique.length - SCAN_CUSTOM_MAX, 0),
    };
}
