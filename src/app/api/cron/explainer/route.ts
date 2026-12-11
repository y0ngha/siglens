import { handleLeasedCron } from '@/app/api/cron/leasedCron';
import { isExplainerEnabled } from '@/shared/api/explainerEnabled';
import { MS_PER_MINUTE, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { createExplainerDeps, createIssueExplainerDeps } from './createDeps';
import { runExplainer } from './runExplainer';
import { runIssueExplainers } from './runIssueExplainers';

function settled<T>(result: PromiseSettledResult<T>): T | { error: string } {
    if (result.status === 'fulfilled') return result.value;
    console.error(
        '[explainer] step failed:',
        redactDbErrorForLog(result.reason)
    );
    return { error: 'failed' };
}

/** 락 TTL. 데드라인 + 마지막 작업 한 건의 최악 시간보다 커야 한다. */
const LEASE_TTL_SECONDS = 20 * SECONDS_PER_MINUTE;

/** 이 시간이 지나면 새 작업을 시작하지 않고, 진행 중인 모델 호출도 끊는다. */
const DEADLINE_MS = 15 * MS_PER_MINUTE;

/**
 * 해설 크론 — EventBridge가 하루 한 번 부른다(`infra/aws/26-explainer-cron.sh`). 용어 해설을 주 1편까지 만든다.
 *
 * 한 번에 두 가지를 한다: 용어 해설(주 1편)과 이슈 해설(공식 문서가 있는 제도 변경·통화정책 이슈). 두 일은 같은 락·데드라인을 쓴다.
 *
 * 한 번의 일: 공식 근거 문서 받기 + 쓰기 모델 호출 + 같은 모델의 문장별 검증 + 다른 모델의 읽기 감사. 모델 호출이
 * 네 번 가까이 이어져 몇 분이 걸릴 수 있어, 락 TTL 20분은 데드라인 15분 + 정리 시간을 덮는다. 모델 호출 도중에도
 * 데드라인(`AbortSignal.timeout`)에서 끊는다. 하루 한 번이라 겹침은 없지만 수동 호출과의 겹침은 락이 막는다.
 * 킬 스위치(`EXPLAINER_ENABLED`, 기본 꺼짐)가 꺼지면 락만 잡았다 풀고 아무것도 부르지 않는다.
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
            // 모델 호출이 겹쳐 서로 느려지지 않게 차례로 돈다: 용어 해설 먼저, 데드라인이 남았을 때만 이슈 해설. 두 일은 서로
            // 막지 않는다: 한쪽이 던져도 다른 쪽은 돌고, 던진 쪽은 로그를 남기고 결과에 오류로 적는다.
            const options = { now, isDeadlineReached, deadlineSignal };
            const [term] = await Promise.allSettled([
                runExplainer(createExplainerDeps(), options),
            ]);
            const issue: PromiseSettledResult<unknown> = isDeadlineReached()
                ? { status: 'fulfilled', value: { skipped: 'deadline' } }
                : (
                      await Promise.allSettled([
                          runIssueExplainers(
                              createIssueExplainerDeps(),
                              options
                          ),
                      ])
                  )[0];
            return { term: settled(term), issue: settled(issue) };
        },
    });
}
