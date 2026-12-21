import { headers } from 'next/headers';
/**
 * 가입 퍼널 이벤트 수집점. 한 요청에 이벤트 하나 — 묶음 전송은 만들지 않는다(사건이
 * 드물고, 묶으면 `keepalive` 전송이 커진다).
 *
 * `presence` 하위인 이유는 `../route.ts`와 같다 — `analytics`·`track`·`collect` 경로는
 * EasyList 계열 차단 목록이 막는다. 봇·프로덕션·pepper·after() 구조도 그 라우트와 같다.
 *
 * 알려진 한계: 방문자·IP 단위 호출 제한(throttle)은 걸지 않았다. 공용 per-IP 제한 헬퍼가
 * 아직 없고(`checkShareRateLimit`은 공유 생성 전용 키·한도), 이 라우트는 유료 업스트림을
 * 부르지 않으며 본문 1KB 상한·카탈로그 검증·봇 필터 뒤에 1행 INSERT만 한다. 지금은 이
 * 정도의 노출을 감수한다 — 남용이 보이면 공용 헬퍼를 먼저 만들고 여기에 건다.
 */
import { constants } from 'node:http2';
import {
    createDailyPruner,
    noContent,
} from '@/app/api/presence/_shared/dailyPruner';
import { resolveUserId } from '@/app/api/presence/_shared/resolveUserId';
import {
    rejectUncountedRequest,
    resolveVisitorIdentity,
} from '@/app/api/presence/_shared/visitorIdentity';
import { readFunnelPayload } from '@/app/api/presence/funnel/_lib/readFunnelPayload';
import {
    DrizzleFunnelEventRepository,
    type FunnelEventRecord,
} from '@/entities/funnel/api';
import { getDatabaseClient } from '@/shared/db/client';
import { describeDbErrorForLog } from '@/shared/db/describeDbErrorForLog';
import { afterWithDrain } from '@/shared/lib/afterWithDrain';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { isEventRecordable } from '@/shared/lib/funnel/usageEvents';

const { HTTP_STATUS_BAD_REQUEST } = constants;

export const dynamic = 'force-dynamic';

/**
 * 개인정보처리방침이 고지한 보존 기간 — `visitor_days`와 같은 근거(전년 동월 비교).
 * **바꾸면 방침 본문(`db/seeds/terms/privacy/`)도 같이 바꿔야 한다.**
 */
const RETENTION_DAYS = 400;

const pruneOncePerDay = createDailyPruner(RETENTION_DAYS, '[funnel]');

/** 가입 퍼널 이벤트 수신 — 카탈로그에 맞는 이벤트 하나를 응답 뒤로 미뤄 기록하고 204, 본문이 틀리면 400이다. */
export async function POST(request: Request): Promise<Response> {
    const headerList = await headers();
    const rejected = rejectUncountedRequest(headerList);
    if (rejected !== null) return rejected;

    const payload = await readFunnelPayload(request);
    if (payload === null) {
        return new Response(null, { status: HTTP_STATUS_BAD_REQUEST });
    }
    // 방침 v19 시행 전의 이용 행태 이벤트는 형식이 맞아도 버린다. 클라이언트도 보내지 않지만 서버 시각으로 다시 막는다.
    if (!isEventRecordable(payload.event, Date.now())) return noContent();

    const identity = await resolveVisitorIdentity(
        headerList,
        '[funnel]',
        'funnel events'
    );
    if (!identity.ok) return identity.response;

    const event: FunnelEventRecord = {
        // `visitor_days`와 같은 입력 — 두 테이블을 같은 사람으로 잇는 열쇠다.
        visitorHash: identity.visitorHash,
        userId: await resolveUserId('[funnel]'),
        event: payload.event,
        context: payload.context,
    };
    const today = kstDateKey(new Date());
    // 헤더·쿠키는 위에서 다 읽었다 — 기록은 응답 뒤로 미룬다.
    afterWithDrain(() => recordAndPrune(today, event));
    return noContent();
}

/**
 * 기록 + 하루 1회 정리. 응답 뒤(`afterWithDrain`)에 돈다. DB 클라이언트 생성까지 try 안에
 * 둔다 — `DATABASE_URL` 부재로 던지면 작업이 통째로 reject해 로그 없이 사라진다
 * (`SERVER.md#SA-3`).
 */
async function recordAndPrune(
    today: string,
    event: FunnelEventRecord
): Promise<void> {
    let repo: DrizzleFunnelEventRepository;
    try {
        const { db } = getDatabaseClient();
        repo = new DrizzleFunnelEventRepository(db);
        await repo.record(event);
    } catch (error) {
        console.error(
            `[funnel] record failed: ${describeDbErrorForLog(error)}`
        );
        // 정리도 건너뛴다 — 이유는 `createDailyPruner` 참조.
        return;
    }
    await pruneOncePerDay(today, repo);
}
