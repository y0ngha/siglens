'use client';

import type { Timeframe } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import type { CSSProperties, ReactNode } from 'react';
import { BUTTON_OUTLINE, TOUCH_TARGET_44 } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { TimeframeSelector } from '@/widgets/chart/TimeframeSelector';
import { PEEK_RESERVE_CSS } from '../../constants/mobileSheet';
import { usePeekBandTooThin } from '../../hooks/usePeekBandTooThin';
import type { HeaderDisplayName } from '../../utils/headerDisplayName';
import { SymbolNameContent } from '../header/SymbolBreadcrumb';

/** 띠 높이 탐침 — 차트 예약과 같은 식이라 실제 PEEK 띠 높이를 따라간다(`usePeekBandTooThin`). */
const PEEK_PROBE_STYLE = {
    '--peek-reserve': PEEK_RESERVE_CSS,
} as CSSProperties;

/**
 * "분석 전체 보기"(모바일 전용, PEEK 띠가 44px보다 얇을 때만). 보조 액션이라 `BUTTON_OUTLINE`이고, h1과 같은 줄에 놓이므로 보이는 높이는 26px로
 * 둔다 — 36px로 키우면 이 줄이 높아져 그만큼 차트가 줄어든다. `TOUCH_TARGET_44`가 위로 넓히고, 아래는 봉 주기 칩의
 * 누름 영역과 맞닿아 칩이 먼저 잡는다(390×664 실측: 35px, 보이는 상자 전체는 이 버튼이 잡는다).
 */
const OPEN_SHEET_BUTTON = cn(
    BUTTON_OUTLINE,
    TOUCH_TARGET_44,
    'h-6.5 shrink-0 px-2.5 text-xs whitespace-nowrap md:hidden'
);

interface ChartTimeframeBarProps {
    /** h1에 들어가는 종목 표시명(예: "애플, Apple Inc. (AAPL)"). `headingName`이 없을 때 그대로 그린다. */
    displayName: string;
    /**
     * 같은 이름의 조각(`resolveHeaderDisplayName`). 있으면 헤더 브레드크럼처럼 모바일에서 영문명·티커를 숨겨 h1이
     * 한 줄에 들게 한다. DOM 글자는 `displayName`과 같다.
     */
    headingName?: HeaderDisplayName;
    /** 대문자 티커(`headingName`과 함께 쓴다). */
    ticker: string;
    /** h1과 같은 행의 서버 렌더 배지. 없으면 자리도 잡지 않는다. */
    headingBadge?: ReactNode;
    /** 셀렉터에 보여줄 타임프레임(클릭 즉시 바뀐다). */
    timeframe: Timeframe;
    onTimeframeChange: (next: Timeframe) => void;
    isFreeTier: boolean;
    isTierHydrated: boolean;
    /** 종목의 시장 프로필이 허용하는 프레임(셀렉터 버튼 목록). */
    timeframes: readonly Timeframe[];
    /** 비회원이 잠긴 시간 프레임을 눌렀을 때 — 가입 안내 모달을 연다. */
    onLockedTimeframeClick: () => void;
    /** 모바일 분석 시트를 FULL로 연다. */
    onOpenAnalysisSheet: () => void;
}

/**
 * 차트 탭 상단 한 줄 — 페이지 h1과 타임프레임 셀렉터(모바일은 PEEK 띠가 얇을 때 "분석 전체 보기" 버튼도).
 *
 * 이 바는 아래 차트/AI 레일 2-pane에 정렬한다 — 자기가 제어하는 대상이 그쪽이다. `px-4`면 h1은
 * 캔버스 좌단에서 16px, 셀렉터 우단은 레일 우단(vw−16)과 같은 선에 놓인다. 위의 브레드크럼·탭도
 * 같은 전폭 `px-4`를 쓴다 — 두 값은 함께 움직여야 한다(`SymbolLayoutHeader`).
 *
 * h1은 차트 페이지의 유일한 가시 h1이다. 차트+AI가 첫 뷰포트를 채우는 구성이라 본문에 별도 블록을
 * 얹지 않고 이 행에 짧은 한 줄로 둔다(좁은 화면에서는 두 줄까지 감기고 sm 이상은 말줄임).
 */
