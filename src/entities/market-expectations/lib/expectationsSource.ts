import type { CalendarEstimateRow } from '@/entities/market-expectations/lib/consensus';
import type {
    LatestInput,
    OutcomeRecordInput,
    WeekAgoInput,
    ZqRawInput,
} from '@/entities/market-expectations/lib/displayModel';
import type { ExpectationFamily } from '@/entities/market-expectations/model';

/**
 * 페이지가 저장소에서 읽는 것의 포트. 화면 쪽 코드는 저장소 구현(Redis·DB)을 모르고 이 모양만 안다.
 *
 * 구현은 E2(`entities/market-expectations/api`)의 `expectationCache`와 `expectationRepository`다. 반환 모양은 E2의
 * `LatestExpectations`·`ZqRaw`·`ExpectationSnapshotRow`·`ExpectationOutcomeRecord`에서 필요한 필드만 뽑은 것이라
 * 그 값을 그대로 넘겨도 구조가 맞는다.
 *
 * | 메서드 | E2 구현 |
 * |---|---|
 * | `readLatest(family)` | `redisExpectationCache.readLatest(family)` |
 * | `readZqRaw(now)` | `redisExpectationCache.readZqRaw(now)` |
 * | `weekAgoMany(subjects, now)` | `DrizzleExpectationRepository.weekAgoMany(subjects, now)` |
 * | `listRecentOutcomes(limit)` | **E2에 없다.** 저장소에 `listRecentOutcomes(limit)`(결과 기록 최신순)을 더해야 한다 |
 *
 * 모든 메서드는 실패를 던지지 않아도 되고, 던져도 로더(`assembleExpectationsDisplay`)가 그 읽기만 비운 값으로 삼는다.
 */
export interface ExpectationsSource {
    /** 가족별 최신 값(Redis `mx:latest:v1:{family}`). 없거나 만료되면 `null`. */
    readLatest(family: ExpectationFamily): Promise<LatestInput | null>;
    /** 마지막 정상 ZQ 원본. 26시간이 지났으면 `null`. */
    readZqRaw(now: Date): Promise<ZqRawInput | null>;
    /** 대상별 약 1주 전 스냅샷을 한 번에. 없는 대상은 빈 배열이거나 키가 없다. */
    weekAgoMany(
        subjects: readonly string[],
        now: Date
    ): Promise<Readonly<Record<string, readonly WeekAgoInput[]>>>;
    /** 기록된 결과 최신순. */
    listRecentOutcomes(limit: number): Promise<readonly OutcomeRecordInput[]>;
    /**
     * 경제 캘린더의 예정 발표(예상치 포함). 있으면 물가·고용 행에 예상치가 붙고, 없거나 읽지 못하면 예상치 줄만 빠진다.
     * 구현하지 않아도 된다(옛 호출부).
     */
    readCalendarEstimates?(now: Date): Promise<readonly CalendarEstimateRow[]>;
}
