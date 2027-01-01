import { useTranslations } from 'next-intl';
import { SymbolDegradedShell } from '@/app/[locale]/[symbol]/SymbolDegradedShell';
import { listingHasFundData } from '@/entities/fund-profile/lib/listingHasFundData';
import type { AssetCategory } from '@/entities/ticker/lib/assetClassification';
import type {
    MarketProfileId,
    TabKey,
} from '@/shared/config/marketProfile/types';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import {
    type SymbolHeadingNameInput,
    withSymbolHeadingName,
} from '@/views/symbol/ui/SymbolHeadingName';

interface FinancialsNotApplicableProps {
    /** `etf` 또는 `index` — 회사가 아니라 재무제표가 없는 자산. */
    category: Exclude<AssetCategory, 'stock'>;
    /** 페이지 제목에 넣을 종목명(`buildDisplayName`). */
    displayName: string;
    /** 제목의 종목명 조각(모바일에서 영문명·티커를 접는다). */
    headingName: SymbolHeadingNameInput;
    symbol: string;
    marketProfile: MarketProfileId;
    /** 이 종목의 탭 레일 탭 키(`symbolTabKeys`). 재무제표가 빠진 목록이다. */
    tabKeys: readonly TabKey[];
}

/**
 * ETF·지수의 재무제표 탭(직접 들어온 주소). 탭 레일은 이 탭을 숨기지만 주소로 들어오면 예전에는 "재무 데이터를
 * 일시적으로 불러올 수 없어요"라는 거짓 장애 안내가 떴다. 없는 이유를 말하고, 대신 볼 탭을 이 화면의 주 버튼으로
 * 둔다: ETF는 펀드 구성과 보수를 보여 주는 펀드 탭(탭 줄과 같은 이름), 지수는 차트. 국내 상장 펀드는 그 데이터가 없고 탭 줄에도
 * 펀드 칸이 없어(`listingHasFundData`) 차트로 보낸다. 데이터가 없는 화면이라 하단 광고는 껍데기가 끈다.
 * 이 탭은 원래 항상 noindex다(`generateMetadata`).
 */
export function FinancialsNotApplicable({
    category,
    displayName,
    headingName,
    symbol,
    marketProfile,
    tabKeys,
}: FinancialsNotApplicableProps) {
    const t = useTranslations('app.symbol');
    const isEtf = category === 'etf';
    const hasFundTab = isEtf && listingHasFundData(marketProfile);
    const fundBody = hasFundTab
        ? t('FinancialsNotApplicable.etfBody')
        : t('FinancialsNotApplicable.etfChartBody');
    const noticeBody = isEtf
        ? fundBody
        : t('FinancialsNotApplicable.indexBody');
    return (
        <SymbolDegradedShell
            heading={withSymbolHeadingName(
                t('page.465a63', { v0: displayName }),
                headingName
            )}
            noticeTitle={
                isEtf
                    ? t('FinancialsNotApplicable.etfTitle')
                    : t('FinancialsNotApplicable.indexTitle')
            }
            noticeBody={noticeBody}
            noticeAction={
                <Link
                    href={hasFundTab ? `/${symbol}/fundamental` : `/${symbol}`}
                    prefetch={false}
                    className={cn(BUTTON_PRIMARY, 'min-h-11 px-5 text-sm')}
                >
                    {hasFundTab
                        ? t('FinancialsNotApplicable.etfAction')
                        : t('FinancialsNotApplicable.indexAction')}
                </Link>
            }
            symbol={symbol}
            current="financials"
            marketProfile={marketProfile}
            tabKeys={tabKeys}
            isFund={isEtf}
        >
            {null}
        </SymbolDegradedShell>
    );
}
