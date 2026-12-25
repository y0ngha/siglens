import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import {
    marketDailyMarketHubPath,
    marketDailyPathOf,
} from '@/entities/market-article/lib/articlePaths';
import { narrativeText } from '@/entities/market-article/lib/narrativeSimilarity';
import {
    seoSelfCheck,
    type SeoSelfCheckResult,
} from '@/entities/market-article/lib/seoSelfCheck';
import type {
    KrCloseSnapshot,
    KrPreopenSnapshot,
    MarketArticleListItem,
    MarketArticleNarrative,
    MarketArticleSource,
    MarketArticleVerification,
    UsCloseSnapshot,
    UsPreopenSnapshot,
} from '@/entities/market-article/model';
import { seoReasonLabel } from '@/entities/market-article/templates/operator-mail/seoReasonLabels';
import type { IndexNowQueueEntry } from '@/shared/api/indexNowQueue';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { SITE_URL } from '@/shared/lib/seo';
import { maxSimilarityToRecent } from '@/shared/lib/textSimilarity';
import type { ComposerResult } from './marketWrapComposer';
import { notifyFailureOnce, type OperatorNotifier } from './notifyFailure';

/** 로그 접두. 한국 글은 별도 크론(`market-report-kr`)이라 로그 필터가 갈린다. */
const LOG_TAG = { us: 'market-report', kr: 'market-report-kr' } as const;

/** 직전 몇 편과 서술이 닮았는지 본다(spec §14-5: 직전 7일). */
export const SIMILARITY_WINDOW = 7;

/**
 * 다른 종류·다른 시장 글과의 근접 중복을 보는 창. 미국 마감(07시 KST) → 한국 개장 전(08시) → 미국 개장 전(22시대)처럼 같은 사건을
 * 이어서 쓰는 글이 이 안에 있다. 한 주기 반(36시간)이면 전날 저녁 글부터 다음 날 아침 글까지 닿는다.
 */
export const CROSS_KIND_WINDOW_MS = 36 * MS_PER_HOUR;

/** 창 안의 다른 종류 글을 읽는 상한. 창 안에는 하루 네 종류가 많아야 열 편 안팎이라 넉넉한 안전 상한이다. */
export const CROSS_KIND_LIMIT = 12;

/**
 * IndexNow 제출을 미루는 시간. 태그 무효화는 다음 요청이 재생성하는 방식이라 알림이 옛 렌더를 가리킬 수 있다.
 * 데이터 캐시 수명(1시간)에 여유 15분을 더한 값이라 허브(`/market/daily`)의 ISR 주기(5분)보다 넉넉하다 — 글 페이지는
 * 처음 생기는 주소라 허브가 더 늦다.
 */
export const INDEXNOW_DELAY_MS = MS_PER_HOUR + 15 * MS_PER_MINUTE;

/**
 * 글 페이지가 내보내는 내부 링크 수(경제 캘린더 1 + 뉴스 1 + 섹터 ETF 종목 페이지 링크). `seoSelfCheck`가 3 이상을
 * 요구한다. 섹터 표의 ETF 행이 종목 페이지로 링크되는 것이 전제다(미국 `linkSectorCards: true`) — S3의 글 페이지가
 * 이 링크를 없애면 여기도 함께 바꾼다.
 */
export function countArticleInternalLinks(
    snapshot: Pick<UsCloseSnapshot, 'sectors'>
): number {
    return 2 + snapshot.sectors.length;
}

/**
 * 장 시작 전 글의 내부 링크 수. 본문 끝의 세 링크(`/market`, `/economy`, `/news`)는 늘 있고, 전 거래일 마감 글이 있으면
 * 한 줄 더 있다. 장 시작 전 페이지가 이 링크들을 없애면 여기도 함께 바꾼다.
 */
export function countPreopenInternalLinks(
    snapshot: Pick<UsPreopenSnapshot, 'previousClose'>
): number {
    return 3 + (snapshot.previousClose === null ? 0 : 1);
}

