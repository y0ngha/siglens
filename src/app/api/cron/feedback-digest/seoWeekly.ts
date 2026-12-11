import type { MarketWrapSubscriptionStats } from '@/entities/mail-alert/server/marketWrapStats';
import type { MarketArticleWeeklyRow } from '@/entities/market-article/api/marketArticleRepository';
import { marketArticleSitemapSinceDate } from '@/entities/market-article/lib/isArticleIndexable';
import { seoReasonLabel } from '@/entities/market-article/templates/operator-mail/seoReasonLabels';
import {
    isIssueIndexable,
    isIssuePublic,
    issueSitemapSinceDate,
} from '@/entities/market-issue/lib/issueVisibility';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';

/** `data_only` 비율이 이 값을 넘으면 프롬프트를 고친다(spec §11). */
export const DATA_ONLY_ALERT_RATE = 0.1;

/** 한 종류의 실패 목록에서 메일에 싣는 줄 수. 넘으면 "외 N건"으로 줄인다. */
const MAX_FAILURE_LINES = 8;

export interface HeldBackGuide {
    readonly title: string;
    /** `guide_entries.generation`(jsonb). 모양을 믿지 않고 읽는다. */
    readonly generation: unknown;
}

export interface SeoWeeklyInput {
    readonly now: Date;
    readonly articles: readonly MarketArticleWeeklyRow[];
    readonly issues: {
        readonly published: readonly MarketIssueRecord[];
        readonly retiredCount: number;
    };
    readonly guides: {
        readonly publishedCount: number;
        /** 공개됐지만 SEO 점검에 걸려 noindex인 글(`publishedCount`에 들어 있다). */
        readonly noindex: readonly HeldBackGuide[];
        /** 읽기 감사를 통과하지 못해 공개하지 않은 글. */
        readonly heldBack: readonly HeldBackGuide[];
    };
    readonly marketWrap: MarketWrapSubscriptionStats;
}

/** 종류별 한 줄: 발행 수, 색인 대상 수, noindex 수(발행 - 색인 대상), 사이트맵 수. */
export interface KindCounts {
    readonly label: string;
    readonly published: number;
    readonly indexable: number;
    readonly noindex: number;
    readonly inSitemap: number;
}

export interface SeoFailure {
    readonly label: string;
    readonly reasons: readonly string[];
    readonly similarity: number | null;
}

export interface VerificationStats {
    /** 서술을 시도한 글(장 마감·장 시작 전, 모델이 있는 글). */
    readonly attempted: number;
    readonly published: number;
    readonly dataOnly: number;
    /** 첫 시도에 통과해 발행한 글. */
    readonly firstTryPassed: number;
}

export interface SeoWeeklyReport {
    readonly kinds: readonly KindCounts[];
    readonly failures: readonly SeoFailure[];
    readonly verification: VerificationStats;
    readonly issues: { readonly published: number; readonly retired: number };
    readonly marketWrap: MarketWrapSubscriptionStats;
}

/**
 * 글 종류 × 시장의 집계 단위. 장 시작 전 글은 서술 하한이 낮아(`MARKET_PREOPEN_MIN_NARRATIVE_CHARS`) 마감 글과 색인 비율이 다르다
 * — 시장·종류마다 따로 세어야 하한이 글을 얼마나 색인에 올리고 얼마나 noindex로 남기는지 보인다.
 */
const ARTICLE_KINDS = [
    { kind: 'close', market: 'us', label: '미국 장 마감 글' },
    { kind: 'preopen', market: 'us', label: '미국 장 시작 전 글' },
    { kind: 'close', market: 'kr', label: '한국 장 마감 글' },
    { kind: 'preopen', market: 'kr', label: '한국 장 시작 전 글' },
] as const;

type ArticleKindSpec = (typeof ARTICLE_KINDS)[number];

function articleLabelOf(row: MarketArticleWeeklyRow): string {
    return (
        ARTICLE_KINDS.find(
            spec => spec.kind === row.kind && spec.market === row.market
        )?.label ?? row.kind
    );
}

function reasonsOf(value: unknown): string[] {
    if (!isPlainRecord(value)) return [];
    const seo = value.seo;
    if (!isPlainRecord(seo) || !Array.isArray(seo.reasons)) return [];
    return seo.reasons.filter(
        (reason): reason is string => typeof reason === 'string'
    );
}

function similarityOf(value: unknown): number | null {
    if (!isPlainRecord(value) || !isPlainRecord(value.seo)) return null;
    const { similarity } = value.seo;
    return typeof similarity === 'number' && Number.isFinite(similarity)
        ? similarity
        : null;
}

function attemptCountOf(verification: unknown): number {
    return isPlainRecord(verification) && Array.isArray(verification.attempts)
        ? verification.attempts.length
        : 0;
}

