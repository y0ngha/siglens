import { isPlainRecord } from '@/shared/lib/isPlainRecord';
import {
    MARKET_ARTICLE_TOPICS,
    type MarketArticleNarrative,
    type MarketArticleParagraph,
    type MarketArticleSeoRecord,
    type MarketArticleSource,
    type MarketArticleTopic,
    type MarketArticleVerification,
    type UsCloseSnapshot,
} from '../model';

/**
 * jsonb 열은 DB가 모양을 보장하지 않는다. 읽을 때 화면이 기대하는 모양인지 좁히고, 아니면 던진다 —
 * 깨진 행을 빈 글로 읽으면 "글이 없다"와 구분되지 않는다. 호출부(정적 캐시)가 던짐을 "읽기 실패"로 처리한다.
 *
 * 스냅샷은 최상위 판별자와 배열만 검사한다(안쪽 필드는 이 저장소의 쓰기 경로 하나가 같은 타입으로 만든다).
 * 서술·출처는 화면이 그대로 그리므로 항목까지 검사한다.
 */

export class MarketArticleRowError extends Error {
    constructor(slug: string, column: string) {
        super(
            `[market-article] market_articles row is corrupt: slug=${slug}, column=${column}`
        );
        this.name = 'MarketArticleRowError';
    }
}

function isStringArray(value: unknown): value is string[] {
    return (
        Array.isArray(value) && value.every(item => typeof item === 'string')
    );
}

function isTopic(value: unknown): value is MarketArticleTopic {
    return MARKET_ARTICLE_TOPICS.some(topic => topic === value);
}

function isParagraph(value: unknown): value is MarketArticleParagraph {
    return (
        isPlainRecord(value) &&
        isTopic(value.topic) &&
        typeof value.body === 'string' &&
        isStringArray(value.sourceIds)
    );
}

function isSource(value: unknown): value is MarketArticleSource {
    return (
        isPlainRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.publisher === 'string' &&
        typeof value.url === 'string' &&
        typeof value.publishedAt === 'string' &&
        typeof value.titleKo === 'string' &&
        typeof value.summaryKo === 'string'
    );
}

/**
 * 시세 행의 같은 시각 비교 값(v2)은 있으면 유한한 숫자여야 한다. 문자열이나 NaN이 들어오면 화면이 `NaN%`를
 * 그리므로 읽을 때 거른다. 행의 나머지 필드는 쓰기 경로 하나가 같은 타입으로 만든다.
 */
function hasValidSameTimeValues(rows: readonly unknown[]): boolean {
    return rows.every(
        row =>
            isPlainRecord(row) &&
            (row.vsPrevSameTimePct === undefined ||
                (typeof row.vsPrevSameTimePct === 'number' &&
                    Number.isFinite(row.vsPrevSameTimePct)))
    );
}

/** v1·v2를 모두 읽는다. v1에는 `vsPrevSameTimePct`가 없어 그 검사는 값이 있을 때만 의미가 있다. */
function isSnapshot(value: unknown): value is UsCloseSnapshot {
    return (
        isPlainRecord(value) &&
        (value.schemaVersion === 1 || value.schemaVersion === 2) &&
        value.market === 'us' &&
        value.kind === 'close' &&
        typeof value.sessionDate === 'string' &&
        Array.isArray(value.indices) &&
        Array.isArray(value.sectors) &&
        Array.isArray(value.assets) &&
        Array.isArray(value.releasedToday) &&
        Array.isArray(value.news) &&
        isStringArray(value.missing) &&
        isPlainRecord(value.nextSession) &&
        hasValidSameTimeValues(value.indices) &&
        hasValidSameTimeValues(value.sectors) &&
        hasValidSameTimeValues(value.assets)
    );
}

export function parseSnapshot(raw: unknown, slug: string): UsCloseSnapshot {
    if (!isSnapshot(raw)) throw new MarketArticleRowError(slug, 'data');
    return raw;
}

/** 서술이 없는 행(`data_only`, `failed`)은 `null`이다. */
export function parseNarrative(
    raw: unknown,
    slug: string
): MarketArticleNarrative | null {
    if (raw === null) return null;
    if (
        !isPlainRecord(raw) ||
        typeof raw.summary !== 'string' ||
        !Array.isArray(raw.paragraphs) ||
        !raw.paragraphs.every(isParagraph)
    )
        throw new MarketArticleRowError(slug, 'narrative');
    return { summary: raw.summary, paragraphs: raw.paragraphs };
}

export function parseSources(
    raw: unknown,
    slug: string
): MarketArticleSource[] {
    if (!Array.isArray(raw) || !raw.every(isSource))
        throw new MarketArticleRowError(slug, 'sources');
    return raw;
}

function isAttempt(
    value: unknown
): value is MarketArticleVerification['attempts'][number] {
    return (
        isPlainRecord(value) &&
        (value.check === null || isPlainRecord(value.check)) &&
        (value.review === null || isPlainRecord(value.review))
    );
}

function isSeoRecord(value: unknown): value is MarketArticleSeoRecord {
    return (
        isPlainRecord(value) &&
        typeof value.indexable === 'boolean' &&
        isStringArray(value.reasons) &&
        (value.similarity === null || typeof value.similarity === 'number')
    );
}

function isPromptVersions(
    value: unknown
): value is NonNullable<MarketArticleVerification['promptVersions']> {
    return (
        isPlainRecord(value) &&
        typeof value.write === 'string' &&
        typeof value.review === 'string'
    );
}

/**
 * 운영 기록이라 화면이 읽지 않는다. 시도 목록은 배열이면 통과하고(빈 객체 `{}`는 시도 없음), SEO 기록과
 * 알림 표식은 모양이 맞을 때만 싣는다.
 */
export function parseVerification(
    raw: unknown,
    slug: string
): MarketArticleVerification {
    if (!isPlainRecord(raw))
        throw new MarketArticleRowError(slug, 'verification');
    const attempts = raw.attempts ?? [];
    if (!Array.isArray(attempts))
        throw new MarketArticleRowError(slug, 'verification');
    return {
        attempts: attempts.filter(isAttempt),
        ...(isSeoRecord(raw.seo) ? { seo: raw.seo } : {}),
        ...(isPromptVersions(raw.promptVersions)
            ? { promptVersions: raw.promptVersions }
            : {}),
        ...(typeof raw.alerted === 'boolean' ? { alerted: raw.alerted } : {}),
    };
}
