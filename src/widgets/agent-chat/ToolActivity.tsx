'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState, type ComponentType, type ReactNode } from 'react';
import type { ToolActivityItem } from '@/features/agent-chat/model/types';
import { TOUCH_TARGET_44 } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import {
    BankIcon,
    BookIcon,
    BuildingIcon,
    CandlesIcon,
    CheckIcon,
    ChevronDownIcon,
    FileIcon,
    FlowsIcon,
    GaugeIcon,
    GridIcon,
    HistoryIcon,
    SwingIcon,
    GavelIcon,
    GlobeIcon,
    LayersIcon,
    NewsIcon,
    OptionsIcon,
    PortfolioIcon,
    QuoteIcon,
    RefreshIcon,
    SearchIcon,
    SpeechIcon,
    SparkIcon,
    StarIcon,
} from '@/shared/ui/StrokeIcons';
import { toolResultError } from './utils/toolSummary';

type IconComponent = ComponentType<{ className?: string }>;

const ICON: Record<string, IconComponent> = {
    search_ticker: SearchIcon,
    get_quote: QuoteIcon,
    get_bars_indicators: CandlesIcon,
    get_cached_analysis: SparkIcon,
    run_fresh_analysis: RefreshIcon,
    get_news: NewsIcon,
    get_options_summary: OptionsIcon,
    get_my_portfolio: PortfolioIcon,
    web_search: GlobeIcon,
    get_fundamentals: BuildingIcon,
    get_market_overview: LayersIcon,
    get_economy: BankIcon,
    get_congress_trades: GavelIcon,
    get_investor_flows: FlowsIcon,
    get_guide: BookIcon,
    get_analyst_views: StarIcon,
    get_macro_quotes: GaugeIcon,
    get_company_filings: FileIcon,
    get_x_posts: SpeechIcon,
    get_theme_snapshot: GridIcon,
    get_index_history_stats: HistoryIcon,
    get_swing_history: SwingIcon,
    get_price_stats: GaugeIcon,
    get_etf_profile: LayersIcon,
    get_market_movers: FlowsIcon,
    get_market_calendar: HistoryIcon,
    get_intraday_window_stats: CandlesIcon,
    calculate: GridIcon,
};

/** What the call was about — the symbol(s) or the search query, never raw JSON. */
function subject(item: ToolActivityItem): string {
    const { args } = item;
    if (typeof args.symbol === 'string') return args.symbol;
    if (Array.isArray(args.symbols))
        return (args.symbols as unknown[])
            .filter(s => typeof s === 'string')
            .join(', ');
    if (typeof args.query === 'string') return `“${args.query}”`;
    if (typeof args.theme === 'string') return args.theme;
    if (typeof args.index === 'string') return args.index;
    return '';
}

/** A lookup a guest was refused (core/executor `{"error":"login_required"}`) — not a failure. */
const needsLogin = (item: ToolActivityItem): boolean =>
    item.status === 'error' &&
    toolResultError(item.summary) === 'login_required';

/**
 * The data behind one answer, folded into one quiet line ("checked 3 kinds
 * of data (3.2s)") the way chat products show their work; tapping it lists
 * what was checked. Tools are named in
 * the reader's language — the internal function names (`get_quote`) are an
 * implementation detail and read as leaked plumbing in an answer. Expanding
 * lists each lookup with what it was about and how long it took; raw tool
 * payloads are never shown.
 */
