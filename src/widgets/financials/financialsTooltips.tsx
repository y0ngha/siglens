/**
 * Shared tooltip JSX for financials-page metrics.
 *
 * Tooltip copy for financial statement terms used across
 * IncomeStatementSection, BalanceSheetSection, CashFlowSection,
 * GrowthAnalysisSection, and the scorecard's MetricRow. Centralising here
 * prevents silent drift when a term appears in multiple sections and one site
 * is reworded while the others are forgotten.
 *
 * House style: `~이에요`체, 정의→해석→임계값, 2–4문장, fits `max-w-xs`.
 *
 * These are pure JSX fragments (no DST / time-dependent logic), so they
 * are safe as module-level constants — no `'use client'` directive needed here.
 * The `InfoTooltip` wrapper each section passes them into is already
 * `'use client'`.
 */

import { TooltipParagraphs } from '@/shared/ui/TooltipParagraphs';

export const FcfTooltip = (
    <TooltipParagraphs namespace="widgets.financials" tooltipKey="fcf" />
);

export const NetDebtTooltip = (
    <TooltipParagraphs namespace="widgets.financials" tooltipKey="netDebt" />
);

/** 일부 기간만 공급자의 값(core `readNetDebt`의 `basis: 'provider'`)인 줄의 도움말. */
export const NetDebtMixedTooltip = (
    <TooltipParagraphs
        namespace="widgets.financials"
        tooltipKey="netDebtMixed"
    />
);

/** 보이는 기간이 모두 공급자의 값인 줄의 도움말. */
export const NetDebtProviderTooltip = (
    <TooltipParagraphs
        namespace="widgets.financials"
        tooltipKey="netDebtProvider"
    />
);

export const CapExTooltip = (
    <TooltipParagraphs namespace="widgets.financials" tooltipKey="capex" />
);

export const FcfMarginTooltip = (
    <TooltipParagraphs namespace="widgets.financials" tooltipKey="fcfMargin" />
);

export const GrossMarginTooltip = (
    <TooltipParagraphs
        namespace="widgets.financials"
        tooltipKey="grossMargin"
    />
);

export const AccrualRatioTooltip = (
    <TooltipParagraphs
        namespace="widgets.financials"
        tooltipKey="accrualRatio"
    />
);
