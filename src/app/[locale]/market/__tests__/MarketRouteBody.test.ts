/**
 * 시장 화면이 **그 시장의** 마감 글 로더만 읽는지, 신호 표를 종목이 있는 섹터로 여는지 본다. 카드 배치는 `page.test.ts`가 보지만 그 파일은 이 본문의 소스를
 * 문자열로 읽어 뮤테이션 리뷰가 빼므로(`scripts/ci/mutation/targets.mjs`의 `readsTargetSource`), 시장 분기는 여기서 따로 묶는다.
 */
vi.mock('server-only', () => ({}));

vi.mock('@/entities/market-summary/api/marketSummaryStaticCache', () => ({
    getMarketSummaryStatic: vi.fn(),
}));
vi.mock('@/entities/sector-signal/api/sectorSignalsStaticCache', () => ({
    getSectorSignalsStatic: vi.fn(),
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadLatestIndexableArticleStatic: vi.fn(),
    loadLatestIndexableKrArticleStatic: vi.fn(),
}));
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadActiveIssueSummaries: vi.fn(),
}));
vi.mock('@/entities/market-summary/api/briefingStaticCache', () => ({
    peekBriefingStatic: vi.fn(async () => null),
}));

import { findElementByType } from '@/__tests__/utils/findElementByType';
import {
    MarketContent,
    MarketRouteBody,
} from '@/app/[locale]/market/MarketRouteBody';
import {
    loadLatestIndexableArticleStatic,
    loadLatestIndexableKrArticleStatic,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { loadActiveIssueSummaries } from '@/entities/market-issue/api/marketIssueStaticCache';
import { getMarketSummaryStatic } from '@/entities/market-summary/api/marketSummaryStaticCache';
import { getSectorSignalsStatic } from '@/entities/sector-signal/api/sectorSignalsStaticCache';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import { defined } from '@/shared/test-utils/defined';
import { SectorSignalPanel } from '@/widgets/dashboard/SectorSignalPanel';

const mockUsArticle = vi.mocked(loadLatestIndexableArticleStatic);
const mockKrArticle = vi.mocked(loadLatestIndexableKrArticleStatic);

describe('MarketRouteBody 마감 글 로더', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(getMarketSummaryStatic).mockResolvedValue({
            indices: [],
            sectors: [],
        });
        vi.mocked(getSectorSignalsStatic).mockResolvedValue({
            computedAt: '',
            stocks: [],
        });
        vi.mocked(loadActiveIssueSummaries).mockResolvedValue([]);
        mockUsArticle.mockResolvedValue(null);
        mockKrArticle.mockResolvedValue(null);
    });

    it('미국 화면은 미국 마감 글만 읽는다', async () => {
        await MarketRouteBody({ locale: 'ko', scope: US_DASHBOARD_SCOPE });

        expect(mockUsArticle).toHaveBeenCalledTimes(1);
        expect(mockKrArticle).not.toHaveBeenCalled();
    });

    it('한국 화면은 한국 마감 글만 읽는다', async () => {
        await MarketRouteBody({ locale: 'ko', scope: KR_DASHBOARD_SCOPE });

        expect(mockKrArticle).toHaveBeenCalledTimes(1);
        expect(mockUsArticle).not.toHaveBeenCalled();
    });
});

describe('MarketContent 신호 표', () => {
    // 첫 섹터가 빈 날에는 "신호 종목"으로 온 사람이 빈칸부터 본다.
    it('보일 종목이 있는 섹터를 처음에 연다', async () => {
        const [first, second] = US_DASHBOARD_SCOPE.signalSectors;
        vi.mocked(getMarketSummaryStatic).mockResolvedValue({
            indices: [],
            sectors: [],
        });
        vi.mocked(getSectorSignalsStatic).mockResolvedValue({
            computedAt: '',
            stocks: [
                {
                    symbol: 'JPM',
                    koreanName: 'JP모건',
                    sectorSymbol: defined(second).symbol,
                    price: 100,
                    changePercent: 1,
                    trend: 'sideways',
                    signals: [
                        {
                            type: 'golden_cross',
                            direction: 'bullish',
                            phase: 'confirmed',
                            detectedAt: 0,
                        },
                    ],
                },
            ],
        });

        const panel = findElementByType(
            await MarketContent({ scope: US_DASHBOARD_SCOPE }),
            SectorSignalPanel
        );

        expect(panel?.props).toMatchObject({
            initialSector: defined(second).symbol,
        });
        expect(defined(first).symbol).not.toBe(defined(second).symbol);
    });
});
