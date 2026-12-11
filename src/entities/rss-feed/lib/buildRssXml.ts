import { escapeXml } from '@/entities/sitemap-entry/lib/xml';
import type { RssChannel, RssItem } from '../model';

/**
 * XML 1.0이 허용하지 않는 제어 문자(탭·개행·캐리지리턴 제외)와 비문자 코드 포인트.
 * 제어 문자는 유니코드 속성 `Cc`로 표현한다 — 리터럴 범위를 쓰면 no-control-regex에 걸린다.
 * `Cc`는 U+007F–U+009F(C1)도 포함하는데, XML 1.0이 허용은 하지만 쓰지 말라고 권하는
 * 문자라 함께 지워도 잃는 것이 없다.
 *
 * 하나라도 남으면 문서 전체가 파싱 실패한다 — 리더가 피드를 통째로 버린다. 산문은 LLM
 * 출력이라 어떤 문자가 섞일지 보장할 수 없어 출력단에서 강제한다.
 */
const XML_ILLEGAL_CHARS = /[^\P{Cc}\t\n\r]|[\uFFFE\uFFFF]/gu;

function text(value: string): string {
    return escapeXml(value.replace(XML_ILLEGAL_CHARS, ''));
}

/** RFC 822 날짜. `toUTCString()`이 `Sun, 04 Oct 2026 01:30:00 GMT` 형태를 준다. */
function rfc822(date: Date): string {
    return date.toUTCString();
}

/**
 * 문단 텍스트를 HTML로 이스케이프한다. `>`를 `&gt;`로 바꾸므로 CDATA를 조기에 닫는 `]]>`가
 * 만들어질 수 없다 — 별도 처리가 필요 없다. `escapeXml`의 `&apos;`는 일부 리더가 모르는
 * 엔티티라 쓰지 않는다.
 */
function escapeHtmlText(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

/**
 * `content:encoded` — 문단을 `<p>`로 감싼 HTML을 CDATA에 담는다. 비어 있으면 요소를 내지
 * 않는다.
 */
function contentEncoded(paragraphs: readonly string[] | undefined): string {
    const html = (paragraphs ?? [])
        .map(paragraph => paragraph.replace(XML_ILLEGAL_CHARS, '').trim())
        .filter(paragraph => paragraph !== '')
        .map(paragraph => `<p>${escapeHtmlText(paragraph)}</p>`)
        .join('');
    if (html === '') return '';
    return `\n      <content:encoded><![CDATA[${html}]]></content:encoded>`;
}

/** 분류와 글쓴이. 값이 비어 있으면(공백뿐 포함) 요소를 내지 않는다. */
function metaXml(item: RssItem): string {
    const categories = (item.categories ?? [])
        .map(category => text(category).trim())
        .filter(category => category !== '')
        .map(category => `\n      <category>${category}</category>`);
    const creator = text(item.creator ?? '').trim();
    return [
        ...categories,
        ...(creator === ''
            ? []
            : [`\n      <dc:creator>${creator}</dc:creator>`]),
    ].join('');
}

function itemXml(item: RssItem): string {
    return `    <item>
      <title>${text(item.title)}</title>
      <link>${text(item.link)}</link>
      <guid isPermaLink="false">${text(item.guid)}</guid>
      <pubDate>${rfc822(item.pubDate)}</pubDate>
      <description>${text(item.description)}</description>${metaXml(item)}${contentEncoded(item.paragraphs)}
    </item>`;
}

/**
 * RSS 2.0 문서를 만든다. 순수 함수 — 문구(한국어 제목 등)는 호출부가 넘긴다.
 *
 * 항목은 최신순으로 정렬하고 `lastBuildDate`는 가장 새 항목의 `pubDate`다. 항목이 없으면
 * `lastBuildDate`를 **내지 않는다** — 빌드 시각을 쓰면 내용이 없는데 "방금 갱신됨"을
 * 주장하는 피드가 된다. 빈 피드도 채널은 유효하다.
 */
export function buildRssXml(channel: RssChannel): string {
    const items = channel.items.toSorted(
        (a, b) => b.pubDate.getTime() - a.pubDate.getTime()
    );
    const newest = items[0];
    // `dc:creator`를 쓰는 피드만 네임스페이스를 선언한다 — 쓰지 않는 피드(`/rss.xml`)의 머리는 그대로다.
    const dcNamespace = items.some(item => (item.creator ?? '').trim() !== '')
        ? ' xmlns:dc="http://purl.org/dc/elements/1.1/"'
        : '';
    const lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/"${dcNamespace}>`,
        '  <channel>',
        `    <title>${text(channel.title)}</title>`,
        `    <link>${text(channel.link)}</link>`,
        `    <description>${text(channel.description)}</description>`,
        `    <language>${text(channel.language)}</language>`,
        ...(channel.ttl === undefined ? [] : [`    <ttl>${channel.ttl}</ttl>`]),
        `    <atom:link href="${text(channel.selfUrl)}" rel="self" type="application/rss+xml"/>`,
        ...(newest
            ? [`    <lastBuildDate>${rfc822(newest.pubDate)}</lastBuildDate>`]
            : []),
        ...items.map(itemXml),
        '  </channel>',
        '</rss>',
    ];
    return `${lines.join('\n')}\n`;
}
