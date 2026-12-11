import { wantsKoreaImplication } from '@y0ngha/siglens-core';
import type { MarketIssueRecord } from '../model';

type IssueScope = Pick<MarketIssueRecord, 'market' | 'topic'>;

/** core가 받는 시장 값. 저장된 값이 모르는 문자열이면(옛 행) 미국이다. */
export function issueMarketForCore(
    issue: Pick<IssueScope, 'market'>
): 'us' | 'kr' {
    return issue.market === 'kr' ? 'kr' : 'us';
}

/**
 * 이 이슈가 "한국 투자자에게 주는 의미" 칸을 가질 수 있는가: 미국 시장 구조 이슈만이다(판정은 core가 한다).
 * 범위 밖 이슈에 옛 브리프가 남긴 문장은 이 판정으로 보이지 않게 한다. `topic !== 'other'`는 타입 좁히기다 — 저장 주제에는
 * core의 `MarketIssueTopic`에 없는 `other`가 있어 그대로 넘길 수 없다.
 */
export function showsKoreaImplication(issue: IssueScope): boolean {
    return (
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — core는 `market_structure`에만 참을 낸다. 이 검사는 `other`를 빼 타입을 좁히기 위한 것이다
        issue.topic !== 'other' &&
        wantsKoreaImplication({
            topic: issue.topic,
            market: issueMarketForCore(issue),
        })
    );
}
