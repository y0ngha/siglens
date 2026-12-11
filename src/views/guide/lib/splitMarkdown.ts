/** 항목 본문을 라이브 종목 모듈 자리(앵커 h2 절 끝)에서 두 조각으로 나눈다. */
import { GENERATED_SOURCES_TITLE } from '@/shared/config/guideLive';
import {
    parseHeadingLine,
    scanMarkdownLines,
} from '@/shared/lib/markdownHeadings';

/** 나눈 두 조각. 항목 페이지가 두 조각 사이에 라이브 종목 모듈을 끼운다. */
export interface SplitMarkdown {
    readonly before: string;
    /** 앵커 절 다음부터 끝까지. 앵커가 없거나 마지막 절이면 null. */
    readonly after: string | null;
}

/**
 * `heading` 절이 끝나는 자리(다음 h2 직전)에서 마크다운을 둘로 나눈다. 두 조각은 각각
 * `GuideMarkdown`으로 렌더되며, 본문 안에서 h2/h3 제목이 유일하면 `rehype-slug` id는 분할 전과 같다
 * (코드 펜스 안의 `## `는 제목이 아니라 무시한다. 유일성은 시드 린트 `db/scripts/lib/guideSeed.ts`의 `duplicateHeadingErrors`가 강제한다.)
 */
export function splitMarkdownAtHeading(
    markdown: string,
    heading: string
): SplitMarkdown {
    const lines = scanMarkdownLines(markdown);
    const anchorHeading = parseHeadingLine(heading.trim());
    const anchorTitle = anchorHeading?.level === 2 ? anchorHeading.title : null;
    const isH2 = (line: (typeof lines)[number], title?: string) =>
        line.heading?.level === 2 &&
        (title === undefined || line.heading.title === title);
    const anchor =
        anchorTitle === null
            ? -1
            : lines.findIndex(line => isH2(line, anchorTitle));
    if (anchor === -1) return { before: markdown, after: null };
    const next = lines.findIndex((line, index) => index > anchor && isH2(line));
    if (next === -1) return { before: markdown, after: null };
    return {
        before: lines
            .slice(0, next)
            .map(line => line.text)
            .join('\n')
            .trimEnd(),
        after: lines
            .slice(next)
            .map(line => line.text)
            .join('\n'),
    };
}

/**
 * 앵커 절이 없는 글(생성된 시장 용어 해설)을 본문 절 사이에서 둘로 나눈다. 광고를 한 칸 끼우는 자리다.
 *
 * 본문 절은 h2 중 `출처`가 아닌 것이다. 본문 절이 2개 미만이면 나누지 않는다(`after`는 null). 3개 이상이면 둘째 절이
 * 끝나는 자리에서, 2개면 첫째 절 뒤에서 나눈다. 어느 쪽이든 뒤 조각은 본문 절 하나 이상으로 시작해 광고가 출처 목록이나
 * 관련 카드에 바로 붙지 않는다.
 */
export function splitMarkdownAfterBodySections(
    markdown: string
): SplitMarkdown {
    const lines = scanMarkdownLines(markdown);
    const bodyHeadingIndexes = lines.flatMap((line, index) =>
        line.heading?.level === 2 &&
        line.heading.title !== GENERATED_SOURCES_TITLE
            ? [index]
            : []
    );
    if (bodyHeadingIndexes.length < 2) return { before: markdown, after: null };
    const splitAt =
        bodyHeadingIndexes.length >= 3
            ? bodyHeadingIndexes[2]
            : bodyHeadingIndexes[1];
    return {
        before: lines
            .slice(0, splitAt)
            .map(line => line.text)
            .join('\n')
            .trimEnd(),
        after: lines
            .slice(splitAt)
            .map(line => line.text)
            .join('\n'),
    };
}
