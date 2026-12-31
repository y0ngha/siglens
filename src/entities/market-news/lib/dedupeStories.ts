import { MS_PER_HOUR } from '@/shared/config/time';

/** 유입 경로를 적는 쿼리 이름. 기사를 가리키지 않으므로 떼고 비교한다. */
const TRACKING_PARAM_RE =
    /^(?:utm_.+|fbclid|gclid|cmpid|mod|ref|src|source)$/iu;

/**
 * 추적용 쿼리와 `#…`를 뗀 주소. 쿼리를 통째로 떼지 않는다: 국내 매체는 기사 번호를 쿼리에 싣는 곳이 많아
 * (`articleView.html?idxno=123`) 한 매체의 모든 기사가 같은 주소가 된다. 주소로 읽을 수 없으면 그대로 쓴다.
 */
function articleUrlKey(url: string): string {
    if (!URL.canParse(url)) return url;
    const parsed = new URL(url);
    const kept = [...parsed.searchParams]
        .filter(([name]) => !TRACKING_PARAM_RE.test(name))
        .map(([name, value]) => `${name}=${value}`)
        .toSorted();
    return `${parsed.host}${parsed.pathname.replace(/\/$/u, '')}?${kept.join('&')}`;
}

/**
 * 같은 제목을 같은 기사로 보는 발행 시각 차이. 매일 같은 제목으로 나오는 정기 기사("[표] 오늘의 증시 일정")를 합치지 않도록
 * 하루보다 짧게 둔다.
 */
const SAME_TITLE_WINDOW_MS = 18 * MS_PER_HOUR;

/**
 * 비교용 제목. 글자와 숫자만 남겨 문장 부호와 띄어쓰기만 다른 제목을 잇되, 뜻을 바꾸는 부호는 남긴다: 숫자 사이의 소수점
 * ("1.2%"와 "12%")과 방향(`+`, 숫자 앞의 `-`, 화살표). 같은 방향을 적는 다른 글자(`–`, `—`, `−`, `▲`, `⬆`, `▼`, `⬇` 등)는
 * 하나로 모은다.
 */
function titleKey(title: string): string {
    return title
        .normalize('NFC')
        .toLowerCase()
        .replace(/[–—−－]/gu, '-')
        .replace(/[▲△▴⬆↗🔺]/gu, '↑')
        .replace(/[▼▽▾⬇↘🔻]/gu, '↓')
        .replace(/\.(?!\d)|(?<![\d-])\.(?=\d)|-(?!\p{Sc}?\.?\d)/gu, '')
        .replace(/[^\p{L}\p{N}.+\-↑↓]/gu, '');
}

/**
 * 여러 피드에 실린 같은 기사를 하나로 줄인다. 주소가 같거나, 제목이 같고 발행 시각이 {@link SAME_TITLE_WINDOW_MS} 안이면
 * 같은 기사로 보고 앞에 온 것을 남긴다(최신순 입력이면 가장 최신 것). 입력 순서는 지킨다.
 *
 * CONVENTIONS.md#CP-6 예외: 본 주소와 제목을 한곳에 모아 O(N)으로 비교한다. 행마다 새로 만들면 O(N²)이다.
 */
export function dedupeStories<
    T extends { url: string; titleEn: string; publishedAt: Date },
>(rows: readonly T[]): T[] {
    const seenUrls = new Set<string>();
    /** 제목마다 남긴 기사의 발행 시각. */
    const keptAtByTitle = new Map<string, number>();
    return rows.filter(row => {
        const url = articleUrlKey(row.url);
        const title = titleKey(row.titleEn);
        const publishedAt = row.publishedAt.getTime();
        const keptAt = keptAtByTitle.get(title);
        const isRepeat =
            seenUrls.has(url) ||
            (keptAt !== undefined &&
                Math.abs(keptAt - publishedAt) <= SAME_TITLE_WINDOW_MS);
        seenUrls.add(url);
        if (!isRepeat && title !== '') keptAtByTitle.set(title, publishedAt);
        return !isRepeat;
    });
}
