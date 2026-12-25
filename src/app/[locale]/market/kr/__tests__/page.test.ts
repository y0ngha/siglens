vi.mock('server-only', () => ({}));

vi.mock('@/entities/market-summary/api/marketSummaryStaticCache', () => ({
    getMarketSummaryStatic: vi.fn(),
}));
vi.mock('@/entities/sector-signal/api/sectorSignalsStaticCache', () => ({
    getSectorSignalsStatic: vi.fn(),
}));

import { generateMetadata, revalidate } from '@/app/[locale]/market/kr/page';
import { MarketRouteBody } from '@/app/[locale]/market/MarketRouteBody';
import { getMarketSummaryStatic } from '@/entities/market-summary/api/marketSummaryStaticCache';
import { getSectorSignalsStatic } from '@/entities/sector-signal/api/sectorSignalsStaticCache';
import { KR_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { SITE_URL } from '@/shared/lib/seo';
import { INDEXABLE_PAGE_ROBOTS } from '@/shared/test-utils/indexablePageRobots';

const mockSummary = vi.mocked(getMarketSummaryStatic);
const mockSignals = vi.mocked(getSectorSignalsStatic);

const READY = {
    indices: [
        {
            symbol: 'KS11',
            fmpSymbol: '^KS11',
            displayName: 'KOSPI',
            koreanName: '코스피',
            price: 6977,
            changesPercentage: 1.2,
        },
    ],
    sectors: [],
};

describe('/market/kr page', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockSummary.mockResolvedValue({ indices: [], sectors: [] });
        mockSignals.mockResolvedValue({ computedAt: '', stocks: [] });
    });

    it('revalidate는 300초 ISR 리터럴이다(발행이 엣지를 비우지 못해 새 글 카드가 몇 분 안에 보여야 한다)', () => {
        expect(revalidate).toBe(300);
    });

    it('loads with the KR scope, never the US one', async () => {
        await generateMetadata({ params: Promise.resolve({ locale: 'ko' }) });

        expect(mockSummary).toHaveBeenCalledWith(KR_DASHBOARD_SCOPE);
        expect(mockSignals).toHaveBeenCalledWith(
            KR_DASHBOARD_SCOPE,
            expect.any(String)
        );
    });

    it('self-canonicals once either loader has content', async () => {
        mockSummary.mockResolvedValue(READY);

        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        expect(meta.alternates?.canonical).toBe(`${SITE_URL}/market/kr`);
        expect(meta.robots).toMatchObject(INDEXABLE_PAGE_ROBOTS);
    });

    it('noindexes when both loaders come back empty', async () => {
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        // degraded(noindex)도 self-canonical — null로 비우면 신호가 사라진다. hreflang은 없다.
        expect(meta.alternates).toEqual({
            canonical: 'https://siglens.io/market/kr',
        });
        expect(meta.robots).toEqual({ index: false, follow: true });
    });

    it('describes the KR market, not the US one', async () => {
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        expect(String(meta.title)).toContain('한국');
        expect(String(meta.description)).toContain('코스피');
        expect(String(meta.title)).not.toContain('미국');
    });

    it('degrades rather than throwing when a loader fails', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockSummary.mockRejectedValue(new Error('yahoo down'));

        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko' }),
        });
        expect(meta.robots).toEqual({ index: false, follow: true });
        spy.mockRestore();
    });

    it('names the KR market in the breadcrumb', async () => {
        // breadcrumb 이름은 SERP에 실제로 출력되는 문자열이다.
        const tree = await MarketRouteBody({
            locale: 'ko',
            scope: KR_DASHBOARD_SCOPE,
        });
        const json = JSON.stringify(tree);
        // 제목(`한국 시장: …`)도 같은 말로 시작하므로 브레드크럼 마디(`label`)로 좁힌다.
        expect(json).toContain('"label":"한국 시장"');
        expect(json).not.toContain('"label":"미국 시장"');
    });

    describe('RSS 발견 링크', () => {
        beforeEach(() => {
            // 색인 대상 화면(본문이 비지 않았다)에만 발견 링크가 붙는다.
            mockSummary.mockResolvedValue(READY);
        });

        const meta = (locale: string) =>
            generateMetadata({ params: Promise.resolve({ locale }) });

        afterEach(() => {
            vi.unstubAllEnvs();
        });

        it('한국 시장 글이 켜져 있으면 시장 전용 피드를 건다(미국 스위치와 따로다)', async () => {
            vi.stubEnv('MARKET_REPORT_KR_ENABLED', 'true');
            vi.stubEnv('MARKET_REPORT_ENABLED', 'false');

            expect((await meta('ko')).alternates?.types).toEqual({
                'application/rss+xml': 'https://siglens.io/rss/market.xml',
            });
        });

        it('한국 시장 글이 꺼져 있으면 허브 브리핑이 남은 /rss.xml을 건다', async () => {
            vi.stubEnv('MARKET_REPORT_KR_ENABLED', 'false');
            vi.stubEnv('MARKET_REPORT_ENABLED', 'true');

            expect((await meta('ko')).alternates?.types).toEqual({
                'application/rss+xml': 'https://siglens.io/rss.xml',
            });
        });

        it('비-ko는 걸지 않는다', async () => {
            vi.stubEnv('MARKET_REPORT_KR_ENABLED', 'true');

            expect((await meta('en')).alternates?.types).toBeUndefined();
        });
    });
});
