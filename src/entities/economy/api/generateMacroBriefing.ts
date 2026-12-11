import 'server-only';
import { runMacroBriefing } from '@y0ngha/siglens-core';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type {
    BriefingMarketContextOption,
    MacroBriefingActionResult,
} from '@/shared/lib/types';
import { getEconomySnapshot } from './economySnapshotCache';

/**
 * /economy 거시 브리핑 생성 — `submitMarketBriefingAction` 미러. 분석 스트림 라우트(`dispatch.ts`)가 부른다.
 *
 * `'use server'` 액션이 아니라 server-only 모듈이다. 시장 기대 맥락(`marketContext`)을 호출부(app)가 풀어 넘기는데, 액션으로
 * 두면 그 인자를 클라이언트가 보낼 수 있어 프롬프트에 들어가는 값을 임의로 정하게 된다. 그리고 economy 슬라이스가 시장 기대
 * 슬라이스를 import하면 둘이 서로를 부르는 순환이 된다(시장 기대가 경제 캘린더를 읽는다) — 그래서 맥락은 위에서 받는다.
 *
 * 캐시된 EconomySnapshot을 입력으로 core `runMacroBriefing`에 위임한다(redis HIT 시
 * cached, miss 시 생성). **User-Agent로 가르지 않는다** — Googlebot WRS의 `/economy`
 * 렌더가 브리핑 대신 차단 안내문을 색인하던 문제의 근거와 비용 판단은
 * `submitMarketBriefingAction` JSDoc과 같다.
 *
 * ## 서버사이드 rate-limit 없음 (known risk, documented)
 *
 * 현재 이 action에는 IP 기반 서버사이드 rate-limit이 없다. 기본 dedup은 두 계층으로
 * 제공된다:
 * 1. **core 캐시 키**: 같은 UTC 날짜 버킷·같은 입력이면 생성은 한 번뿐이고 이후는 cached다.
 * 2. **클라 mount-only 호출**: `useMacroBriefing` hook이 `useQuery` + `staleTime: Infinity`로
 *    마운트 1회만 호출한다(QueryClient 캐시가 살아있는 한 재호출 없음).
 *
 * 남은 위험: 동일 날짜 버킷 내 N명의 첫 방문자가 동시에 도착하면 N개의 worker job이
 * 제출될 수 있다. worker 비용·queue 압박이 문제가 되면 `@upstash/ratelimit`을 IP 키로
 * 도입해 이 action에 gate를 추가하면 된다(rate-limit 초과 시 `{ ok: false, error:
 * 'rate_limited' }` 반환으로 클라가 graceful 처리 가능).
 */
export async function generateMacroBriefing(
    signal: AbortSignal | undefined,
    marketContext: BriefingMarketContextOption
): Promise<MacroBriefingActionResult> {
    try {
        const snapshot = await getEconomySnapshot();
        // 읽기(`peekMacroBriefingStatic`·프리웜)와 같은 시장 기대 옵션을 준다 — 키에 접히는 값이다.
        const briefing = await runMacroBriefing(snapshot, {
            signal,
            ...marketContext,
        });
        return { briefing };
    } catch (e) {
        console.error(
            '[generateMacroBriefing] failed:',
            redactDbErrorForLog(e)
        );
        return { ok: false, error: 'server_error' };
    }
}
