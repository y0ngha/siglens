vi.mock('server-only', () => ({}));

import { describe, expect, it, vi } from 'vitest';
import { toolMarketOf } from '@/features/agent-tools/server/toolMarket';
import type { AssetInfo } from '@/shared/lib/types';

const found = (
    symbol: string,
    marketProfile?: AssetInfo['marketProfile']
): { asset: AssetInfo; lookupFailed: false } => ({
    asset: {
        symbol,
        name: symbol,
        ...(marketProfile === undefined ? {} : { marketProfile }),
    },
    lookupFailed: false,
});
const NONE = { asset: null, lookupFailed: false };
const FAILED = { asset: null, lookupFailed: true };

describe('toolMarketOf', () => {
    it.each([
        ['AAPL', found('AAPL'), 'us-equity'],
        ['BTCUSD', found('BTCUSD', 'crypto'), 'crypto'],
        ['005930.KS', found('005930.KS', 'kr-equity'), 'kr-equity'],
    ] as const)(
        '%s: 찾은 자산의 시장으로 확정한다',
        (symbol, lookup, profile) => {
            expect(toolMarketOf(symbol, lookup)).toEqual({
                profile,
                isUnconfirmed: false,
            });
        }
    );

    it('조회가 실패했고 한국 종목 모양이 아니면 시장을 정하지 않는다', () => {
        expect(toolMarketOf('BTCUSD', FAILED)).toBeNull();
    });

    it('조회는 성공했는데 자산이 없으면 미국으로 읽되 확정하지 않는다', () => {
        expect(toolMarketOf('BTCUSD', NONE)).toEqual({
            profile: 'us-equity',
            isUnconfirmed: true,
        });
    });

    it.each([
        ['실패', FAILED],
        ['자산 없음', NONE],
    ])(
        '한국 종목 모양은 조회 결과가 %s이어도 한국으로 확정한다',
        (_, lookup) => {
            expect(toolMarketOf('005930.KS', lookup)).toEqual({
                profile: 'kr-equity',
                isUnconfirmed: false,
            });
        }
    );
});
