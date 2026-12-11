import { handleLeasedCron } from '@/app/api/cron/leasedCron';
import { isExplainerEnabled } from '@/shared/api/explainerEnabled';
import { MS_PER_MINUTE, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { createIssueExplainerDeps } from './createDeps';
import { runIssueExplainers } from './runIssueExplainers';

function settled<T>(result: PromiseSettledResult<T>): T | { error: string } {
    if (result.status === 'fulfilled') return result.value;
    console.error(
        '[explainer] step failed:',
        redactDbErrorForLog(result.reason)
    );
    return { error: 'failed' };
}

/** 락 TTL. 데드라인 + 마지막 작업 한 건의 최악 시간보다 커야 한다. 매시간 도는 크론의 주기(60분)보다는 훨씬 짧다. */
const LEASE_TTL_SECONDS = 20 * SECONDS_PER_MINUTE;

/** 이 시간이 지나면 새 작업을 시작하지 않고, 진행 중인 모델 호출도 끊는다. */
const DEADLINE_MS = 15 * MS_PER_MINUTE;

/**
 * 해설 크론 — EventBridge가 매시간 부른다(`infra/aws/26-explainer-cron.sh`). 공개된 이슈에 공식 문서로 푼 해설 구역을 붙인다
 * (제도 변경·통화정책 이슈). 이슈가 공개된 뒤 한 시간 안에 해설이 붙게 하려고 매시간이다. 일이 없는 시간(해설이 필요한 이슈가
 * 없음)은 DB 한 번 읽고 끝난다.
 *
 * 거시 용어 해설(CPI·FOMC 같은 용어 글)은 이 크론이 만들지 않는다: 주제 목록 전체를 한 번에 쓴다
 * (`scripts/explainer/generateAll.ts`, 가이드처럼 운영자가 돌린다).
 *
 * 한 번의 일: 공식 근거 문서 받기 + 쓰기 모델 호출 + 같은 모델의 문장별 검증 + 다른 모델의 읽기 감사. 모델 호출이
 * 네 번 가까이 이어져 몇 분이 걸릴 수 있어, 락 TTL 20분은 데드라인 15분 + 정리 시간을 덮는다. 모델 호출 도중에도
 * 데드라인(`AbortSignal.timeout`)에서 끊는다. 한 번이 길어져도 다음 시간 전에 끝나 겹치지 않고, 수동 호출과의 겹침은 락이
 * 막는다. 킬 스위치(`EXPLAINER_ENABLED`, 기본 꺼짐)가 꺼지면 락만 잡았다 풀고 아무것도 부르지 않는다.
 */
export function PATCH(request: Request): Promise<Response> {
    return handleLeasedCron(request, {
        name: 'explainer',
        leaseTtlSeconds: LEASE_TTL_SECONDS,
        deadlineMs: DEADLINE_MS,
        run: async ({ isDeadlineReached }) => {
            if (!isExplainerEnabled()) return { skipped: 'disabled' };
            const now = new Date();
            const deadlineSignal = AbortSignal.timeout(DEADLINE_MS);
            const [issue] = await Promise.allSettled([
                runIssueExplainers(createIssueExplainerDeps(), {
                    now,
                    isDeadlineReached,
                    deadlineSignal,
                }),
            ]);
            return { issue: settled(issue) };
        },
    });
}
