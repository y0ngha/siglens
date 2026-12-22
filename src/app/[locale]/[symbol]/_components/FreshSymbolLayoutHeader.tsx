'use client';

import type { ComponentProps } from 'react';
import { useFreshSymbolHeader } from '@/entities/bars/hooks/useFreshSymbolHeader';
import type { SymbolHeaderSnapshot } from '@/entities/bars/lib/symbolHeaderSnapshot';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { SymbolLayoutHeader } from '@/views/symbol/SymbolLayoutHeader';

interface FreshSymbolLayoutHeaderProps extends Omit<
    ComponentProps<typeof SymbolLayoutHeader>,
    'fearGreedSnapshot' | 'sessionClose'
> {
    marketProfile: MarketProfileId;
    /** 서버가 계산한 칩과 종가. */
    snapshot: SymbolHeaderSnapshot;
    /** `snapshot`을 계산한 세션 날짜. 브라우저의 세션이 더 새로우면 값을 다시 받는다. */
    snapshotSessionDate: string;
}

/**
 * 레이아웃 헤더에 **지금 세션의** 공포·탐욕 칩과 종가를 넣는다. 서버 HTML의 값이 지난 세션 것일 때만
 * 바꾼다(`useFreshSymbolHeader`). 헤더 자체는 그대로 쓴다.
 */
export function FreshSymbolLayoutHeader({
    marketProfile,
    snapshot: serverSnapshot,
    snapshotSessionDate,
    ...headerProps
}: FreshSymbolLayoutHeaderProps) {
    const snapshot = useFreshSymbolHeader({
        symbol: headerProps.symbol,
        marketProfile,
        snapshot: serverSnapshot,
        snapshotSessionDate,
    });
    return (
        <SymbolLayoutHeader
            {...headerProps}
            marketProfile={marketProfile}
            fearGreedSnapshot={snapshot.fearGreed}
            sessionClose={snapshot.close}
        />
    );
}
