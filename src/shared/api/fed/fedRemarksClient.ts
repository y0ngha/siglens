import 'server-only';
import { fetchExternalText } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * 연준 이사회(federalreserve.gov) 공식 연설·의회 증언 RSS를 읽는 어댑터. 키가 필요 없다.
 *
 * - **피드**: 연설 `feeds/speeches.xml`, 증언 `feeds/testimony.xml`. 이사회 구성원(의장·부의장·이사)의 것만 있고 지역 연은
 *   총재 연설은 없다.
 * - **항목 모양**(2026-12-17 확인): `title`은 `"<성>, <제목>"`(`Bowman, Cross Currents in the U.S. Economy ...`),
 *   `description`은 자리(`Speech At Yale CEO Summit, New York, New York`, `Testimony Before the Committee on ...`),
 *   `link`는 원문 주소, `pubDate`는 RFC 822(GMT)다. 값은 대개 CDATA로 싸여 있다.
 * - XML 파서 의존을 들이지 않으려고 위 몇 개 태그만 정규식으로 읽는다. 모양이 어긋난 항목은 건너뛰고, 항목이 있는데 하나도
 *   못 읽으면 `parse`다(형식이 바뀐 것이다).
 */

const FED_HOST = 'www.federalreserve.gov';

export type FedRemarkKind = 'speech' | 'testimony';

const FEED_URL: Readonly<Record<FedRemarkKind, string>> = {
    speech: `https://${FED_HOST}/feeds/speeches.xml`,
    testimony: `https://${FED_HOST}/feeds/testimony.xml`,
};

/** 공식 연설·증언 한 건. */
export interface FedRemark {
    readonly kind: FedRemarkKind;
    /** 영문 성(`Bowman`). */
    readonly surname: string;
    /** 연설·증언 제목. */
    readonly title: string;
    /** 자리(`Speech At ...`, `Testimony Before ...`). 없으면 빈 문자열이다. */
    readonly venue: string;
    /** 원문 주소(`https://www.federalreserve.gov/...`). */
    readonly url: string;
    /** ISO 8601(UTC). */
    readonly publishedAt: string;
}

const ITEM_PATTERN = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
const CHANNEL_PATTERN = /<channel\b/i;
const CDATA_PATTERN = /^<!\[CDATA\[([\s\S]*?)\]\]>$/;
/** `<성>, <제목>`. 성은 영문 한 낱말(하이픈·어포스트로피 허용)이다. */
const TITLE_PATTERN = /^([A-Z][A-Za-z'-]+),\s+(\S[\s\S]*)$/;

const XML_ENTITIES: Readonly<Record<string, string>> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
};

const ENTITY_PATTERN = /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi;

/** 유니코드 코드 포인트 상한. 넘는 숫자 엔티티는 풀지 않고 그대로 둔다(`fromCodePoint`가 던진다). */
const MAX_CODE_POINT = 0x10ffff;

function decodeEntity(whole: string, name: string): string {
    const lower = name.toLowerCase();
    if (!lower.startsWith('#')) return XML_ENTITIES[lower] ?? whole;
    const code = lower.startsWith('#x')
        ? Number.parseInt(lower.slice(2), 16)
        : Number.parseInt(lower.slice(1), 10);
    return code <= MAX_CODE_POINT ? String.fromCodePoint(code) : whole;
}

function tagPattern(tag: string): RegExp {
    return new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
}

/** 항목 안 태그 하나의 글. CDATA면 그 안을, 아니면 엔티티를 풀어 돌려준다. 공백은 하나로 접는다. 없으면 `null`. */
function tagText(item: string, tag: string): string | null {
    const match = tagPattern(tag).exec(item);
    if (match === null) return null;
    const raw = match[1].trim();
    const cdata = CDATA_PATTERN.exec(raw);
    const text =
        cdata === null ? raw.replace(ENTITY_PATTERN, decodeEntity) : cdata[1];
    return text.replace(/\s+/g, ' ').trim();
}

function toRemark(item: string, kind: FedRemarkKind): FedRemark | null {
    const heading = TITLE_PATTERN.exec(tagText(item, 'title') ?? '');
    const url = tagText(item, 'link') ?? '';
    const publishedMs = Date.parse(tagText(item, 'pubDate') ?? '');
    if (heading === null || !Number.isFinite(publishedMs)) return null;
    // 다른 호스트로 가는 링크는 이 피드의 항목으로 믿지 않는다.
    if (!URL.canParse(url) || new URL(url).host !== FED_HOST) return null;
    return {
        kind,
        surname: heading[1],
        title: heading[2],
        venue: tagText(item, 'description') ?? '',
        url,
        publishedAt: new Date(publishedMs).toISOString(),
    };
}

/**
 * RSS 본문 → 공식 발언 목록(피드 순서 그대로). 채널이 없으면 `parse`, 항목이 없으면 `empty`, 항목은 있는데 하나도 못
 * 읽으면 `parse`다. 모양이 어긋난 항목만 건너뛴다. 순수 함수다.
 */
export function parseFedRemarkFeed(
    xml: string,
    kind: FedRemarkKind
): ExternalResult<readonly FedRemark[]> {
    if (!CHANNEL_PATTERN.test(xml)) return externalFail('parse');
    const items = [...xml.matchAll(ITEM_PATTERN)].map(match => match[1]);
    if (items.length === 0) return externalFail('empty');
    const remarks = items.flatMap(item => {
        const remark = toRemark(item, kind);
        return remark === null ? [] : [remark];
    });
    return remarks.length === 0 ? externalFail('parse') : externalOk(remarks);
}

async function fetchFeed(
    kind: FedRemarkKind
): Promise<ExternalResult<readonly FedRemark[]>> {
    const body = await fetchExternalText({
        service: OFFLINE_BUILD_SERVICE.FED,
        url: FEED_URL[kind],
        accept: 'application/rss+xml, application/xml, text/xml',
    });
    return body.ok ? parseFedRemarkFeed(body.data, kind) : body;
}

/**
 * 연설·증언 두 피드를 읽어 합친다. 한쪽을 못 읽으면 그 피드만 빠지고 사유를 남긴다. 던지지 않는다 — 발언 요지의 덤 재료라
 * 못 읽어도 글은 기사만으로 나간다.
 */
export async function fetchFedRemarks(): Promise<readonly FedRemark[]> {
    const kinds: readonly FedRemarkKind[] = ['speech', 'testimony'];
    const results = await Promise.all(kinds.map(fetchFeed));
    return results.flatMap((result, index) => {
        if (result.ok) return result.data;
        console.warn(
            `[fed-remarks] ${kinds[index]} feed unavailable:`,
            redactDbErrorForLog(result.reason)
        );
        return [];
    });
}
