import {
    repos,
    world,
} from '@/features/agent-tools/server/__tests__/golden/boundary';
import { WATCH_ROWS } from '@/features/agent-tools/server/__tests__/golden/cases/accountCases';
import {
    CLOCKS,
    listCrypto,
    listKrStock,
    listSecondKrStock,
    listSecondUsStock,
    listThirdUsStock,
    listUsStock,
    SYMBOLS,
    type GoldenCase,
} from '@/features/agent-tools/server/__tests__/golden/goldenCase';

/**
 * `scan_symbols` — 실제 core 지표·신호·추세가 합성 일봉 위에서 돌고, 종목당 한 줄과 순위 기준 헤더가 고정된다.
 * 묶음이 크립토 상위·인기 종목인 사례는 합성 시장에 그 심볼들이 없어(실제 상장 종목과 겹치지 않는 이름만 쓴다) 넣지 않았다.
 * 그 두 묶음의 목록은 `scanUniverse.test.ts`가, 정렬·줄 모양은 `scanRows.test.ts`가 고정한다.
 */
const listUniverse = (): void => {
    listUsStock();
    listSecondUsStock();
    listThirdUsStock();
    listKrStock();
    listSecondKrStock();
};

export const scanSymbolsCases: GoldenCase[] = [
    {
        tool: 'scan_symbols',
        name: 'custom-three-us-one-unknown-sorted-by-signals',
        now: CLOCKS.usClosed,
        args: {
            universe: 'custom',
            symbols: [SYMBOLS.us, SYMBOLS.us2, SYMBOLS.us3, 'NOPEQ'],
            timeframe: '1Day',
            sortBy: 'signals',
        },
        arrange: listUniverse,
    },
    {
        tool: 'scan_symbols',
        name: 'custom-kr-stale-and-failing-symbol-open-session',
        now: CLOCKS.krSession,
        args: {
            universe: 'custom',
            symbols: [SYMBOLS.kr, SYMBOLS.kr2, SYMBOLS.us2, SYMBOLS.us3],
            timeframe: '1Day',
            sortBy: 'volume_ratio',
        },
        arrange: () => {
            listUniverse();
            listKrStock({ lastDate: '2026-09-30' });
            world.failing.add(SYMBOLS.us3);
        },
    },
    {
        tool: 'scan_symbols',
        name: 'watchlist-member-mixed-markets-by-rsi',
        now: CLOCKS.weekend,
        args: { universe: 'watchlist', timeframe: '1Day', sortBy: 'rsi' },
        arrange: () => {
            listUniverse();
            listCrypto();
            repos.watchlist.methods.findByUser.mockResolvedValue(WATCH_ROWS);
        },
    },
    {
        tool: 'scan_symbols',
        name: 'watchlist-guest-login-required',
        now: CLOCKS.weekend,
        caller: 'guest',
        args: { universe: 'watchlist', timeframe: '1Day' },
    },
    {
        tool: 'scan_symbols',
        name: 'custom-hourly-default-sort-crypto-sunday',
        now: CLOCKS.crypto,
        args: {
            universe: 'custom',
            symbols: [SYMBOLS.crypto, SYMBOLS.crypto.toLowerCase()],
            timeframe: '1Hour',
        },
        arrange: listCrypto,
    },
    {
        tool: 'scan_symbols',
        name: 'invalid-args-custom-without-symbols',
        now: CLOCKS.usOpen,
        args: { universe: 'custom', timeframe: '1Day' },
    },
];