function countArticleKind(
    spec: ArticleKindSpec,
    rows: readonly MarketArticleWeeklyRow[],
    sitemapSinceDate: string
): KindCounts {
    const published = rows.filter(
        row =>
            row.kind === spec.kind &&
            row.market === spec.market &&
            row.status === 'published'
    );
    const indexable = published.filter(row => row.indexable);
    return {
        label: spec.label,
        published: published.length,
        indexable: indexable.length,
        noindex: published.length - indexable.length,
        inSitemap: indexable.filter(row => row.sessionDate >= sitemapSinceDate)
            .length,
    };
}

function articleFailures(
    rows: readonly MarketArticleWeeklyRow[]
): SeoFailure[] {
    return rows
        .filter(row => row.status === 'published' && !row.indexable)
        .map(row => ({
            label: `${articleLabelOf(row)} ${row.sessionDate}`,
            reasons: reasonsOf(row.verification),
            similarity: similarityOf(row.verification),
        }));
}

function issueFailures(issues: readonly MarketIssueRecord[]): SeoFailure[] {
    return issues
        .filter(issue => (issue.verification.seo?.reasons.length ?? 0) > 0)
        .map(issue => ({
            label: `이슈 ${issue.titleKo}`,
            reasons: issue.verification.seo?.reasons ?? [],
            similarity: issue.verification.seo?.similarity ?? null,
        }));
}

/** 공개했지만 SEO 점검에 걸려 noindex인 글: 이유는 발행 때 남긴 `generation.seo`다. */
function noindexGuideFailures(guides: readonly HeldBackGuide[]): SeoFailure[] {
    return guides.map(guide => ({
        label: `생성 해설(공개, noindex) ${guide.title}`,
        reasons: reasonsOf({ seo: seoOf(guide.generation) }),
        similarity: similarityOf({ seo: seoOf(guide.generation) }),
    }));
}

/** 읽기 감사를 통과하지 못해 공개하지 않은 글. 기록에 SEO 이유가 함께 있어도 공개를 막은 것은 감사다. */
function heldBackGuideFailures(guides: readonly HeldBackGuide[]): SeoFailure[] {
    return guides.map(guide => ({
        label: `생성 해설(비공개) ${guide.title}`,
        reasons: ['audit_failed'],
        similarity: null,
    }));
}

function seoOf(generation: unknown): unknown {
    return isPlainRecord(generation) ? generation.seo : undefined;
}

function verificationStats(
    rows: readonly MarketArticleWeeklyRow[]
): VerificationStats {
    const attempted = rows.filter(row => row.model !== null);
    const published = attempted.filter(row => row.status === 'published');
    return {
        attempted: attempted.length,
        published: published.length,
        dataOnly: attempted.length - published.length,
        firstTryPassed: published.filter(
            row => attemptCountOf(row.verification) <= 1
        ).length,
    };
}

/**
 * 지난 7일의 SEO·발행 현황을 센다(spec §14-6, §11). 순수 함수다: 색인 대상과 사이트맵 판정은 페이지와 사이트맵이 쓰는
 * 술어(`isIssueIndexable`, 글의 `indexable` 열과 사이트맵 창)를 그대로 써서 메일이 실제 노출과 어긋나지 않는다.
 */
export function summarizeSeoWeek(input: SeoWeeklyInput): SeoWeeklyReport {
    const articleSince = marketArticleSitemapSinceDate(input.now);
    const issueSince = issueSitemapSinceDate(input.now);
    const publicIssues = input.issues.published.filter(isIssuePublic);
    const indexableIssues = publicIssues.filter(isIssueIndexable);
    const guidePublished = input.guides.publishedCount;
    // 공개된 글 중 SEO 점검에 걸린 글은 열려 있되 noindex이고 사이트맵에 없다(페이지·사이트맵과 같은 기록을 읽는다).
    const guideIndexable = Math.max(
        0,
        guidePublished - input.guides.noindex.length
    );
    return {
        kinds: [
            ...ARTICLE_KINDS.map(spec =>
                countArticleKind(spec, input.articles, articleSince)
            ),
            {
                label: '주요 이슈',
                published: publicIssues.length,
                indexable: indexableIssues.length,
                noindex: publicIssues.length - indexableIssues.length,
                inSitemap: indexableIssues.filter(
                    issue => issue.lastSeen.slice(0, 10) >= issueSince
                ).length,
            },
            // 생성 해설은 감사를 통과해야 공개된다. 거기에 SEO 점검까지 통과한 글만 색인 대상이고 사이트맵에 실린다.
            {
                label: '생성 해설',
                published: guidePublished,
                indexable: guideIndexable,
                noindex: guidePublished - guideIndexable,
                inSitemap: guideIndexable,
            },
        ],
        failures: [
            ...articleFailures(input.articles),
            ...issueFailures(publicIssues),
            ...noindexGuideFailures(input.guides.noindex),
            ...heldBackGuideFailures(input.guides.heldBack),
        ],
        verification: verificationStats(input.articles),
        issues: {
            published: publicIssues.length,
            retired: input.issues.retiredCount,
        },
        marketWrap: input.marketWrap,
    };
}

