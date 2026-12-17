/**
 * Pure helpers that turn a stored technical analysis (already masked to the free
 * tier by the caller) into the excerpt card shown on `/lp/stock-analysis`.
 * Display-only selection of already generated text; no analysis logic lives here.
 */
import type { Trend } from '@y0ngha/siglens-core';
import { readSnapshotBasis } from '@/entities/seo-snapshot/lib/snapshotBasis';
import { narrowTechnicalContent } from '@/entities/seo-snapshot/lib/technicalContent';
import {
    formatSnapshotAsOf,
    resolveSnapshotAsOf,
} from '@/shared/lib/formatSnapshotAsOf';
import { SITE_URL } from '@/shared/lib/seo';
import { clampAtSentenceBoundary } from '@/shared/lib/seoSnapshotDescription';
import { lpCopyViolations } from './lpCopyRules';
import type { LpAnalysisSubject, LpRealAnalysis } from './types';

/** Excerpt budget in code points: the lead paragraph plus the second only when both fit. */
export const LP_EXCERPT_MAX_CHARS = 420;

/** Same values as `shared.enumLabel.trend.*` in `messages/ko.json` (a test pins them). */
export const LP_TREND_LABEL: Record<Trend, string> = {
    bullish: '강세',
    bearish: '약세',
    neutral: '보합',
};

const AS_OF_SUFFIX: Record<LpAnalysisSubject['marketProfile'], string> = {
    'us-equity': '미국 장 마감 기준',
    'kr-equity': '국내 장 마감 기준',
};

/** Splits plain prose into paragraphs the way `PlainAnalysisView` does. */
export function splitPlainParagraphs(plain: string): string[] {
    return plain
        .split(/\n\s*\n/)
        .map(p => p.trim())
        .filter(p => p.length > 0);
}

/**
 * The lead paragraph (clamped at a sentence end) plus the second paragraph only
 * if the total stays within {@link LP_EXCERPT_MAX_CHARS}. Only the first two
 * paragraphs are considered, and any that breaks the ad copy rules is dropped.
 */
export function selectLpExcerpt(paragraphs: readonly string[]): string[] {
    const [lead, second] = paragraphs
        .slice(0, 2)
        .filter(p => lpCopyViolations(p).length === 0);
    if (lead === undefined) return [];
    const clamped = clampAtSentenceBoundary(lead, LP_EXCERPT_MAX_CHARS);
    // A clamped lead has lost its tail, so appending the second paragraph
    // would skip text in the middle: only an intact lead may be followed.
    const leadIntact = clamped === lead;
    if (
        leadIntact &&
        second !== undefined &&
        [...clamped].length + [...second].length <= LP_EXCERPT_MAX_CHARS
    ) {
        return [clamped, second];
    }
    return [clamped];
}

/**
 * A stored technical analysis: the free-tier-masked result body and the time the
 * row was written. There is no plain-language rewrite here, so the excerpt is cut
 * from the analysis `summary`.
 */
export interface LpAnalysisSource {
    content: unknown;
    generatedAt: Date;
}

/**
 * Builds one card from a stored technical analysis, or `null` when it cannot
 * back an honest card (no analysis, corrupt content, no summary prose, every
 * leading paragraph rejected, or no resolvable data date).
 */
export function buildLpRealAnalysis(
    subject: LpAnalysisSubject,
    source: LpAnalysisSource | undefined
): LpRealAnalysis | null {
    if (source === undefined) return null;
    const content = narrowTechnicalContent(source.content);
    if (content === null) return null;

    const paragraphs = selectLpExcerpt(splitPlainParagraphs(content.summary));
    if (paragraphs.length === 0) return null;

    const basis = readSnapshotBasis(source.content);
    const resolved = resolveSnapshotAsOf(
        {
            barTimeMs: basis.barTimeMs,
            analyzedAtMs: basis.analyzedAtMs,
            generatedAtMs: source.generatedAt.getTime(),
        },
        subject.marketProfile
    );
    if (resolved === null) return null;
    const formatted = formatSnapshotAsOf(
        resolved.instant,
        subject.marketProfile,
        'ko'
    );
    if (formatted === null) return null;

    return {
        symbol: subject.symbol,
        name: subject.name,
        href: `${SITE_URL}/${subject.symbol}`,
        trendLabel:
            content.trend === null ? null : LP_TREND_LABEL[content.trend],
        asOfIso: resolved.instant.toISOString(),
        asOfLabel: `${formatted} ${AS_OF_SUFFIX[subject.marketProfile]}`,
        paragraphs,
    };
}
