'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { useWatchlist } from '@/features/watchlist/hooks/useWatchlist';

/** 오버레이가 마지막 결과를 알리는 한 줄. `id`가 바뀔 때마다 같은 문구도 다시 읽힌다. */
export interface WatchlistAddStatus {
    readonly message: string;
    readonly id: number;
}

/** 담기 모드에서 결과 행이 읽는 값과 행·검색 키를 눌렀을 때의 동작. */
export interface WatchlistAddMode {
    /** 그 종목이 지금 관심종목에 있는지. 목록을 아직 모르면 false다. */
    isAdded: (symbol: string) => boolean;
    /** 행 버튼. 있으면 빼고 없으면 담는다(`aria-pressed` 토글). */
    toggleSymbol: (symbol: string, label: string) => Promise<void>;
    /** 검색 키. 담기만 한다 — 이미 담겨 있으면 빼지 않고 그렇다고 알린다. */
    addSymbol: (symbol: string, label: string) => Promise<void>;
    /** 목록을 아직 모른다(하이드레이션 전). 이 동안 행은 누를 수 없고 아무것도 쓰지 않는다. */
    isPending: boolean;
    /** 마지막 결과. 오버레이가 토스트(z-70)를 덮으므로 결과는 오버레이 안의 이 한 줄로만 알린다. */
    status: WatchlistAddStatus | null;
}

/**
 * 검색 오버레이의 담기 모드(`/watchlist`의 "종목 담기"). 행을 누르면 이동하지 않고 관심종목에 넣고
 * 빼며, 오버레이는 열린 채로 남는다. 담기와 빼기는 `useWatchlist`가 하고, 상한·실패 문구(서버가 준 구체적인
 * 문구 포함)는 토스트 대신 `notify`로 받아 이 한 줄에 싣는다 — 같은 결과를 두 곳에서 알리지 않는다.
 */
export function useWatchlistAddMode(): WatchlistAddMode {
    const t = useTranslations('features.ticker-search');
    const { has, toggle, add, isHydrated } = useWatchlist();
    const [status, setStatus] = useState<WatchlistAddStatus | null>(null);

    const announce = useCallback((message: string) => {
        setStatus(previous => ({ message, id: (previous?.id ?? 0) + 1 }));
    }, []);

    const toggleSymbol = useCallback(
        async (symbol: string, label: string): Promise<void> => {
            if (!isHydrated) return;
            const outcome = await toggle({ symbol, label }, 'search', announce);
            if (outcome === 'added')
                announce(t('addMode.added', { name: label }));
            if (outcome === 'removed')
                announce(t('addMode.removed', { name: label }));
        },
        [isHydrated, toggle, announce, t]
    );

    const addSymbol = useCallback(
        async (symbol: string, label: string): Promise<void> => {
            if (!isHydrated) return;
            if (has(symbol)) {
                announce(t('addMode.alreadyAdded', { name: label }));
                return;
            }
            const outcome = await add({ symbol, label }, 'search', announce);
            if (outcome === 'added')
                announce(t('addMode.added', { name: label }));
        },
        [isHydrated, has, add, announce, t]
    );

    return {
        isAdded: symbol => isHydrated && has(symbol),
        toggleSymbol,
        addSymbol,
        isPending: !isHydrated,
        status,
    };
}