/**
 * 한국 장 마감 글이 내보내는 내부 링크 수: `/market/kr`, `/economy/kr`, `/news` 셋이 늘 있고, 간밤 미국 장 글 링크가 있으면
 * 한 줄 더 있다. 한국 섹터 ETF는 종목 페이지가 없어(`linkSectorCards: false`) 미국처럼 표에서 링크가 나오지 않는다. 한국 글 페이지가
 * 이 링크들을 없애면 여기도 함께 바꾼다.
 */
export function countKrArticleInternalLinks(
    snapshot: Pick<KrCloseSnapshot, 'usOvernight'>
): number {
    return 3 + (snapshot.usOvernight === null ? 0 : 1);
}

/** 한국 장 시작 전 글의 내부 링크 수: 세 링크는 늘 있고, 전 거래일 마감 글과 간밤 미국 장 글이 있으면 각각 한 줄 더 있다. */
export function countKrPreopenInternalLinks(
    snapshot: Pick<KrPreopenSnapshot, 'usOvernight' | 'previousClose'>
): number {
    return (
        3 +
        (snapshot.usOvernight === null ? 0 : 1) +
        (snapshot.previousClose === null ? 0 : 1)
    );
}

function internalLinkCountOf(snapshot: PublishInput['snapshot']): number {
    if (snapshot.market === 'kr')
        return snapshot.kind === 'preopen'
            ? countKrPreopenInternalLinks(snapshot)
            : countKrArticleInternalLinks(snapshot);
    return snapshot.kind === 'preopen'
        ? countPreopenInternalLinks(snapshot)
        : countArticleInternalLinks(snapshot);
}

export interface PublishDeps {
    repository: Pick<MarketArticleRepository, 'upsert'>;
    /** 글 읽기 캐시 태그(허브 + 그 날짜) 무효화. 장 마감 글 쪽이다. */
    revalidate(sessionDate: string): void;
    enqueueIndexNow(
        entries: readonly IndexNowQueueEntry[],
        now: Date
    ): Promise<number>;
    /**
     * 다른 종류·다른 시장 글과의 근접 중복 점검의 재료: 발행 시각이 `since` 이후인 발행 글(종류·시장 무관). 생략하면 그 점검은
     * 건너뛴다. 읽기에 실패해도 던지지 않고 건너뛴다(점검의 재료가 없다고 글을 못 올리면 안 된다).
     */
    listRecentAcrossKinds?(since: Date): Promise<MarketArticleListItem[]>;
    /** 운영자 알림. 발행했지만 색인하지 않는 글(`seo_noindex`)을 한 번 알린다. */
    notify: OperatorNotifier;
}

export interface PublishInput {
    /** 모양이 글 종류와 시장을 정한다(`kind`가 `preopen`이면 장 시작 전 글, `market`이 `kr`이면 한국 글). */
    snapshot:
        | UsCloseSnapshot
        | UsPreopenSnapshot
        | KrCloseSnapshot
        | KrPreopenSnapshot;
    title: string;
    composed: ComposerResult;
    /** 이 시도를 포함한 시도 수. */
    attempts: number;
    now: Date;
    /** 직전 글들(세션 날짜 역순). 서술 유사도 비교와 같은 날 중복 판정에 쓴다. */
    recent: readonly MarketArticleListItem[];
    /** 이 세션에서 알림 메일을 이미 보냈는가(`verification.alerted`). */
    alerted: boolean;
}

export interface PublishOutcome {
    /** DB에 썼는가. 이미 발행된 행이 있어 건너뛰었으면 `false`. */
    written: boolean;
    status: 'published' | 'data_only';
    indexable: boolean;
    seo: SeoSelfCheckResult & {
        similarity: number | null;
        crossKindSimilarity: number | null;
    };
}

/**
 * 이 글과 **종류나 시장이 다른** 최근 글(창 안에 발행된 것)의 서술과 견준 최대 유사도. 같은 종류 직전 글과의 비교
 * (`similarity`)는 이 글이 다른 종류의 복제본인지 못 잡는다. 읽기 실패·재료 없음은 `null`이다.
 */
