import { revalidateTag } from 'next/cache';
import { constants } from 'node:http2';
import { readEmailReportSecret } from '@/entities/email-report/emailReportSecret';
import { GUIDE_CACHE_TAG } from '@/entities/guide/api';
import { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { verifyUnpublishParams } from '@/entities/macro-explainer/lib/unpublishLink';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { escapeHtml } from '@/shared/lib/escapeHtml';

const {
    HTTP_STATUS_OK,
    HTTP_STATUS_FORBIDDEN,
    HTTP_STATUS_SERVICE_UNAVAILABLE,
} = constants;

export const dynamic = 'force-dynamic';

/**
 * 링크의 서명이 주소에 실려 있으니 캐시·색인·리퍼러로 새지 않게 한다. 운영자 한 사람이 메일에서 여는 화면이다.
 */
const PAGE_HEADERS = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow',
    'referrer-policy': 'no-referrer',
};

/** 운영자 전용 화면이라 한국어 고정이다(운영자 메일과 같다). 카탈로그 대상이 아니다. */
function page(title: string, body: string, status: number): Response {
    return new Response(
        `<!doctype html><html lang="ko"><head><meta charset="utf-8">` +
            `<meta name="robots" content="noindex,nofollow">` +
            `<meta name="viewport" content="width=device-width,initial-scale=1">` +
            `<title>${escapeHtml(title)}</title></head>` +
            `<body style="font-family:sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem">` +
            `<h1 style="font-size:1.25rem">${escapeHtml(title)}</h1>${body}</body></html>`,
        { status, headers: PAGE_HEADERS }
    );
}

function invalidLink(): Response {
    return page(
        '링크를 열 수 없어요',
        '<p>링크가 맞지 않거나 기한이 지났어요. 최근 주간 메일의 링크를 열어 주세요.</p>',
        HTTP_STATUS_FORBIDDEN
    );
}

/**
 * 생성 해설 내리기, 확인 화면. 메일 보안 스캐너가 링크를 미리 여는 것만으로 글이 내려가면 안 되므로 GET은 아무것도
 * 바꾸지 않고 버튼 하나를 보여 준다(버튼이 같은 주소로 POST한다). 서명·만료가 맞지 않으면 열리지 않는다.
 */
export function GET(request: Request): Response {
    const url = new URL(request.url);
    const secret = readEmailReportSecret();
    if (secret === null) return invalidLink();
    const ticket = verifyUnpublishParams(secret, url.searchParams, new Date());
    if (ticket === null) return invalidLink();
    return page(
        '이 해설을 내릴까요?',
        `<p>주소: <code>${escapeHtml(ticket.slug)}</code></p>` +
            `<p>내린 글은 사이트와 사이트맵에서 바로 빠져요. 같은 주제는 다시 만들어지지 않아요.</p>` +
            `<form method="post" action="${escapeHtml(`${url.pathname}${url.search}`)}">` +
            `<button type="submit" style="min-height:2.75rem;padding:0 1.25rem">내리기</button></form>`,
        HTTP_STATUS_OK
    );
}

/** 생성 해설을 내린다. 서명·만료를 다시 확인하고, 시드 글과 이미 내린 글은 건드리지 않는다. */
export async function POST(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const secret = readEmailReportSecret();
    if (secret === null) return invalidLink();
    const ticket = verifyUnpublishParams(secret, url.searchParams, new Date());
    if (ticket === null) return invalidLink();
    try {
        const { db } = getDatabaseClient();
        const unpublished = await new DrizzleGeneratedGuideRepository(
            db
        ).unpublish(ticket.slug, new Date());
        if (unpublished) revalidateTag(GUIDE_CACHE_TAG, 'max');
        return page(
            unpublished ? '내렸어요' : '이미 내렸거나 없는 글이에요',
            unpublished
                ? `<p><code>${escapeHtml(ticket.slug)}</code> 해설을 내렸어요.</p>`
                : `<p><code>${escapeHtml(ticket.slug)}</code>는 생성 해설이 아니거나 이미 내려간 글이에요.</p>`,
            HTTP_STATUS_OK
        );
    } catch (error) {
        console.error(
            '[explainer] unpublish failed:',
            redactDbErrorForLog(error)
        );
        return page(
            '지금은 내릴 수 없어요',
            '<p>잠시 뒤에 같은 링크를 다시 열어 주세요.</p>',
            HTTP_STATUS_SERVICE_UNAVAILABLE
        );
    }
}
