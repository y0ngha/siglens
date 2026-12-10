import { bucket5pp, type FedPathMeeting } from '@y0ngha/siglens-core';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import { EXPECTATIONS_DISPLAY_SOURCES } from '@/shared/config/marketExpectations';

/**
 * 화면이 말하는 확률 한 줄마다 5%p 구간 하나. 키는 `출처:대상:결과`다.
 * 화면은 5%p 단위로만 보여 주므로 같은 구간 안의 흔들림은 화면을 바꾸지 않는다.
 */
export type BucketSignature = Readonly<Record<string, number>>;

export interface BucketChange {
    readonly changed: boolean;
    /** 구간이 달라진 줄 수(처음·사라진 줄 포함). */
    readonly changedCount: number;
}

/**
 * 표시 대상 출처의 분포형 기대를 구간 서명으로 만든다. 얇은 시장은 화면에서 흐리게만 보이고 결론을 만들지 않으므로
 * 서명에 넣지 않는다 — 거래가 적은 시장의 흔들림이 페이지를 새로 굽게 하면 안 된다.
 */
export function outcomeBucketSignature(
    items: readonly MarketExpectation[]
): BucketSignature {
    return Object.fromEntries(
        items
            .filter(
                item =>
                    item.outcomes !== null &&
                    item.quality === 'ok' &&
                    EXPECTATIONS_DISPLAY_SOURCES.includes(item.source)
            )
            .flatMap(item =>
                (item.outcomes ?? []).map(outcome => [
                    `${item.source}:${item.subject}:${outcome.key}`,
                    bucket5pp(outcome.prob),
                ])
            )
    );
}

/** 선물에서 계산한 금리 경로(`impliedFedPath`)의 구간 서명. 키는 `zq:결정일:목표 상단`이다. */
export function fedPathBucketSignature(
    path: readonly FedPathMeeting[] | null
): BucketSignature {
    return Object.fromEntries(
        (path ?? []).flatMap(meeting =>
            meeting.outcomes.map(outcome => [
                `zq:${meeting.meeting}:${outcome.upper}`,
                bucket5pp(outcome.prob),
            ])
        )
    );
}

/**
 * 두 서명을 비교한다. 없는 줄은 0%로 센다 — 새로 생긴 결과가 5% 미만이면 화면에 오르지 않으니 바뀐 것이 아니다.
 * `previous`가 `null`이면(처음이거나 저장된 서명이 만료됨) 화면이 한 번도 만들어지지 않았다고 보고 바뀐 것으로 센다.
 */
export function detectBucketChange(
    previous: BucketSignature | null,
    next: BucketSignature
): BucketChange {
    if (previous === null) {
        return { changed: true, changedCount: Object.keys(next).length };
    }
    const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
    const changedCount = [...keys].filter(
        key => (previous[key] ?? 0) !== (next[key] ?? 0)
    ).length;
    return { changed: changedCount > 0, changedCount };
}