export function ChartTimeframeBar({
    displayName,
    headingName,
    ticker,
    headingBadge,
    timeframe,
    onTimeframeChange,
    isFreeTier,
    isTierHydrated,
    timeframes,
    onLockedTimeframeClick,
    onOpenAnalysisSheet,
}: ChartTimeframeBarProps) {
    const t = useTranslations('views.symbol');
    const tAnalysis = useTranslations('widgets.analysis');
    const { isThin: isPeekBandThin, probeRef: peekProbeRef } =
        usePeekBandTooThin();
    return (
        <div className="relative border-b border-secondary-700 px-4 py-2 sm:py-1.5">
            <span
                ref={peekProbeRef}
                aria-hidden="true"
                style={PEEK_PROBE_STYLE}
                className="pointer-events-none invisible absolute top-0 left-0 h-(--peek-reserve) w-0 md:hidden"
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <div className="flex min-w-0 items-center gap-2">
                    <h1 className="line-clamp-2 min-w-0 text-sm font-semibold text-secondary-50 sm:line-clamp-none sm:truncate sm:text-base">
                        {/* "차트 분석"은 한 덩어리로 줄을 바꾼다 — "분석"만 다음 줄로 떨어지지 않게(360px 실측). */}
                        {t.rich('chartPageHeading.heading', {
                            v0: displayName,
                            name: chunks =>
                                headingName === undefined ? (
                                    chunks
                                ) : (
                                    <SymbolNameContent
                                        ticker={ticker}
                                        name={headingName}
                                        variant="heading"
                                    />
                                ),
                            nowrap: chunks => (
                                <span className="whitespace-nowrap">
                                    {chunks}
                                </span>
                            ),
                        })}
                    </h1>
                    {/* 증자·희석 배지는 h1과 **같은 행**에 둔다. 모바일은 첫 뷰포트 높이를 차트 행과
                        나눠 쓰므로 따로 한 줄을 쓰면 차트가 그만큼 줄어든다. 대신 폭을 나눈다 — 배지는
                        `min-w-0`·truncate로 줄어들고(모바일 최대 절반), 전체 문구는 링크의 접근 가능한
                        이름과 `title`에 그대로 있다. */}
                    {headingBadge}
                    {/*
                     * 분석 시트를 여는 명시적 버튼(모바일 전용).
                     *
                     * 이게 없으면 시트를 여는 유일한 방법이 PEEK 띠를 잡고 드래그하는 것뿐이다.
                     * 띠 높이는 `snap − PEEK_VISIBLE_OFFSET`인데 시트는 `97svh` 고정이고 vaul은
                     * 오프셋을 `window.innerHeight`로 잡아, 모바일 툴바가 접혀 innerHeight가 svh보다
                     * 커지면 띠가 얇아지다 0에 수렴한다 — 그러면 AI 분석 패널에 접근할 수 없다.
                     * 이 버튼은 시트 밖(항상 보이는 타임프레임 바)에 있어 띠 높이와 무관하다.
                     *
                     * 세로 공간을 새로 쓰지 않도록 h1과 같은 행의 남는 폭에 둔다. 띠가 엄지로 잡을 만하면
                     * (44px 이상) 띠의 같은 이름 버튼과 겹치므로 숨기고 h1에 폭을 돌려준다.
                     */}
                    {isPeekBandThin && (
                        <button
                            type="button"
                            onClick={onOpenAnalysisSheet}
                            className={OPEN_SHEET_BUTTON}
                        >
                            {tAnalysis('peekBar.open')}
                        </button>
                    )}
                </div>
                <TimeframeSelector
                    value={timeframe}
                    onChange={onTimeframeChange}
                    isFreeTier={isFreeTier}
                    isTierHydrated={isTierHydrated}
                    timeframes={timeframes}
                    onLockedClick={onLockedTimeframeClick}
                />
            </div>
        </div>
    );
}
