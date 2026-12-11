import type { MarketSummaryData } from '@y0ngha/siglens-core';
/**
 * 로컬 하네스가 **지난 한국 세션**의 마감 글을 재현할 때 쓰는 수집 출처(`createKrMarketReportDeps`의 `closeOverrides`).
 *
 * 실시간 시세(야후 `quote`)는 "지금"의 값이라 지난 날짜에는 쓸 수 없다(수집 단계가 세션 날짜가 아닌 시세를 걸러낸다). 여기서는
 * 같은 공급자의 **일봉**에서 그 날짜의 종가와 전 거래일 대비 등락률을 만들고, 선물은 네이버 일별 종가, 순매수는 네이버의 날짜 지정
 * 조회(기본 수집 경로가 이미 날짜를 지정한다), 뉴스는 파일(운영 DB를 읽기 전용으로 덤프한 JSON)에서 읽는다. 로컬 개발 DB를 쓰는
 * 하네스에서만 import한다 — 운영 크론은 쓰지 않는다.
 */
import { readFileSync } from 'node:fs';
import type {
    KrCloseCollectDeps,
    KrQuotedSummary,
} from '@/app/api/cron/market-report-kr/collectKrCloseSnapshot';
import { toMarketNewsRow } from '@/entities/market-news/lib/toMarketNewsRow';
import type { MarketNewsRow } from '@/entities/market-news/model';
import { YahooMarketProvider } from '@/shared/api/yahoo/YahooMarketProvider';
import { KR_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { addUtcIsoDays } from '@/shared/lib/isoDate';

const KST_CLOSE = 'T15:30:00+09:00';
const FUTURES_LAST_TRADE = 'T15:45:00+09:00';
const FUT_PRICE_URL =
    'https://m.stock.naver.com/api/index/FUT/price?pageSize=15&page=1';

async function quotedSummaryAt(sessionDate: string): Promise<KrQuotedSummary> {
    const provider = new YahooMarketProvider();
    const from = addUtcIsoDays(sessionDate, -10);
    const before = addUtcIsoDays(sessionDate, 1);
    const closeOf = async (
        symbol: string
    ): Promise<{ price: number; changePct: number } | null> => {
        const bars = (
            await provider.getBars({
                symbol,
                timeframe: '1Day',
                from,
                before,
            })
        ).toSorted((a, b) => a.time - b.time);
        const index = bars.findIndex(
            bar => kstDateKey(new Date(bar.time * 1000)) === sessionDate
        );
        if (index <= 0) return null;
        const prev = bars[index - 1].close;
        const close = bars[index].close;
        return { price: close, changePct: ((close - prev) / prev) * 100 };
    };
    const quotedAt = Date.parse(`${sessionDate}${KST_CLOSE}`) / 1000;
    const quotedAtSec: Record<string, number | undefined> = {};
    const indices = await Promise.all(
        KR_DASHBOARD_SCOPE.indices.map(async index => {
            const q = await closeOf(index.fmpSymbol);
            if (q !== null) quotedAtSec[index.symbol] = quotedAt;
            return {
                symbol: index.symbol,
                fmpSymbol: index.fmpSymbol,
                displayName: index.displayName,
                koreanName: index.koreanName,
                price: q?.price ?? 0,
                changesPercentage: q?.changePct ?? 0,
            };
        })
    );
    const sectors = await Promise.all(
        KR_DASHBOARD_SCOPE.sectorEtfs.map(async etf => {
            const q = await closeOf(etf.symbol);
            if (q !== null) quotedAtSec[etf.symbol] = quotedAt;
            return {
                symbol: etf.symbol,
                sectorName: etf.sectorName,
                koreanName: etf.koreanName,
                price: q?.price ?? 0,
                changesPercentage: q?.changePct ?? 0,
            };
        })
    );
    const summary: MarketSummaryData = { indices, sectors };
    return { summary, quotedAtSec };
}

function readNewsRows(path: string): MarketNewsRow[] {
    const rows = JSON.parse(readFileSync(path, 'utf8')) as Record<
        string,
        unknown
    >[];
    return rows.map(row =>
        toMarketNewsRow({
            id: String(row.id),
            symbol: String(row.symbol),
            source: String(row.source),
            url: String(row.url),
            publishedAt: new Date(String(row.published_at)),
            titleEn: String(row.title_en),
            titleKo: (row.title_ko as string | null) ?? null,
            bodyKo: (row.body_ko as string | null) ?? null,
            summaryKo: (row.summary_ko as string | null) ?? null,
            sentiment: (row.sentiment as string | null) ?? null,
            category: (row.category as string | null) ?? null,
            priceImpact: (row.price_impact as string | null) ?? null,
            tickers: (row.tickers as string[] | null) ?? [],
            analyzedAt:
                row.analyzed_at === null
                    ? null
                    : new Date(String(row.analyzed_at)),
        })
    );
}

/** 네이버 선물 일별 종가(`FUT/price`)에서 그 날짜 행을 찾는다. 없으면 던진다(수집 단계가 `missing`으로 적는다). */
async function futuresCloseAt(sessionDate: string) {
    const response = await fetch(FUT_PRICE_URL, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`FUT price HTTP ${response.status}`);
    const body = (await response.json()) as {
        localTradedAt: string;
        closePrice: string;
        fluctuationsRatio: string;
    }[];
    const row = body.find(item => item.localTradedAt === sessionDate);
    if (row === undefined) throw new Error('FUT close for date not found');
    return {
        price: Number(row.closePrice.replaceAll(',', '')),
        changePct: Number(row.fluctuationsRatio),
        tradedAt: new Date(
            Date.parse(`${sessionDate}${FUTURES_LAST_TRADE}`)
        ).toISOString(),
        marketStatus: 'CLOSE',
    };
}

export function historicalCloseOverrides(
    sessionDate: string,
    newsJsonPath: string
): Partial<KrCloseCollectDeps> {
    return {
        ingestKrNews: () => Promise.resolve(null),
        getMarketSummary: () => quotedSummaryAt(sessionDate),
        getFutures: () => futuresCloseAt(sessionDate),
        listKrNews: () => Promise.resolve(readNewsRows(newsJsonPath)),
    };
}
