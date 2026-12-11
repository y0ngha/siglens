import type { MarketIssueRecord } from '../model';

/**
 * 이슈가 **독자에게 공개된 시각**: 브리프가 검사·검토를 통과해 제목과 요약이 붙은 순간이다(`verification.brief.lastAttemptAt`).
 * 통과한 시도가 `saveBrief`로 저장되면 이 기록은 더 갱신되지 않는다(`briefVerified`가 참이면 거절·공급자 오류 기록이 덮지 못하고,
 * 판정 단계는 이 기록을 그대로 이어 받는다).
 *
 * `firstSeen`(첫 기사 시각)은 브리프가 통과하기 전의 시각이라 그 시점에는 페이지가 없었다. 통과 기록이 없는 옛 행은
 * `firstSeen`으로 대신한다.
 */
export function issuePublishedAt(
    issue: Pick<MarketIssueRecord, 'firstSeen' | 'verification'>
): string {
    const { briefVerified, brief } = issue.verification;
    const verifiedAt = brief?.lastAttemptAt;
    return briefVerified &&
        typeof verifiedAt === 'string' &&
        !Number.isNaN(Date.parse(verifiedAt))
        ? verifiedAt
        : issue.firstSeen;
}

/**
 * 이슈 페이지가 **마지막으로 바뀐 시각**: 마지막 기사 시각(`lastSeen`), 브리프가 검증된 시각, 해설이 붙은 시각(`explainer.generatedAt`)
 * 중 가장 늦은 것이다. 해설은 기사가 오지 않아도 페이지 본문에 구역을 더하는 변경이라 `lastSeen`만 보면 `dateModified`·`lastmod`가
 * 그 변경을 놓친다. `updatedAt` 열은 판정 tick마다 갱신돼(내용이 같아도) 쓰지 않는다. 읽을 수 없는 시각은 건너뛴다.
 */
export function issueModifiedAt(
    issue: Pick<MarketIssueRecord, 'firstSeen' | 'lastSeen' | 'verification'>
): string {
    const candidates = [
        issue.lastSeen,
        issuePublishedAt(issue),
        issue.verification.explainer?.generatedAt,
    ].flatMap(value => {
        if (typeof value !== 'string') return [];
        const time = Date.parse(value);
        return Number.isNaN(time) ? [] : [{ value, time }];
    });
    return candidates.reduce(
        (latest, candidate) =>
            candidate.time > latest.time ? candidate : latest,
        { value: issue.lastSeen, time: Date.parse(issue.lastSeen) }
    ).value;
}
