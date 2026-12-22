'use client';

import type { Timeframe } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { useBars } from '@/entities/bars/hooks/useBars';
import { buildTechnicalFacts } from '@/entities/bars/lib/technicalFacts';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { cn } from '@/shared/lib/cn';
import {
    formatPrice,
    formatPriceChange,
    formatSignedPercent,
} from '@/shared/lib/priceFormat';

/** 등락률 소수 자릿수 — 기술적 사실 요약(`formatVisibleChange`)의 현재가 줄과 같다. */
const CHANGE_FRACTION_DIGITS = 2;

interface ChartQuoteLineProps {
    symbol: string;
    timeframe: Timeframe;
    fmpSymbol?: string;
    marketProfile: MarketProfileId;
}

/**
 * 차트 탭 제목 줄의 큰 현재가와 전일 대비 등락률. 종목을 연 사람이 가장 먼저 찾는 숫자라 첫 줄에 크게 둔다. 다른 탭은 종목
 * 머리가 마지막 마감 세션의 종가를 같은 크기로 보인다(`SymbolHeaderPrice`).
 *
 * 차트와 같은 봉 캐시를 구독만 한다(`refetchEnabled: false`) — 재조회는 `ChartContent`가 맡으므로 시세 요청이 늘지 않고, 아래
 * 가격 줄의 "지금"과 값이 어긋나지 않는다. 봉이 없으면 suspend하므로 호출부가 경계를 둔다.
 *
 * 등락률은 일봉에서만 붙인다: 다른 주기의 마지막 두 봉 차이는 "전일 대비"가 아니다. 값은 기술적 사실 요약의 "현재가" 줄과 같은
 * 계산(`buildTechnicalFacts`)이다. 통화와 자릿수는 시장 프로필의 가격 형식(크립토의 동적 자릿수 포함)을 따른다. 방향은 색(상승 틸,
 * 하락 레드, DS-2)만이 아니라 부호와 화살표로도 보인다. 스크린리더에는 한 문장(현재가, 전일 대비)으로 읽힌다.
 */
export function ChartQuoteLine({
    symbol,
    timeframe,
    fmpSymbol,
    marketProfile,
}: ChartQuoteLineProps) {
    const t = useTranslations('views.symbol.chartQuote');
    const tMisc = useTranslations('shared.ui.misc');
    const { bars, indicators } = useBars({
        symbol,
        timeframe,
        fmpSymbol,
        refetchEnabled: false,
    });
    const facts = buildTechnicalFacts(bars, indicators);
    if (facts === null) return null;

    const priceText = formatPrice(
        facts.lastClose,
        getDescriptor(marketProfile).priceFormat
    );
    const price = (
        <span className="text-2xl font-semibold text-secondary-50 lg:text-xl">
            {priceText}
        </span>
    );
    if (timeframe !== '1Day') {
        return (
            <span data-chart-quote className="whitespace-nowrap tabular-nums">
                {price}
            </span>
        );
    }
    const isFlat = facts.changePercent === 0;
    const change = formatPriceChange(facts.changePercent);
    const percentText = isFlat
        ? tMisc('flatChange')
        : formatSignedPercent(facts.changePercent, CHANGE_FRACTION_DIGITS);

    return (
        <span
            data-chart-quote
            className="flex items-baseline gap-2 whitespace-nowrap tabular-nums"
        >
            <span className="sr-only">
                {t('srLabel', { price: priceText, change: percentText })}
            </span>
            <span aria-hidden="true">{price}</span>
            <span
                aria-hidden="true"
                className={cn(
                    'text-sm font-medium',
                    isFlat ? 'text-secondary-300' : change.colorClass
                )}
            >
                {!isFlat && `${change.arrow} `}
                {percentText}
            </span>
        </span>
    );
}
