'use client';

import type { ComponentProps } from 'react';
import { useFreshFearGreedChip } from '@/entities/bars/hooks/useFreshFearGreedChip';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { SymbolLayoutHeader } from '@/views/symbol/SymbolLayoutHeader';

interface FreshChipSymbolLayoutHeaderProps extends ComponentProps<
    typeof SymbolLayoutHeader
> {
    marketProfile: MarketProfileId;
    /** `fearGreedSnapshot`을 계산한 세션 날짜. 브라우저의 세션이 더 새로우면 칩을 다시 받는다. */
    chipSessionDate: string;
}

/**
 * 레이아웃 헤더에 **지금 세션의** 공포·탐욕 칩 값을 넣는다. 서버 HTML의 칩이 지난 세션 것일 때만
 * 바꾼다(`useFreshFearGreedChip`). 헤더 자체는 그대로 쓴다.
 */
export function FreshChipSymbolLayoutHeader({
    marketProfile,
    chipSessionDate,
    fearGreedSnapshot,
    ...headerProps
}: FreshChipSymbolLayoutHeaderProps) {
    const snapshot = useFreshFearGreedChip({
        symbol: headerProps.symbol,
        marketProfile,
        snapshot: fearGreedSnapshot,
        snapshotSessionDate: chipSessionDate,
    });
    return <SymbolLayoutHeader {...headerProps} fearGreedSnapshot={snapshot} />;
}