const percent = (part: number, whole: number): string =>
    whole === 0 ? '해당 없음' : `${((part / whole) * 100).toFixed(0)}%`;

function reasonText(reasons: readonly string[]): string {
    return reasons
        .map(reason =>
            reason === 'audit_failed' ? '감사 미통과' : seoReasonLabel(reason)
        )
        .join(', ');
}

function failureLine(failure: SeoFailure): string {
    const similarity =
        failure.similarity === null
            ? ''
            : `, 직전 글과 ${Math.round(failure.similarity * 100)}% 비슷함`;
    return `${failure.label}: ${reasonText(failure.reasons)}${similarity}`;
}

interface Block {
    readonly title: string;
    readonly lines: readonly string[];
}

function blocksOf(report: SeoWeeklyReport): Block[] {
    const { verification, issues, marketWrap } = report;
    const shown = report.failures.slice(0, MAX_FAILURE_LINES).map(failureLine);
    const hidden = report.failures.length - shown.length;
    const dataOnlyRate =
        verification.attempted === 0
            ? null
            : verification.dataOnly / verification.attempted;
    return [
        {
            title: '종류별 발행(발행 / 색인 대상 / noindex / 사이트맵)',
            lines: report.kinds.map(
                kind =>
                    `${kind.label}: ${kind.published} / ${kind.indexable} / ${kind.noindex} / ${kind.inSitemap}`
            ),
        },
        {
            // 장 시작 전 글은 서술 하한이 낮아 따로 본다: 색인 대상이 되는 비율이 마감 글과 얼마나 다른지 하한을 조정할 근거다.
            title: '장 시작 전 글 색인 비율(시장별)',
            lines: report.kinds
                .filter(kind => kind.label.includes('시작 전'))
                .map(
                    kind =>
                        `${kind.label}: 색인 대상 ${kind.indexable}편, noindex ${kind.noindex}편 (${percent(kind.indexable, kind.published)})`
                ),
        },
        {
            title: '자가 점검에 걸린 글',
            lines:
                report.failures.length === 0
                    ? ['걸린 글이 없어요']
                    : [...shown, ...(hidden > 0 ? [`외 ${hidden}건`] : [])],
        },
        {
            title: '글 검증(장 마감, 장 시작 전)',
            lines:
                verification.attempted === 0
                    ? ['서술을 시도한 글이 없어요']
                    : [
                          `검증 통과율: ${percent(verification.published, verification.attempted)} (${verification.published}/${verification.attempted})`,
                          `첫 시도 통과율: ${percent(verification.firstTryPassed, verification.attempted)} (${verification.firstTryPassed}/${verification.attempted})`,
                          `표만 나간 비율: ${percent(verification.dataOnly, verification.attempted)} (${verification.dataOnly}/${verification.attempted})${dataOnlyRate !== null && dataOnlyRate > DATA_ONLY_ALERT_RATE ? `, ${Math.round(DATA_ONLY_ALERT_RATE * 100)}%를 넘었어요. 프롬프트를 점검해 주세요` : ''}`,
                      ],
        },
        {
            title: '주요 이슈',
            lines: [
                `발행 ${issues.published}건, 내려간 이슈 ${issues.retired}건`,
            ],
        },
        {
            title: '아침 증시 마감 요약 메일',
            lines: [
                `구독자 ${marketWrap.subscribers}명, 이번 주 새 구독 ${marketWrap.addedSince}명, 이번 주 수신 거부 ${marketWrap.unsubscribedSince}건`,
            ],
        },
    ];
}

export interface RenderedSeoWeekly {
    readonly text: string;
    readonly html: string;
}

/**
 * 주간 SEO·발행 현황 구역(운영자 메일은 한국어 고정). 회원·비회원 대화 문장은 싣지 않는다: 글·이슈·해설의 집계와 제목뿐이다.
 */
export function renderSeoWeekly(report: SeoWeeklyReport): RenderedSeoWeekly {
    const heading = '이번 주 SEO 발행 현황';
    const blocks = blocksOf(report);
    const text = [
        `[${heading}]`,
        ...blocks.flatMap(block => [
            `${block.title}`,
            ...block.lines.map(line => `- ${line}`),
        ]),
    ].join('\n');
    const html =
        `<h3>${escapeHtml(heading)}</h3>` +
        blocks
            .map(
                block =>
                    `<h4>${escapeHtml(block.title)}</h4><ul>` +
                    block.lines
                        .map(line => `<li>${escapeHtml(line)}</li>`)
                        .join('') +
                    '</ul>'
            )
            .join('');
    return { text, html };
}
