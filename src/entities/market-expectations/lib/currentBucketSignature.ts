import {
    fedPathBucketSignature,
    outcomeBucketSignature,
    type BucketSignature,
} from '@/entities/market-expectations/lib/bucketChange';
import { fedInputsFromLatest } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type { LatestByFamily } from '@/entities/market-expectations/lib/displayModel';
import { computeFedPath } from '@/entities/market-expectations/lib/fedPath';
import type {
    ExpectationFamily,
    MarketExpectation,
    ZqRaw,
} from '@/entities/market-expectations/model';

const ZQ_PREFIX = 'zq:';

export interface CurrentBucketSignatureInput {
    /** 이번 tick이 Redis에 쓴 가족별 항목(이어 붙인 직전 항목 포함). */
    readonly byFamily: ReadonlyMap<
        ExpectationFamily,
        readonly MarketExpectation[]
    >;
    /** 이번에 새로 받은 ZQ 원본. 못 받았으면 `null`. */
    readonly freshZqRaw: ZqRaw | null;
    readonly previous: BucketSignature | null;
    readonly now: Date;
}

/**
 * 이번 tick의 화면 구간 서명: 분포형 기대 + 선물에서 계산한 금리 경로.
 *
 * ZQ를 이번에 못 받았으면 금리 경로를 다시 계산하지 않고 직전 서명의 `zq:` 줄을 그대로 둔다 — 한 출처의 일시 실패가
 * 금리 경로 줄을 통째로 지워 "바뀜"으로 세는 것을 막는다(화면은 마지막 정상 ZQ 원본으로 그대로 나온다).
 */
export function currentBucketSignature(
    input: CurrentBucketSignatureInput
): BucketSignature {
    const items = [...input.byFamily.values()].flat();
    const latest: LatestByFamily = Object.fromEntries(
        [...input.byFamily].map(([family, familyItems]) => [
            family,
            { asOf: input.now.toISOString(), items: familyItems },
        ])
    );
    const zqPart =
        input.freshZqRaw === null
            ? Object.fromEntries(
                  Object.entries(input.previous ?? {}).filter(([key]) =>
                      key.startsWith(ZQ_PREFIX)
                  )
              )
            : fedPathBucketSignature(
                  computeFedPath({
                      contracts: input.freshZqRaw.contracts,
                      ...fedInputsFromLatest(latest),
                      now: input.now,
                  })?.meetings ?? null
              );
    return { ...outcomeBucketSignature(items), ...zqPart };
}
