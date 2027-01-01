'use client';

import type { FearGreedSnapshot } from '@y0ngha/siglens-core';
import { useSelectedLayoutSegment } from 'next/navigation';
import { Suspense } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import type { SessionClose } from '@/entities/bars/lib/sessionClose';
import { useAssetInfo } from '@/entities/ticker/hooks/useAssetInfo';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { canReceiveSymbolAlerts } from '@/features/mail-alert/lib/canReceiveSymbolAlerts';
import { PremiumModelGateModal } from '@/features/premium-gate/ui/PremiumModelGateModal';
import { useSymbolModel } from '@/features/symbol-model/model/SymbolModelContext';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { LLM_PROVIDER_LABELS } from '@/shared/lib/llmProviderLabels';
import type { AssetInfo } from '@/shared/lib/types';
import { FearGreedHeaderChip } from './FearGreedHeaderChip';
import { SymbolTabs } from './SymbolTabs';
import { SymbolTabsSkeleton } from './SymbolTabsSkeleton';
import { SYMBOL_HEADER_PADDING } from './ui/header/headerStyles';
import { SymbolBreadcrumb } from './ui/header/SymbolBreadcrumb';
import { SymbolHeaderControls } from './ui/header/SymbolHeaderControls';
import { SymbolHeaderPrice } from './ui/header/SymbolHeaderPrice';
import type { MailAlertSlot } from './ui/header/types';
import { resolveHeaderDisplayName } from './utils/headerDisplayName';
import {
    subTabOfSegment,
    type SymbolSubTabKey,
} from './utils/symbolTabsConfig';

/** 자산 정보가 아직 없으면(`undefined`) 자리만 잡고, 알면 버튼을 두거나 두지 않는다. */
function mailAlertSlotFor(
    assetInfo: AssetInfo | null | undefined
): MailAlertSlot {
    if (assetInfo === undefined) return 'reserved';
    return canReceiveSymbolAlerts(assetInfo) ? 'button' : 'none';
}

interface SymbolLayoutHeaderProps {
    /** Ticker from the dynamic route param. Internally upper-cased for the breadcrumb. */
    symbol: string;
    /**
     * 서버가 계산한 공포·탐욕 스냅샷. 칩이 클라이언트에서 봉으로 파생하는 대신
     * 이걸 그대로 렌더한다 — 그 덕에 레이아웃이 9탭 전부에 봉 76KB를 seed하지
     * 않아도 된다(`[symbol]/layout.tsx`의 근거 주석 참고).
     * 데이터가 없으면(FMP 키 없음·degrade) null.
     */
    fearGreedSnapshot: FearGreedSnapshot | null;
    /** 마지막 종가. 차트 탭은 자기 가격 줄이 있어 그리지 않는다. 없으면 줄도 없다. */
    sessionClose?: SessionClose | null;
    marketProfile?: MarketProfileId;
    /** 레이아웃이 정한 상품 종류. 탭 줄이 펀드에서 재무제표 탭을 뺀다. 모르면 생략한다. */
    instrumentKind?: InstrumentKind;
    /** 가시 브레드크럼 `<nav>`의 접근 가능한 이름. 서버(레이아웃)가 번역해 넘긴다. */
    breadcrumbLabel: string;
    /**
     * 하위 탭 세그먼트 → 브레드크럼 셋째 마디 라벨. 각 탭 페이지의 `BreadcrumbList` JSON-LD
     * 셋째 마디 `name`과 **같은 카탈로그 키(`shared.symbolTab`)**에서 나와야 한다 — 구글은
     * 마크업과 화면 텍스트가 다르면 breadcrumb 리치 결과에서 마크업을 무시한다.
     */
    tabCrumbLabels: Readonly<Record<SymbolSubTabKey, string>>;
}

/**
 * Layout-level header rendered on every `/[symbol]/*` page.
 *
 * Contains the page-agnostic UI: ticker breadcrumb, fear-greed chip, the header
 * controls (watchlist, holding chip, share, and the shared "분석 설정" gear so all
 * analysis tabs use the same model/reasoning state; below `sm` the last three fold
 * into a "더보기" menu) and SymbolTabs.
 * Chart-specific controls (TimeframeSelector) live inside the chart page's own
 * scroll-locked container so the layout header stays free of URL reads.
 */
