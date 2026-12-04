'use client';

import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { useMailAlertStarOffer } from '@/features/mail-alert/hooks/useMailAlertStarOffer';
import { MailAlertButton } from '@/features/mail-alert/ui/MailAlertButton';
import { PortfolioChipMounted } from '@/features/portfolio-holding/ui/PortfolioChipMounted';
import { RecordRecentSymbol } from '@/features/watchlist/ui/RecordRecentSymbol';
import { WatchlistToggleButton } from '@/features/watchlist/ui/WatchlistToggleButton';
import { AnalysisSettingsMenu } from '@/widgets/analysis/AnalysisSettingsMenu';
import { ShareButton } from '@/widgets/share/ui/ShareButton';
import { SymbolMoreMenu } from './SymbolMoreMenu';
import type { AnalysisSettings, MailAlertSlot } from './types';

interface SymbolHeaderControlsProps {
    /** 대문자 티커. */
    ticker: string;
    /** 관심종목·최근 본 종목에 저장되는 표시명(`resolveHeaderDisplayName`). */
    watchlistLabel: string;
    /** "분석 설정" 메뉴 상태. */
    settings: AnalysisSettings;
    /**
     * "알림" 버튼 자리. `button`은 둘 수 있는 종목(미국·한국 주식과 ETF), `none`은 둘 수 없는 종목(크립토·지수),
     * `reserved`는 자산 정보를 아직 몰라 모를 때 — 같은 크기의 빈 자리만 잡아 버튼이 나중에 생겨도 줄이
     * 밀리지 않게 한다. 공개 전에는 어느 쪽이든 아무것도 그리지 않는다.
     */
    mailAlertSlot: MailAlertSlot;
}

/**
 * 종목 헤더 오른쪽 컨트롤 한 줄(모두 44px 고스트 `BUTTON_ICON_GHOST` — 툴바라 경계 없이 호버·포커스 면으로 알린다, DESIGN.md#DS-20).
 *
 * - `sm` 이상: `[☆][알림(주식·ETF)][평단 칩(회원)][공유][분석 설정]`. 지금까지의 배치 그대로다.
 * - `sm` 미만: `[☆][알림][더보기]`. 평단·공유·분석 설정은 "더보기" 메뉴(`SymbolMoreMenu`)로 접는다 —
 *   컨트롤이 다섯 개면 390px 회원 헤더에서 종목명 칸이 12px까지 줄어 이름이 한 글자씩 꺾였다.
 *
 * ☆와 알림은 두 배치에서 같은 자리라 한 번만 그린다(☆ 코치 마크가 둘이 되지 않게). 나머지는 폭에 따라 한쪽만
 * 보이게 CSS로 가른다 — 뷰포트를 JS로 읽어 고르면 첫 페인트와 하이드레이션 뒤 모양이 달라 줄이 튄다. 폴백 셸
 * (`SymbolHeaderShellFallback`)도 같은 칸을 같은 폭으로 둔다.
 *
 * 그래서 두 묶음이 함께 마운트되고 `useShareFlow`·`useSymbolHolding`·`AnalysisSettingsMenu`가 두 번 돈다. 감수한 비용이다:
 * 보유 조회는 React Query가 한 요청으로 합치고, 공유 흐름은 누르기 전까지 상태만 들며, 설정 패널은 열릴 때만 그린다.
 */
export function SymbolHeaderControls({
    ticker,
    watchlistLabel,
    settings,
    mailAlertSlot,
}: SymbolHeaderControlsProps) {
    // 알림 버튼이 있는 종목만 "메일로 받기"를 권한다 — 토스트가 그 버튼의 패널을 연다.
    const mailAlertStarOffer = useMailAlertStarOffer(ticker);
    return (
        <div className="flex items-center gap-2">
            <WatchlistToggleButton
                symbol={ticker}
                label={watchlistLabel}
                source="symbol_header"
                successToast
                resolveAddedAction={
                    mailAlertSlot === 'button' ? mailAlertStarOffer : undefined
                }
                showCoachMark
            />
            {mailAlertSlot === 'button' && (
                <MailAlertButton symbol={ticker} name={watchlistLabel} />
            )}
            {mailAlertSlot === 'reserved' && isMailAlertLaunched() && (
                <span aria-hidden="true" className="inline-block size-11" />
            )}
            {/* 헤더 ★·홈 카드·`/watchlist`의 "최근 본" 탭 기록. 그리는 것은 없다. */}
            <RecordRecentSymbol symbol={ticker} label={watchlistLabel} />
            <div className="hidden items-center gap-2 sm:flex">
                <PortfolioChipMounted symbol={ticker} />
                <ShareButton />
                <AnalysisSettingsMenu
                    modelId={settings.modelId}
                    allowedModels={settings.allowedModels}
                    unavailableModels={settings.unavailableModels}
                    handleModelChange={settings.handleModelChange}
                    reasoning={settings.reasoning}
                    setReasoning={settings.setReasoning}
                    canUseReasoning={settings.canUseReasoning}
                    isReasoningSupported={settings.isReasoningSupported}
                    openSignupNudge={settings.openSignupNudge}
                />
            </div>
            <div className="sm:hidden">
                <SymbolMoreMenu ticker={ticker} settings={settings} />
            </div>
        </div>
    );
}
