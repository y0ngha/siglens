import 'server-only';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import { mergeHubItems } from '../lib/mergeHubItems';
import type { MarketArticleListItem } from '../model';
import {
    loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic,
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    MARKET_ARTICLE_LIST_LIMIT,
    type MarketArticleLoad,
} from './marketArticleStaticCache';

/** 시장 허브가 읽은 글 목록. `degraded`면 일부 목록을 못 읽은 것이라 호출부가 재생성 주기를 짧게 건다. */
export interface MarketHubItems {
    readonly status: 'found' | 'missing' | 'degraded';
    readonly items: MarketArticleListItem[];
}

function valueOrEmpty(
    load: MarketArticleLoad<MarketArticleListItem[]>
): MarketArticleListItem[] {
    return load.status === 'found' ? load.value : [];
}

/**
 * 한 시장(`/market/daily/us`, `/market/daily/kr`)의 장 마감 글과 장 시작 전 글을 합친 최신순 목록. 전체 허브(`/market/daily`)와 같은
 * 규칙이다: 한쪽 목록이 없어도(`missing`: 스위치가 꺼졌거나 아직 글이 없다) 나머지로 서고, 한쪽이라도 **읽지 못했으면**(`degraded`)
 * 전체를 `degraded`로 본다 — 못 읽은 목록이 빠진 허브가 1시간 굳지 않게 한다. 목록은 전체 허브와 같은 캐시 항목을 읽는다.
 */
export async function loadMarketHubItemsStatic(
    market: MarketArticleMarketValue
): Promise<MarketHubItems> {
    const [close, preopen] = await Promise.all(
        market === 'kr'
            ? [
                  loadRecentKrArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
                  loadRecentKrPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
              ]
            : [
                  loadRecentMarketArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
                  loadRecentPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
              ]
    );
    const items = mergeHubItems(valueOrEmpty(close), valueOrEmpty(preopen));
    if (close.status === 'degraded' || preopen.status === 'degraded')
        return { status: 'degraded', items };
    return { status: items.length === 0 ? 'missing' : 'found', items };
}