async function crossKindSimilarityOf(
    deps: PublishDeps,
    snapshot: PublishInput['snapshot'],
    narrative: MarketArticleNarrative | null,
    now: Date
): Promise<number | null> {
    if (narrative === null || deps.listRecentAcrossKinds === undefined)
        return null;
    const since = new Date(now.getTime() - CROSS_KIND_WINDOW_MS);
    try {
        const recent = await deps.listRecentAcrossKinds(since);
        const texts = recent.flatMap(item =>
            (item.kind !== snapshot.kind || item.market !== snapshot.market) &&
            item.narrative !== null &&
            // Stryker disable next-line ConditionalExpression: 결과가 같음 — `null`이면 `Date.parse(null)`이 NaN이라 아래 창 비교가 모두 거짓이다(이 검사는 타입 좁히기용이다)
            item.publishedAt !== null &&
            Date.parse(item.publishedAt) >= since.getTime() &&
            Date.parse(item.publishedAt) <= now.getTime()
                ? [narrativeText(item.narrative)]
                : []
        );
        return maxSimilarityToRecent(narrativeText(narrative), texts);
    } catch (error) {
        console.error(
            `[${LOG_TAG[snapshot.market]}] cross-kind similarity read failed:`,
            redactDbErrorForLog(error)
        );
        return null;
    }
}

function citedSources(
    snapshot: Pick<PublishInput['snapshot'], 'news'>,
    narrative: MarketArticleNarrative | null
): MarketArticleSource[] {
    if (narrative === null) return [];
    const cited = new Set(
        narrative.paragraphs.flatMap(paragraph => paragraph.sourceIds)
    );
    return snapshot.news.filter(source => cited.has(source.id));
}

/**
 * 글을 저장하고 캐시를 무효화하고, 색인 대상이면 IndexNow 대기열에 넣는다.
 *
 * 색인 대상(`indexable`)은 `published`이고 SEO 자가 점검(서술 길이 `MARKET_ARTICLE_MIN_NARRATIVE_CHARS`, 직전 글과의
 * 유사도, 제목·설명 길이, 표, 링크, JSON-LD 필드)을 모두 통과한 글뿐이다. 그 밖은 noindex로 발행하고 이유를
 * `verification.seo`에 남긴다. 작성기가 `published`라고 했는데 서술이 없으면 `data_only`로 낮춘다(방어).
 *
 * 저장 뒤의 부수 작업(태그 무효화, IndexNow)은 실패해도 던지지 않는다 — 글은 이미 저장됐고, 던지면 호출부가 그
 * 성공한 행을 `failed`로 덮으려 한다.
 */
