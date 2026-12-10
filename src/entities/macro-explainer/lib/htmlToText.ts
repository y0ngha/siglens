/**
 * 공식 발행처의 HTML 문서를 해설 근거로 쓸 평문으로 바꾼다. 순수 함수 — 네트워크도 DOM도 쓰지 않는다.
 *
 * 하는 일: 주석·스크립트·스타일·메뉴 같은 본문 아닌 블록을 걷어 내고(`<main>`·`<article>`이 있으면 그 안쪽만),
 * 소스 코드의 줄바꿈을 공백으로 접고(`<pre>`의 줄도 접힌다: 공식 설명 문서에서 쓰이지 않는다) 블록 태그를 줄바꿈으로 바꾸고, 나머지 태그를 지우고, 엔티티를 풀고, 공백을 정리한다. 줄 단위로 읽히도록
 * 문장 경계(줄바꿈)를 살리는 것이 핵심이다 — 코어는 긴 문서를 문장·줄 경계에서 자른다.
 */

export interface ExtractedDocument {
    readonly title: string;
    readonly text: string;
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    ndash: '-',
    mdash: '-',
    lsquo: "'",
    rsquo: "'",
    ldquo: '"',
    rdquo: '"',
    hellip: '...',
    middot: '·',
    copy: '©',
    reg: '®',
};

const MAX_CODE_POINT = 0x10ffff;

function decodeEntities(value: string): string {
    return value.replace(
        /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
        (whole, body: string) => {
            if (body.startsWith('#')) {
                const code =
                    body[1] === 'x' || body[1] === 'X'
                        ? Number.parseInt(body.slice(2), 16)
                        : Number.parseInt(body.slice(1), 10);
                return Number.isInteger(code) &&
                    code > 0 &&
                    code <= MAX_CODE_POINT
                    ? String.fromCodePoint(code)
                    : ' ';
            }
            return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
        }
    );
}

/** 본문이 아닌 블록(내용째 지운다). */
const DROPPED_BLOCKS = [
    'script',
    'style',
    'noscript',
    'svg',
    'template',
    'head',
    'nav',
    'footer',
    'form',
    'select',
    'button',
    'iframe',
];

const BLOCK_TAGS =
    'p|div|li|ul|ol|h[1-6]|tr|table|section|article|main|header|aside|blockquote|pre|dt|dd|dl|figure|figcaption|caption|thead|tbody|hr';

function dropBlocks(html: string): string {
    return DROPPED_BLOCKS.reduce(
        (current, tag) =>
            current.replace(
                new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}\\s*>`, 'gi'),
                ' '
            ),
        html
    );
}

/** `<main>`·`<article>`이 있으면 그 안쪽만 본문으로 본다(가장 앞의 것). 없으면 전체. */
function mainContent(html: string): string {
    const match =
        /<main\b[^>]*>([\s\S]*?)<\/main\s*>/i.exec(html) ??
        /<article\b[^>]*>([\s\S]*?)<\/article\s*>/i.exec(html);
    return match?.[1] ?? html;
}

function extractTitle(html: string): string {
    const match = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html);
    if (match === null) return '';
    return decodeEntities(match[1] ?? '')
        .replace(/\s+/g, ' ')
        .trim();
}

export function htmlToText(html: string): ExtractedDocument {
    const title = extractTitle(html);
    const withoutComments = html.replace(/<!--[\s\S]*?-->/g, ' ');
    const body = mainContent(dropBlocks(withoutComments));
    const text = decodeEntities(
        body
            // 원문 HTML은 소스 줄에서 문장을 자주 접는다. 태그 밖의 줄바꿈은 공백이고, 줄바꿈은 태그가 만든다.
            .replace(/\s+/g, ' ')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(new RegExp(`</?(?:${BLOCK_TAGS})\\b[^>]*>`, 'gi'), '\n')
            .replace(/<[^>]*>/g, ' ')
    )
        .split('\n')
        .map(line => line.replace(/[ \t ]+/g, ' ').trim())
        .filter(line => line !== '')
        .join('\n');
    return { title, text };
}
