import {
    signReportValue,
    verifyReportValue,
} from '@/entities/email-report/lib/reportSignature';
import { MS_PER_DAY } from '@/shared/config/time';

/** 운영자 메일 속 "내리기" 링크가 열려 있는 기간. 주 1회 메일이라 다음 메일까지 두 번 열어 볼 시간을 준다. */
export const UNPUBLISH_LINK_TTL_MS = 14 * MS_PER_DAY;

/** 링크가 가리키는 라우트(앱 경로, 로케일 접두사 없음). */
export const EXPLAINER_UNPUBLISH_PATH = '/api/explainer/unpublish';

/** 생성 해설 slug의 모양(소문자 ASCII·숫자·하이픈). 서명 값과 쿼리에 안전하게 싣는다. */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/;

export function isExplainerSlug(value: string): boolean {
    return SLUG_PATTERN.test(value);
}

function signedValue(slug: string, expiresAtMs: number): string {
    return `${slug}:${expiresAtMs}`;
}

/**
 * 운영자 메일에 싣는 "내리기" 링크. 서명(`explainer-unpublish`)은 slug와 만료 시각에 걸려 있어 다른 글·다른 기능의
 * 링크로 바꿔 쓸 수 없고, 만료 뒤에는 열리지 않는다. 링크는 운영자 메일에만 실린다.
 */
export function buildUnpublishUrl(
    siteUrl: string,
    secret: string,
    slug: string,
    now: Date
): string {
    const expiresAtMs = now.getTime() + UNPUBLISH_LINK_TTL_MS;
    const params = new URLSearchParams({
        slug,
        exp: String(expiresAtMs),
        sig: signReportValue(
            secret,
            'explainer-unpublish',
            signedValue(slug, expiresAtMs)
        ),
    });
    return `${siteUrl}${EXPLAINER_UNPUBLISH_PATH}?${params.toString()}`;
}

export interface UnpublishTicket {
    readonly slug: string;
}

/**
 * 링크의 쿼리를 검증한다. slug 모양·만료·서명이 모두 맞을 때만 값을 돌려주고, 아니면 `null`이다
 * (어느 쪽이 틀렸는지는 알리지 않는다).
 */
export function verifyUnpublishParams(
    secret: string,
    params: URLSearchParams,
    now: Date
): UnpublishTicket | null {
    const slug = params.get('slug') ?? '';
    const exp = params.get('exp') ?? '';
    const sig = params.get('sig') ?? '';
    const expiresAtMs = Number(exp);
    if (!isExplainerSlug(slug) || !/^\d{1,16}$/.test(exp)) return null;
    if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs < now.getTime())
        return null;
    return verifyReportValue(
        secret,
        'explainer-unpublish',
        signedValue(slug, expiresAtMs),
        sig
    )
        ? { slug }
        : null;
}
