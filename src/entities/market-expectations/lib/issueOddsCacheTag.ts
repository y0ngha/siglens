/** 이슈 한 건에 이어진 사건 확률을 읽는 데이터 캐시의 태그. 크론이 이음이 바뀔 때만 무효화한다. */
export function issueOddsCacheTag(slug: string): string {
    return `issue-odds:${slug}`;
}