export function ToolActivity({
    tools,
}: {
    readonly tools: ToolActivityItem[];
}) {
    const t = useTranslations('widgets.agent-chat');
    const [open, setOpen] = useState(false);
    if (tools.length === 0) return null;
    // Built inside the component so each label is a real `t()` call the
    // extractor can find.
    const labels: Record<string, string> = {
        search_ticker: t('ToolActivity.toolSearchTicker'),
        get_quote: t('ToolActivity.toolQuote'),
        get_bars_indicators: t('ToolActivity.toolBars'),
        get_cached_analysis: t('ToolActivity.toolAnalysis'),
        run_fresh_analysis: t('ToolActivity.toolFreshAnalysis'),
        get_news: t('ToolActivity.toolNews'),
        get_options_summary: t('ToolActivity.toolOptions'),
        get_my_portfolio: t('ToolActivity.toolPortfolio'),
        web_search: t('ToolActivity.toolWebSearch'),
        get_fundamentals: t('ToolActivity.toolFundamentals'),
        get_market_overview: t('ToolActivity.toolMarketOverview'),
        get_economy: t('ToolActivity.toolEconomy'),
        get_congress_trades: t('ToolActivity.toolCongressTrades'),
        get_investor_flows: t('ToolActivity.toolInvestorFlows'),
        get_guide: t('ToolActivity.toolGuide'),
        get_analyst_views: t('ToolActivity.toolAnalystViews'),
        get_macro_quotes: t('ToolActivity.toolMacroQuotes'),
        get_company_filings: t('ToolActivity.toolCompanyFilings'),
        get_x_posts: t('ToolActivity.toolXPosts'),
        get_theme_snapshot: t('ToolActivity.toolThemeSnapshot'),
        get_index_history_stats: t('ToolActivity.toolIndexHistory'),
        get_swing_history: t('ToolActivity.toolSwingHistory'),
        get_price_stats: t('ToolActivity.toolPriceStats'),
        get_etf_profile: t('ToolActivity.toolEtfProfile'),
        get_market_movers: t('ToolActivity.toolMarketMovers'),
        get_market_calendar: t('ToolActivity.toolMarketCalendar'),
        get_intraday_window_stats: t('ToolActivity.toolIntradayWindow'),
        calculate: t('ToolActivity.toolCalculate'),
    };
    // Daily bars also carry the symbol's own fear & greed reading, so the
    // step says so; other timeframes get the plain chart label.
    const labelOf = (item: ToolActivityItem): string =>
        item.name === 'get_bars_indicators' && item.args.timeframe === '1Day'
            ? t('ToolActivity.toolBarsFearGreed')
            : (labels[item.name] ?? t('ToolActivity.toolOther'));
    const seconds = (ms: number): string =>
        t('ToolActivity.seconds', { n: (ms / 1000).toFixed(1) });

    const statusMark = (item: ToolActivityItem): ReactNode => {
        if (item.status === 'running') {
            return (
                <span className="motion-safe:animate-pulse">
                    {t('ToolActivity.inProgress')}
                </span>
            );
        }
        if (needsLogin(item)) {
            return (
                <span className="text-secondary-300">
                    {t('ToolActivity.loginRequired')}
                </span>
            );
        }
        return item.status === 'error' ? (
            <span className="text-ui-warning-text">
                {t('ToolActivity.failed')}
            </span>
        ) : (
            <CheckIcon className="size-3.5 text-ui-success-text" />
        );
    };

    const running = tools.find(item => item.status === 'running');
    const failed = tools.some(
        item => item.status === 'error' && !needsLogin(item)
    );
    const loginNeeded = tools.some(needsLogin);
    const totalMs = tools.reduce((sum, item) => sum + (item.ms ?? 0), 0);
    const fearGreedLabel = t('ToolActivity.toolBarsFearGreed');
    const barsLabel = t('ToolActivity.toolBars');
    // Only lookups that returned data count as "checked"; a failed or
    // login-refused lookup is reported by its own flag instead.
    const allLabels = [
        ...new Set(
            tools
                .filter(item => item.status === 'ok')
                .map(item => labelOf(item))
        ),
    ];
    // The fear-greed chart label already says "chart & indicators", so an
    // intraday chart lookup beside it is not counted as another kind of data.
    const hasFearGreed = allLabels.includes(fearGreedLabel);
    const distinct = allLabels.filter(
        label => !(hasFearGreed && label === barsLabel)
    );
    const checkedText = (): string => {
        if (distinct.length === 0) return t('ToolActivity.checkedNone');
        if (totalMs > 0)
            return t('ToolActivity.checkedCountTime', {
                n: distinct.length,
                time: seconds(totalMs),
            });
        return t('ToolActivity.checkedCount', { n: distinct.length });
    };
    const summary = running
        ? [
              t('ToolActivity.checking', {
                  label: [labelOf(running), subject(running)]
                      .filter(Boolean)
                      .join(' '),
              }),
              running.estimatedSeconds
                  ? t('ToolActivity.aboutSeconds', {
                        n: running.estimatedSeconds,
                    })
                  : '',
          ]
        : [
              checkedText(),
              failed && distinct.length > 0
                  ? t('ToolActivity.partialFailure')
                  : '',
              loginNeeded ? t('ToolActivity.loginRequired') : '',
          ];
    return (
        <div className="mb-3">
            <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                className={cn(
                    TOUCH_TARGET_44,
                    'group/tools inline-flex min-h-8 max-w-full items-center gap-2 rounded px-1.5 py-1 text-xs text-secondary-400 hover:bg-secondary-800 hover:text-secondary-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
                )}
            >
                {/* A failed lookup is warning, not danger, on purpose: the
                    answer below is still written from the lookups that
                    succeeded, and the summary says "some failed". Danger red
                    is reserved for a turn that failed outright (the error
                    banner). */}
                <span
                    aria-hidden="true"
                    className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        running && 'bg-primary-400 motion-safe:animate-pulse',
                        !running && failed && 'bg-ui-warning',
                        !running && !failed && 'bg-ui-success'
                    )}
                />
                <span className="truncate">
                    {summary.filter(Boolean).map((part, i) => (
                        <Fragment key={part}>
                            {i > 0 && (
                                <>
                                    {' '}
                                    <span aria-hidden="true">|</span>{' '}
                                </>
                            )}
                            {part}
                        </Fragment>
                    ))}
                </span>
                <ChevronDownIcon
                    className={cn(
                        'size-3.5 shrink-0 transition-transform motion-reduce:transition-none',
                        open && 'rotate-180'
                    )}
                />
            </button>
            {open ? (
                <ol
                    aria-label={t('ToolActivity.b4c619')}
                    className="mt-1.5 ml-2.5 space-y-1 border-l border-secondary-700 pl-3"
                >
                    {tools.map(item => {
                        const Glyph = ICON[item.name] ?? SearchIcon;
                        return (
                            <li
                                key={item.id}
                                className="flex min-h-7 items-center gap-2 text-xs text-secondary-300"
                            >
                                <Glyph className="size-3.5 shrink-0 text-secondary-400" />
                                <span className="shrink-0 font-medium text-secondary-200">
                                    {labelOf(item)}
                                </span>
                                <span className="min-w-0 truncate text-secondary-400">
                                    {subject(item)}
                                </span>
                                <span className="ml-auto flex shrink-0 items-center gap-1.5 pl-2 text-secondary-400 tabular-nums">
                                    {statusMark(item)}
                                    {item.ms !== undefined
                                        ? seconds(item.ms)
                                        : null}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            ) : null}
        </div>
    );
}