export function SymbolLayoutHeader({
    symbol,
    fearGreedSnapshot,
    sessionClose = null,
    marketProfile = 'us-equity',
    instrumentKind,
    breadcrumbLabel,
    tabCrumbLabels,
}: SymbolLayoutHeaderProps) {
    const assetInfo = useAssetInfo(symbol);
    // 차트(`/{T}`)의 세그먼트는 `null`이다. 하위 탭(`/{T}/news` …)에서는 종목명이 차트로
    // 가는 링크가 된다.
    const segment = useSelectedLayoutSegment();
    const locale = useResolvedLocale();
    const symbolModel = useSymbolModel();
    const { gateModal, dismissGate } = symbolModel;

    const ticker = symbol.toUpperCase();
    const subTab = subTabOfSegment(segment);
    const displayName = resolveHeaderDisplayName(assetInfo, ticker, locale);

    /*
     * 상단 크롬(브레드크럼·탭)은 **전폭 `px-4`**로 둔다 — 크롬은 뷰포트에, 본문은 읽기 폭에
     * 맞춘다. 기본 진입 탭인 차트가 제목 줄을 캔버스 좌단에 맞춰 전폭 `px-4`로 그리므로,
     * 크롬에 본문 폭(`symbol-container`)을 걸면 넓은 화면에서 두 줄이 어긋난다.
     * `px-4`는 차트 제목 줄(`SymbolPageClient`의 타임프레임 바)과 같은 값이어야 한다.
     *
     * 최상위 요소는 `<header>`가 아니라 `<div>`다. 이 크롬은 `<main>` 밖에 있어 `<header>`면
     * `banner` 랜드마크가 되는데, 사이트 헤더가 이미 banner라 한 페이지에 banner가 둘이 된다.
     * 안의 브레드크럼 `<nav>`와 탭 `<nav>`가 각자 랜드마크라 이 래퍼에는 역할이 필요 없다.
     */
    return (
        <div className={cn('relative z-40', SYMBOL_HEADER_PADDING)}>
            <div className="flex items-center gap-2 px-4 sm:gap-4">
                {/* `data-symbol-title-group`은 E2E가 이름 블록과 그 다음 형제(컨트롤 줄)를 찾는 표식이다.

                    모바일(sm 미만)은 두 줄이다: 이름(한 줄 말줄임) / 티커와 공포 탐욕 칩. 두 줄 합(약 42px)이
                    컨트롤(44px)보다 낮아 헤더 높이는 한 줄일 때와 같다. sm 이상은 둘째 줄 래퍼가 `contents`로
                    풀려 칩이 이름 옆에 붙는 한 줄이다(티커는 이름 안의 `(AAPL)`이 보인다). */}
                <div
                    className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2"
                    data-symbol-title-group=""
                >
                    <SymbolBreadcrumb
                        label={breadcrumbLabel}
                        ticker={ticker}
                        name={displayName}
                        isChartRoute={segment === null}
                        subTabLabel={
                            subTab === null ? null : tabCrumbLabels[subTab]
                        }
                        locale={locale}
                    />
                    <div className="flex min-w-0 items-center gap-2 sm:contents">
                        {/* 이름을 모르면 브레드크럼이 티커를 이름 자리에 그리므로 둘째 줄에 다시 두지 않는다.
                            브레드크럼과 같은 `displayName.hasName`을 읽는다. */}
                        {displayName.hasName && (
                            // 보이는 둘째 줄 티커. 브레드크럼 안의 `(AAPL)`은 모바일에서 숨으므로 스크린리더도
                            // 이 줄에서 한 번만 읽는다. sm 이상에서는 브레드크럼 쪽이 보이고 이 줄이 숨는다.
                            <span
                                translate="no"
                                className="shrink-0 font-mono text-xs text-secondary-400 sm:hidden"
                            >
                                {ticker}
                            </span>
                        )}
                        {/* 칩은 서버가 계산한 스냅샷을 그대로 렌더하는 순수 컴포넌트라 suspend하거나
                            throw하지 않는다. 경계는 방어용이다: 칩이 어떤 이유로든 터져도 헤더
                            셸(컨트롤·브레드크럼)은 살아남아야 한다. 폭에 따라 줄만 바뀌고 인스턴스는 하나다. */}
                        <ErrorBoundary fallback={null}>
                            <Suspense fallback={null}>
                                <FearGreedHeaderChip
                                    snapshot={fearGreedSnapshot}
                                />
                            </Suspense>
                        </ErrorBoundary>
                    </div>
                </div>

                <div className="flex shrink-0 items-center justify-end gap-2">
                    <SymbolHeaderControls
                        ticker={ticker}
                        watchlistLabel={displayName.watchlistLabel}
                        settings={symbolModel}
                        mailAlertSlot={mailAlertSlotFor(assetInfo)}
                    />
                </div>
            </div>

            {segment !== null && sessionClose !== null && (
                <SymbolHeaderPrice
                    close={sessionClose}
                    marketProfile={marketProfile}
                />
            )}

            <div className="mt-3">
                <Suspense fallback={<SymbolTabsSkeleton />}>
                    <SymbolTabs
                        symbol={symbol}
                        instrumentKind={instrumentKind}
                    />
                </Suspense>
            </div>

            {gateModal !== null && (
                <PremiumModelGateModal
                    mode={gateModal.mode}
                    providerLabel={LLM_PROVIDER_LABELS[gateModal.provider]}
                    access={gateModal.access}
                    onClose={dismissGate}
                />
            )}
            {/* The signup-nudge modal is rendered once by SymbolModelProvider
                (shared with ChartContent's auto-nudge) — not here. */}
        </div>
    );
}
