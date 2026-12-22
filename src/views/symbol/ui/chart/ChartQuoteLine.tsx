'use client';

import type { Bar, IndicatorResult, Timeframe } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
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
    /** 차트가 이미 받은 정규장 봉. 새 시세 요청을 만들지 않는다. */
    bars: readonly Bar[];
    indicators: IndicatorResult;
    timeframe: Timeframe;
    marketProfile: MarketProfileId;
}

/**
 * 차트 제목 줄(`StockChart` 헤더 띠 왼쪽 슬롯)의 현재가와 전일 대비 등락률.
 *
 * 값은 차트가 받은 일봉의 마지막 두 봉에서 낸다 — 기술적 사실 요약의 "현재가" 줄과 같은 계산(`buildTechnicalFacts`)이라
 * 두 자리가 어긋나지 않는다. 그래서 일봉 차트에서만 그린다: 다른 주기의 마지막 두 봉 차이는 "전일 대비"가 아니다.
 * 다른 탭은 종목 머리가 마지막 마감 세션의 종가를 보인다(`SymbolHeaderPrice`). 레이아웃은 차트의 봉 캐시를 읽을 수 없어
 * 두 자리를 하나로 합치지 않는다.
 *
 * 통화와 자릿수는 시장 프로필의 가격 형식(`currencyForSymbol`과 같은 레지스트리, 크립토의 동적 자릿수 포함)을 따른다.
 * 방향은 색(상승 틸, 하락 레드, DS-2)만이 아니라 부호와 화살표로도 보인다. 숫자는 `tabular-nums`.
 * 줄은 `shrink-0`이라 좁은 폭에서는 옆의 시간외 시세 줄(접두 문구부터 말줄임)이 먼저 줄어든다(DS-18).
 * 스크린리더에는 한 문장(현재가, 전일 대비)으로 읽힌다.
 */
export function ChartQuoteLine({
    bars,
    indicators,
    timeframe,
    marketProfile,
}: ChartQuoteLineProps) {
    const t = useTranslations('views.symbol.chartQuote');
    const tMisc = useTranslations('shared.ui.misc');
    if (timeframe !== '1Day') return null;
    const facts = buildTechnicalFacts(bars, indicators);
    if (facts === null) return null;

    const priceText = formatPrice(
        facts.lastClose,
        getDescriptor(marketProfile).priceFormat
    );
    const isFlat = facts.changePercent === 0;
    const change = formatPriceChange(facts.changePercent);
    const percentText = isFlat
        ? tMisc('flatChange')
        : formatSignedPercent(facts.changePercent, CHANGE_FRACTION_DIGITS);

    return (
        <span
            data-chart-quote
            className="flex shrink-0 items-center gap-1 text-xs whitespace-nowrap tabular-nums"
        >
            <span className="sr-only">
                {t('srLabel', { price: priceText, change: percentText })}
            </span>
            <span aria-hidden className="font-medium text-secondary-100">
                {priceText}
            </span>
            <span
                aria-hidden
                className={cn(
                    isFlat ? 'text-secondary-300' : change.colorClass
                )}
            >
                {!isFlat && `${change.arrow} `}
                {percentText}
            </span>
        </span>
    );
}
