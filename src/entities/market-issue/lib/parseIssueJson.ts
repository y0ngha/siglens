import { isPlainRecord } from '@/shared/lib/isPlainRecord';
import type {
    MarketIssueBriefState,
    MarketIssueReactionEntry,
    MarketIssueSeoState,
    MarketIssueVerdict,
    MarketIssueVerification,
} from '../model';

/**
 * jsonb 열은 DB가 모양을 보장하지 않는다. 읽을 때 기대하는 모양인지 좁히고, 아니면 던진다 — 깨진 행을 빈 이슈로
 * 읽으면 "반응이 없다"와 구분되지 않는다.
 */
export class MarketIssueRowError extends Error {
    constructor(slug: string, column: string) {
        super(
            `[market-issue] market_issues row is corrupt: slug=${slug}, column=${column}`
        );
        this.name = 'MarketIssueRowError';
    }
}

const VERDICTS: readonly MarketIssueVerdict[] = ['pass', 'candidate', 'reject'];

function isReactionEntry(value: unknown): value is MarketIssueReactionEntry {
    return (
        isPlainRecord(value) &&
        typeof value.metric === 'string' &&
        typeof value.value === 'number' &&
        Number.isFinite(value.value)
    );
}

export function isReactionList(
    value: unknown
): value is MarketIssueReactionEntry[] {
    return Array.isArray(value) && value.every(isReactionEntry);
}

export function parseReaction(
    value: unknown,
    slug: string
): MarketIssueReactionEntry[] {
    if (!isReactionList(value)) throw new MarketIssueRowError(slug, 'reaction');
    return value;
}

/** 이벤트의 반응은 null이 정상이다. */
export function parseEventReaction(
    value: unknown,
    slug: string
): MarketIssueReactionEntry[] | null {
    return value === null ? null : parseReaction(value, slug);
}

/**
 * 기본값 `{}`는 "아직 판정 기록이 없다"는 뜻이라 후보·미검증으로 읽는다. 값이 있으면 모양이 맞아야 한다.
 */
export function parseVerification(
    value: unknown,
    slug: string
): MarketIssueVerification {
    if (isPlainRecord(value) && Object.keys(value).length === 0) {
        return { verdict: 'candidate', reasons: [], briefVerified: false };
    }
    const verdict = VERDICTS.find(
        v => isPlainRecord(value) && v === value.verdict
    );
    if (
        !isPlainRecord(value) ||
        verdict === undefined ||
        !Array.isArray(value.reasons) ||
        !value.reasons.every(reason => typeof reason === 'string') ||
        typeof value.briefVerified !== 'boolean'
    ) {
        throw new MarketIssueRowError(slug, 'verification');
    }
    const peak = value.peak;
    const brief = parseBriefState(value.brief);
    const seo = parseSeoState(value.seo);
    return {
        verdict,
        reasons: value.reasons as string[],
        briefVerified: value.briefVerified,
        // 없거나 모양이 틀리면 생략한다 — 읽는 쪽이 0으로 본다. 깨진 peak 하나로 행 전체를 버리지 않는다.
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — `Number.isFinite`가 숫자가 아닌 값(문자열 포함)을 이미 거른다. `typeof`는 `peak >= 0`을 위한 타입 좁히기다
        ...(typeof peak === 'number' && Number.isFinite(peak) && peak >= 0
            ? { peak }
            : {}),
        ...(brief === null ? {} : { brief }),
        ...(seo === null ? {} : { seo }),
    };
}

/**
 * SEO 점검 기록. 없거나 모양이 틀리면 `null`(= 점검 전의 행, 통과로 읽는다). 이유 목록이 문자열 배열일 때만 받는다.
 */
function parseSeoState(value: unknown): MarketIssueSeoState | null {
    if (!isPlainRecord(value)) return null;
    const { reasons, similarity } = value;
    if (
        !Array.isArray(reasons) ||
        !reasons.every(reason => typeof reason === 'string')
    )
        return null;
    return {
        reasons: reasons as string[],
        similarity:
            typeof similarity === 'number' && Number.isFinite(similarity)
                ? similarity
                : null,
    };
}

/**
 * 브리프 시도 기록. 없거나 모양이 틀리면 `null`(= 기록 없음)이다. 이 기록은 재시도 간격과 횟수에만 쓰여서 깨진 값 하나로
 * 이슈 행 전체를 버리지 않는다.
 */
function parseBriefState(value: unknown): MarketIssueBriefState | null {
    if (!isPlainRecord(value)) return null;
    const {
        rejections,
        providerFailures,
        lastAttemptAt,
        promptVersions,
        problems,
    } = value;
    if (
        typeof rejections !== 'number' ||
        !Number.isInteger(rejections) ||
        rejections < 0 ||
        typeof lastAttemptAt !== 'string' ||
        Number.isNaN(Date.parse(lastAttemptAt)) ||
        !Array.isArray(problems) ||
        !problems.every(problem => typeof problem === 'string')
    ) {
        return null;
    }
    return {
        rejections,
        // 없거나 모양이 틀리면 생략한다(= 0). 이 값 하나로 재시도 기록 전체를 버리지 않는다.
        ...(typeof providerFailures === 'number' &&
        Number.isInteger(providerFailures) &&
        providerFailures > 0
            ? { providerFailures }
            : {}),
        lastAttemptAt,
        promptVersions:
            typeof promptVersions === 'string' ? promptVersions : null,
        problems: problems as string[],
    };
}
