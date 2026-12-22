'use client';

import type { Timeframe } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { TimeframeSelect } from '@/widgets/chart/TimeframeSelect';
import { TimeframeSelector } from '@/widgets/chart/TimeframeSelector';
import type { HeaderDisplayName } from '../../utils/headerDisplayName';
import { SymbolNameContent } from '../header/SymbolBreadcrumb';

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
    /** 큰 현재가(`ChartQuoteLine`). 봉이 늦게 와도 자리는 미리 잡는다. */
    quote: ReactNode;
    /** 셀렉터에 보여줄 타임프레임(클릭 즉시 바뀐다). */
    timeframe: Timeframe;
    onTimeframeChange: (next: Timeframe) => void;
    isFreeTier: boolean;
    isTierHydrated: boolean;
    /** 종목의 시장 프로필이 허용하는 프레임(셀렉터 버튼 목록). */
    timeframes: readonly Timeframe[];
    /** 비회원이 잠긴 시간 프레임을 눌렀을 때 — 가입 안내 모달을 연다. */
    onLockedTimeframeClick: () => void;
}

/**
 * 차트 탭 상단 — 큰 현재가, 페이지 h1, 타임프레임 셀렉터(sm 미만은 선택 상자, sm부터는 칩 줄).
 *
 * 이 바는 아래 차트/AI 레일 2-pane에 정렬한다 — 자기가 제어하는 대상이 그쪽이다. `px-4`면 h1은
 * 캔버스 좌단에서 16px, 셀렉터 우단은 레일 우단(vw−16)과 같은 선에 놓인다. 위의 브레드크럼·탭도
 * 같은 전폭 `px-4`를 쓴다 — 두 값은 함께 움직여야 한다(`SymbolLayoutHeader`).
 *
 * 종목을 연 사람이 가장 먼저 찾는 것은 지금 얼마인지다. 그래서 `lg` 미만에서는 현재가가 윗줄에 크게 서고 h1은 그 아래 작은 한
 * 줄이다. `lg`부터는 h1 옆에 나란히 둔다. DOM 순서는 늘 h1이 먼저다. h1은 차트 페이지의 유일한 가시 h1이고, 이름은 바로 위
 * 종목 머리에 크게 있으므로 좁으면 말줄임한다.
 * 분석으로 가는 길은 화면 아래 액션 바(`ChartMobileActionBar`)가 맡는다.
 */
export function ChartTimeframeBar({
    displayName,
    headingName,
    ticker,
    headingBadge,
    quote,
    timeframe,
    onTimeframeChange,
    isFreeTier,
    isTierHydrated,
    timeframes,
    onLockedTimeframeClick,
}: ChartTimeframeBarProps) {
    const t = useTranslations('views.symbol');
    const selectorProps = {
        value: timeframe,
        onChange: onTimeframeChange,
        isFreeTier,
        isTierHydrated,
        timeframes,
        onLockedClick: onLockedTimeframeClick,
    };
    return (
        <div className="border-b border-secondary-700 px-4 py-2 sm:py-1.5">
            <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-col-reverse gap-0.5 lg:flex-row lg:items-center lg:gap-4">
                    <div className="flex min-w-0 items-center gap-2">
                        <h1 className="min-w-0 truncate text-xs font-medium text-secondary-300 lg:text-base lg:font-semibold lg:text-secondary-50">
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
                            나눠 쓰므로 따로 한 줄을 쓰면 차트가 그만큼 아래로 밀린다. 대신 폭을 나눈다 — 배지는
                            `min-w-0`·truncate로 줄어들고(모바일 최대 절반), 전체 문구는 링크의 접근 가능한
                            이름과 `title`에 그대로 있다. */}
                        {headingBadge}
                    </div>
                    <div className="flex h-8 shrink-0 items-center">
                        {quote}
                    </div>
                </div>
                <TimeframeSelect {...selectorProps} className="sm:hidden" />
                <div className="hidden sm:block">
                    <TimeframeSelector {...selectorProps} />
                </div>
            </div>
        </div>
    );
}