export async function publishMarketArticle(
    deps: PublishDeps,
    input: PublishInput
): Promise<PublishOutcome> {
    const { snapshot, title, composed, now } = input;
    const { kind, market } = snapshot;
    const narrative =
        composed.status === 'published' ? composed.narrative : null;
    const status = narrative === null ? 'data_only' : 'published';

    const previousTexts = input.recent
        .filter(item => item.sessionDate < snapshot.sessionDate)
        .flatMap(item =>
            item.narrative === null ? [] : [narrativeText(item.narrative)]
        )
        .slice(0, SIMILARITY_WINDOW);
    const similarity =
        narrative === null
            ? null
            : maxSimilarityToRecent(narrativeText(narrative), previousTexts);

    const crossKindSimilarity = await crossKindSimilarityOf(
        deps,
        snapshot,
        narrative,
        now
    );

    const check = seoSelfCheck({
        title,
        description: narrative?.summary ?? null,
        narrative,
        snapshot,
        internalLinkCount: internalLinkCountOf(snapshot),
        jsonLd: {
            headline: title,
            datePublished: now.toISOString(),
            url: marketDailyPathOf({
                kind,
                market,
                slug: snapshot.sessionDate,
            }),
        },
        // 글의 키가 세션 날짜(slug)라 같은 날의 다른 글은 만들어질 수 없다. 같은 키 재실행은 upsert가 한 행으로 합친다.
        duplicateSession: false,
        similarity,
        crossKindSimilarity,
    });
    const indexable = status === 'published' && check.indexable;
    const seo = { ...check, indexable, similarity, crossKindSimilarity };

    const verification: MarketArticleVerification = {
        attempts: composed.verification.attempts,
        ...(composed.verification.trimmed === undefined
            ? {}
            : { trimmed: composed.verification.trimmed }),
        ...(composed.verification.promptVersions === undefined
            ? {}
            : { promptVersions: composed.verification.promptVersions }),
        seo: {
            indexable,
            reasons: check.reasons,
            similarity,
            crossKindSimilarity,
        },
        ...(input.alerted ? { alerted: true } : {}),
    };

    const written = await deps.repository.upsert({
        kind,
        market,
        slug: snapshot.sessionDate,
        locale: 'ko',
        sessionDate: snapshot.sessionDate,
        title,
        summary: narrative?.summary ?? null,
        narrative,
        data: snapshot,
        sources: citedSources(snapshot, narrative),
        status,
        verification,
        model: composed.model,
        promptVersion: composed.promptVersion,
        indexable,
        attempts: input.attempts,
        publishedAt: status === 'published' ? now : null,
    });
    if (!written) {
        console.warn(
            `[${LOG_TAG[market]}] ${kind} ${snapshot.sessionDate} not written: a published row already exists`
        );
        return { written: false, status, indexable, seo };
    }

    try {
        deps.revalidate(snapshot.sessionDate);
    } catch (error) {
        console.error(
            `[${LOG_TAG[market]}] revalidate failed:`,
            redactDbErrorForLog(error)
        );
    }

    if (indexable) {
        const notBeforeMs = now.getTime() + INDEXNOW_DELAY_MS;
        try {
            await deps.enqueueIndexNow(
                [
                    `${SITE_URL}${marketDailyPathOf({ kind, market, slug: snapshot.sessionDate })}`,
                    `${SITE_URL}${marketDailyMarketHubPath(market)}`,
                ].map(url => ({ url, notBeforeMs })),
                now
            );
        } catch (error) {
            console.error(
                `[${LOG_TAG[market]}] indexnow enqueue failed:`,
                redactDbErrorForLog(error)
            );
        }
    }

    // 색인하지 않는 글은 저장이 끝난 뒤 한 번 알린다(spec §14-5). 같은 세션의 글은 발행된 뒤 다시 쓰이지 않으므로 글마다 한 번이다.
    // 저장 전에 보내면 저장이 실패해 다시 시도할 때 같은 메일이 또 간다.
    if (status === 'published' && !indexable) {
        await notifyFailureOnce(
            deps.notify,
            {
                kind: 'seo_noindex',
                market,
                article: kind,
                sessionDate: snapshot.sessionDate,
                detail: seoNoindexDetail(
                    check.reasons,
                    similarity,
                    crossKindSimilarity
                ),
            },
            false
        );
    }
    return { written: true, status, indexable, seo };
}

/** 운영자 메일 한 줄: 걸린 이유와 직전 글과의 유사도. */
function seoNoindexDetail(
    reasons: readonly string[],
    similarity: number | null,
    crossKindSimilarity: number | null
): string {
    const similarityText =
        similarity === null
            ? '비교할 직전 글이 없어요'
            : `직전 글과 서술이 ${Math.round(similarity * 100)}% 닮았어요`;
    const crossKindText =
        crossKindSimilarity === null
            ? ''
            : ` 같은 시기 다른 종류 글과는 ${Math.round(crossKindSimilarity * 100)}% 닮았어요.`;
    return `걸린 점검: ${reasons.map(seoReasonLabel).join(', ')}. ${similarityText}.${crossKindText}`;
}
