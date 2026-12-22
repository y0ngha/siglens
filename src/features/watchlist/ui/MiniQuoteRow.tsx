'use client';

import { useTranslations } from 'next-intl';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import {
    formatCurrencyForSymbol,
    formatSignedPercent,
    signColorClass,
} from '@/shared/lib/priceFormat';
import { PLACEHOLDER_ON_CARD } from '@/shared/lib/surfaceStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import type { WatchlistPreviewItem } from '../hooks/useWatchlistPreview';
import { useWatchlistQuote } from '../hooks/useWatchlistQuote';
import { Sparkline } from './Sparkline';

interface MiniQuoteProps {
    symbol: string;
    /** false면 시세를 요청하지 않고 자리표시자를 그린다(팝오버가 닫혀 있는 동안 등). */
    enabled: boolean;
    align?: 'end' | 'start';
}

/** 가격 + 등락률 두 줄. 행과 홈 카드가 함께 쓴다. */
export function MiniQuote({ symbol, enabled, align = 'end' }: MiniQuoteProps) {
    const t = useTranslations('features.watchlist');
    const locale = useResolvedLocale();
    const { quote, isSettled } = useWatchlistQuote(symbol, enabled);
    const alignClass = align === 'end' ? 'items-end text-right' : 'items-start';

    if (!isSettled) {
        return (
            <span
                aria-hidden="true"
                className={cn('flex flex-col gap-1.5', alignClass)}
            >
                <span
                    className={cn(
                        'h-4 w-16 animate-pulse rounded',
                        PLACEHOLDER_ON_CARD
                    )}
                />
                <span
                    className={cn(
                        'h-3 w-10 animate-pulse rounded',
                        PLACEHOLDER_ON_CARD
                    )}
                />
            </span>
        );
    }
    if (quote === null) {
        return (
            <span className="text-xs text-secondary-400">
                {t('section.quoteUnavailable')}
            </span>
        );
    }
    return (
        <span className={cn('flex flex-col tabular-nums', alignClass)}>
            <span className="text-sm font-semibold text-secondary-50">
                {formatCurrencyForSymbol(quote.price, symbol, locale)}
            </span>
            {quote.changePct !== null && (
                <span
                    className={cn(
                        'text-xs font-medium',
                        signColorClass(quote.changePct)
                    )}
                >
                    {formatSignedPercent(quote.changePct)}
                </span>
            )}
        </span>
    );
}

interface MiniTrendProps {
    symbol: string;
    enabled: boolean;
    className?: string;
}

/** 미니 차트. 시세와 같은 쿼리 키라 추가 요청이 없다. */
export function MiniTrend({ symbol, enabled, className }: MiniTrendProps) {
    const { quote } = useWatchlistQuote(symbol, enabled);
    if (quote === null)
        return (
            <span
                aria-hidden="true"
                className={cn('h-6 w-16 shrink-0', className)}
            />
        );
    return (
        <Sparkline
            values={quote.trend}
            className={cn(signColorClass(quote.changePct ?? 0), className)}
        />
    );
}

/** 0.05% 미만이 "0.0"으로 반올림돼 닿은 것처럼 읽히지 않게 한다. */
function distanceText(percent: number): string {
    return percent < 0.1 ? '<0.1' : percent.toFixed(1);
}

/** 행이 심볼 옆에 붙이는 분석 요약. */
export interface MiniOutlookProps {
    /** 흐름 한 단어(강세·약세·보합). 홈 카드만 넘긴다. */
    trendLabel?: string | null;
    /** 저장된 분석의 저항선 가격. 등급이 가렸거나 없으면 `null`. */
    resistance?: number | null;
}

interface SymbolWithTrendProps extends MiniOutlookProps {
    symbol: string;
    quotesEnabled: boolean;
    className?: string;
}

/**
 * 심볼 줄. 저항선이 현재가 위에 있으면 남은 거리를, 아니면 흐름 단어를 같은 줄 끝에 붙인다 — 줄이 이미 있으므로 늦게
 * 와도 행 높이가 바뀌지 않는다. 색은 싣지 않는다. 옆의 등락률이 이미 방향 색을 쓰므로(오늘 하락, 흐름 강세처럼) 두 색이
 * 다투지 않게 한다.
 */
export function SymbolWithTrend({
    symbol,
    quotesEnabled,
    trendLabel = null,
    resistance = null,
    className,
}: SymbolWithTrendProps) {
    const t = useTranslations('features.watchlist');
    const { quote } = useWatchlistQuote(symbol, quotesEnabled);
    const price = quote?.price ?? 0;
    const label =
        resistance !== null && price > 0 && resistance > price
            ? t('home.toResistance', {
                  percent: distanceText(((resistance - price) / price) * 100),
              })
            : trendLabel;
    return (
        <span className={cn('flex min-w-0 items-baseline gap-2', className)}>
            <span className="shrink-0 font-mono text-xs text-secondary-400">
                {symbol}
            </span>
            {label !== null && (
                <span className="truncate text-xs text-secondary-300">
                    {label}
                </span>
            )}
        </span>
    );
}

interface MiniQuoteRowProps extends MiniOutlookProps {
    item: WatchlistPreviewItem;
    quotesEnabled: boolean;
    onNavigate?: () => void;
}

/** 헤더 팝오버·모바일 시트·홈 모바일 카드의 한 행. 행 전체가 종목 페이지 링크다. */
export function MiniQuoteRow({
    item,
    quotesEnabled,
    onNavigate,
    trendLabel,
    resistance,
}: MiniQuoteRowProps) {
    return (
        <li>
            <Link
                href={`/${item.symbol}`}
                prefetch={false}
                onClick={onNavigate}
                className="flex min-h-14 touch-manipulation items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-secondary-700/40 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            >
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-secondary-50">
                        {item.name}
                    </span>
                    <SymbolWithTrend
                        symbol={item.symbol}
                        quotesEnabled={quotesEnabled}
                        trendLabel={trendLabel}
                        resistance={resistance}
                        className="mt-0.5"
                    />
                </span>
                <MiniTrend symbol={item.symbol} enabled={quotesEnabled} />
                <span className="w-24 shrink-0">
                    <MiniQuote symbol={item.symbol} enabled={quotesEnabled} />
                </span>
            </Link>
        </li>
    );
}
