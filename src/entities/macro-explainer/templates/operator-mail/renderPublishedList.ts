import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import { guideEntryPath } from '@/shared/lib/guidePaths';
import { buildUnpublishUrl } from '../../lib/unpublishLink';
import type { PublishedExplainer } from '../../model';

export interface RenderedPublishedList {
    readonly text: string;
    readonly html: string;
}

export interface PublishedListContext {
    readonly siteUrl: string;
    /** 링크 서명 비밀값. 없으면 내리기 링크 없이 목록만 싣는다. */
    readonly secret: string | null;
    readonly now: Date;
}

const EMPTY_LINE = '이번 주에 새로 발행한 해설이 없어요';

function kstDate(at: Date): string {
    return new Date(at.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR)
        .toISOString()
        .slice(0, 10);
}

/**
 * 주간 "이번 주 발행 목록"(운영자 메일 한국어 고정). 해설마다 제목, 글 주소, 한 번에 내리는 링크를 싣는다.
 * 운영자가 할 일은 없고, 틀린 글을 보면 링크를 열어 내린다(링크는 서명·만료가 있고 열면 확인 화면이 나온다).
 * 목록이 비면 한 줄만 싣는다.
 */
export function renderPublishedList(
    items: readonly PublishedExplainer[],
    context: PublishedListContext
): RenderedPublishedList {
    const heading = '이번 주 발행 목록 (생성 해설)';
    if (items.length === 0) {
        return {
            text: `[${heading}]\n- ${EMPTY_LINE}`,
            html: `<h3>${escapeHtml(heading)}</h3><p>${EMPTY_LINE}</p>`,
        };
    }
    const rows = items.map(item => {
        const articleUrl = `${context.siteUrl}${guideEntryPath('macro', item.slug)}`;
        const unpublishUrl =
            context.secret === null
                ? null
                : buildUnpublishUrl(
                      context.siteUrl,
                      context.secret,
                      item.slug,
                      context.now
                  );
        return { item, articleUrl, unpublishUrl };
    });
    const text = [
        `[${heading}]`,
        ...rows.map(
            ({ item, articleUrl, unpublishUrl }) =>
                `- ${item.title} (${kstDate(item.generatedAt)})\n  글: ${articleUrl}${unpublishUrl === null ? '' : `\n  내리기: ${unpublishUrl}`}`
        ),
    ].join('\n');
    const html =
        `<h3>${escapeHtml(heading)}</h3><ul>` +
        rows
            .map(
                ({ item, articleUrl, unpublishUrl }) =>
                    `<li><a href="${escapeHtml(articleUrl)}">${escapeHtml(item.title)}</a> (${kstDate(item.generatedAt)})` +
                    (unpublishUrl === null
                        ? ''
                        : ` <a href="${escapeHtml(unpublishUrl)}">내리기</a>`) +
                    '</li>'
            )
            .join('') +
        '</ul>';
    return { text, html };
}
