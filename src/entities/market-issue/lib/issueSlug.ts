import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';

const MAX_BASE_LENGTH = 60;

export interface IssueSlugInput {
    /** 사건 키(kebab-case 영문). 있으면 슬러그의 본체가 된다. */
    eventKey: string | null;
    /** 사건 키가 없을 때 해시로 쓰는 제목. */
    titleKo: string;
    firstSeen: Date;
}

/** 슬러그에 쓸 수 있는 ASCII만 남긴 kebab-case. 쓸 글자가 없으면 빈 문자열. */
export function toAsciiKebab(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

/** FNV-1a 32비트. 암호용이 아니라 같은 제목에 같은 슬러그를 주는 안정 해시다. */
function fnv1a(value: string): string {
    let hash = 0x811c9dc5;
    for (const char of value) {
        hash ^= char.codePointAt(0) ?? 0;
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
}

/** 첫 기사 시각의 한국 날짜 `YYYYMMDD`. */
function kstDateStamp(date: Date): string {
    return new Date(date.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
}

/**
 * 이슈의 영구 주소 조각. `{본체}-{YYYYMMDD(KST)}`이고 본체는 사건 키(ASCII kebab, 60자까지)이거나, 키에서 쓸 글자가
 * 안 남으면 `issue-{제목 해시}`다. 입력이 같으면 항상 같은 값이라 크론 재실행에도 한 이슈로 모인다.
 * 같은 날 같은 키의 별개 이슈와 겹치는 것은 `uniqueIssueSlug`가 푼다.
 */
export function issueSlug(input: IssueSlugInput): string {
    const fromKey = toAsciiKebab(input.eventKey ?? '')
        .slice(0, MAX_BASE_LENGTH)
        .replace(/-+$/, '');
    const base =
        fromKey === '' ? `issue-${fnv1a(input.titleKo.trim())}` : fromKey;
    return `${base}-${kstDateStamp(input.firstSeen)}`;
}

/** `slug`가 `taken`에 있으면 `-2`, `-3`…을 붙여 비어 있는 첫 값을 돌려준다. */
export function uniqueIssueSlug(
    slug: string,
    taken: ReadonlySet<string>
): string {
    if (!taken.has(slug)) return slug;
    for (let n = 2; ; n++) {
        const candidate = `${slug}-${n}`;
        if (!taken.has(candidate)) return candidate;
    }
}

export interface ResolveIssueSlugInput extends IssueSlugInput {
    /**
     * `findOpen`으로 이미 있는 이슈에 묶였다면 그 이슈의 저장된 `slug`. 영구 주소는 처음 정해진 뒤 바뀌지
     * 않는다 — 재시도·새 기사가 같은 이슈를 다시 쓸 때 새 슬러그(`-2`)를 만들면 한 이슈가 두 행으로 갈라진다.
     */
    existing: { slug: string } | null;
    /** 이미 쓰인 슬러그들(`listSlugsWithPrefix`). 새 이슈의 충돌을 푸는 데만 쓴다. */
    taken: ReadonlySet<string>;
}

/**
 * 이슈를 쓸 슬러그를 정한다. 기존 이슈에 묶였으면 저장된 슬러그를 그대로 쓴다(슬러그의 날짜는 처음 저장된 `first_seen`
 * 기준이라 새 입력의 `firstSeen`은 쓰지 않는다). 새 이슈만 `issueSlug`로 만들고, 충돌은 자기 자신이 아니라 남의 슬러그와만
 * 푼다.
 */
export function resolveIssueSlug(input: ResolveIssueSlugInput): string {
    if (input.existing !== null) return input.existing.slug;
    return uniqueIssueSlug(issueSlug(input), input.taken);
}
