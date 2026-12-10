import type { MarketWrapActiveIssue } from '@y0ngha/siglens-core';
import type { SnapshotActiveIssue } from '@/entities/market-article/model';
import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';
import type { MarketIssueTopicValue } from '@/shared/db/constants';

/*
 * 이 파일의 한국어는 화면 문구가 아니라 core 글 생성 모델이 읽는 입력이다(I18N.md: AI 프롬프트·모델 입력).
 * 주제 이름은 모델이 영문 키(`monetary_policy`)를 글에 옮기지 않도록 한국어로 준다.
 */
const TOPIC_LABEL: Readonly<Record<MarketIssueTopicValue, string>> = {
    monetary_policy: '통화정책',
    macro_surprise: '경제지표 서프라이즈',
    fiscal: '재정',
    trade_sanctions: '무역·제재',
    war_conflict: '전쟁·분쟁',
    financial_system: '금융 시스템',
    market_structure: '시장 구조',
    megacap: '대형 기술주',
    crypto: '암호화폐',
    other: '기타',
};

/** `2026-12-08T13:00:00.000Z` → `12월 8일 22시`(한국 시간). 모델이 그대로 옮겨 쓴다. */
function firstSeenLabel(iso: string): string {
    const kst = new Date(Date.parse(iso) + KST_OFFSET_HOURS * MS_PER_HOUR);
    return `${kst.getUTCMonth() + 1}월 ${kst.getUTCDate()}일 ${String(kst.getUTCHours()).padStart(2, '0')}시`;
}

/**
 * 스냅샷에 박제된 활성 이슈를 core 입력으로 옮긴다. 순수 함수다. 요약은 이미 첫 문장 한 줄이라 그대로 싣는다 — core 규칙이
 * 글이 요약에 찍힌 사실만 말하게 한다. 없으면 `undefined`라 호출부가 필드를 생략한다(core 입력이 이전과 같게 렌더된다).
 */
export function toWrapActiveIssues(
    issues: readonly SnapshotActiveIssue[] | undefined
): MarketWrapActiveIssue[] | undefined {
    if (issues === undefined || issues.length === 0) return undefined;
    return issues.map(issue => ({
        title: issue.title,
        summary: issue.summary,
        topic: TOPIC_LABEL[issue.topic],
        firstSeenAt: firstSeenLabel(issue.firstSeenAt),
    }));
}
