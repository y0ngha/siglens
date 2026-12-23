import type { NewsItem } from '@y0ngha/siglens-core';
import { MS_PER_DAY } from '@/shared/config/time';

/** 합친 목록의 최대 기사 수. 출처끼리 똑같이 나눠, 기사가 많은 출처 하나가 나머지를 밀어내지 않게 한다. */
export const MAX_LATEST_ARTICLES = 40;

/** 프롬프트에 싣는 본문의 길이 상한. 출처는 대개 도입부만 주지만 드물게 전문이 온다. */
const MAX_BODY_CHARS = 1_200;

const titleKey = (title: string): string =>
    title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

const byNewest = (a: NewsItem, b: NewsItem): number =>
    b.publishedAt.localeCompare(a.publishedAt);

/**
 * 제목과 본문을 한 줄로 펴고 긴 본문을 자른다. 줄바꿈이 남으면 기사 원문이 프롬프트의 구획이나 다른 기사처럼 보이는 글을
 * 만들 수 있다.
 */
function flatten(item: NewsItem): NewsItem {
    const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();
    const body = item.bodyEn === null ? null : oneLine(item.bodyEn);
    const flat = { ...item, titleEn: oneLine(item.titleEn), bodyEn: body };
    return body !== null && body.length > MAX_BODY_CHARS
        ? {
              ...flat,
              bodyEn: body.slice(0, MAX_BODY_CHARS),
              bodyTruncated: true,
          }
        : flat;
}

/** 제목이 같아도 이보다 떨어져 나온 기사는 다른 기사다("Why Nvidia Stock Is Falling Today"는 되풀이된다). */
const SAME_STORY_WINDOW_MS = 2 * MS_PER_DAY;

/**
 * 이미 본 기사를 뺀다. 주소(id)가 같거나, 며칠 안에 같은 제목으로 나왔으면 같은 기사로 본다. 출처마다 같은 기사를 다른 주소로
 * 준다.
 */
export function dropSeenArticles(
    items: readonly NewsItem[],
    seen: readonly Pick<NewsItem, 'id' | 'titleEn' | 'publishedAt'>[]
): NewsItem[] {
    // CONVENTIONS.md#CP-6 예외: 앞선 기사를 남기는 중복 제거라 본 것을 쌓아 가며 걸러야 한다. 불변으로 쌓으면 기사마다 집합을
    // 통째로 복사해 기사 수(출처당 최대 1,000건)의 제곱이 든다.
    const ids = new Set(seen.map(({ id }) => id));
    const published = new Map<string, number[]>();
    const remember = (key: string, time: number): void => {
        published.set(key, [...(published.get(key) ?? []), time]);
    };
    for (const { titleEn, publishedAt } of seen)
        remember(titleKey(titleEn), Date.parse(publishedAt));
    return items.filter(item => {
        const key = titleKey(item.titleEn);
        const time = Date.parse(item.publishedAt);
        const repeated = published
            .get(key)
            ?.some(other => Math.abs(other - time) <= SAME_STORY_WINDOW_MS);
        if (ids.has(item.id) || repeated === true) return false;
        ids.add(item.id);
        remember(key, time);
        return true;
    });
}

/**
 * 출처별 기사를 하나의 최신순 목록으로 합친다. 같은 기사가 여러 출처에 있으면 앞선 출처의 것을 남기므로, 본문을 주는 출처를
 * 앞에 둔다. 제 몫을 다 채우지 못한 출처의 자리는 나머지 기사 가운데 최신 것으로 채운다.
 */
export function mergeLatestNews(
    perSource: readonly (readonly NewsItem[])[]
): NewsItem[] {
    const share = Math.floor(
        MAX_LATEST_ARTICLES / Math.max(perSource.length, 1)
    );
    // 중복은 몫을 나누기 전에 지운다. 나중에 지우면 겹친 만큼 자리가 빈다.
    const owner = new Map(
        perSource.flatMap((items, source) =>
            items.map(item => [item, source] as const)
        )
    );
    const unique = dropSeenArticles(
        perSource.flatMap(items => items.toSorted(byNewest)),
        []
    );
    const taken = perSource.flatMap((_items, source) =>
        unique.filter(item => owner.get(item) === source).slice(0, share)
    );
    const chosen = new Set(taken);
    const rest = unique
        .filter(item => !chosen.has(item))
        .toSorted(byNewest)
        .slice(0, MAX_LATEST_ARTICLES - taken.length);
    return [...taken, ...rest].toSorted(byNewest).map(flatten);
}
