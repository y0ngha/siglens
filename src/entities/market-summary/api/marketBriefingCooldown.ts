import 'server-only';
import { createGenerationSlot } from '@/shared/cache/generationSlot';
import type { DashboardScopeId } from '@/shared/config/dashboardScope';
import { SECONDS_PER_HOUR } from '@/shared/config/time';

/**
 * 시장 브리핑의 생성 간격(1시간, 시장별) — 크론과 방문자 경로가 **같은 키**를 공유한다.
 *
 * 브리핑의 core 캐시 키는 시세 요약(`MarketSummaryData`)에서 파생된다. 장이 열려 있는
 * 동안은 요약이 갱신될 때마다(미국 1분·한국 5분) 키가 갈리고, 키가 갈릴 때마다 LLM 호출이
 * 한 번씩 나갔다 — 크론은 tick마다, 방문자 경로는 거의 매분(2026-10 비용 감사). 서버가
 * 그리는 브리핑은 1시간 데이터 캐시(`peekBriefingStatic`)에서 나오므로 그보다 자주
 * 만들어도 첫 화면은 시간당 한 벌이다.
 *
 * 한 키를 두 경로가 함께 쓰므로 어느 쪽이 먼저 잡든 다른 쪽은 그 시간 동안 새로
 * 만들지 않는다. 키 철자는 이 모듈로 옮기기 전 크론(`hub-prewarm`)이 쓰던 것 그대로다 —
 * 배포 순간 이미 서 있던 쿨다운이 이어진다.
 */
const MARKET_BRIEFING_COOLDOWN_SECONDS = SECONDS_PER_HOUR;

/**
 * 크론과 방문자가 함께 쓰는 생성 자리 — 둘 다 생성 **전에** 잡아 한 명만 통과시킨다(확인과 표시를 가르면 그 사이 생성 동안
 * 다른 쪽이 또 만든다). 실패 뒤의 대기와 Redis 장애 때의 동작은 `createGenerationSlot`을 본다. 생성이 끝난 뒤의 실패(크론
 * 되읽기 등)에는 쿨다운을 그대로 둔다 — 비용은 이미 나갔다.
 */
export const marketBriefingSlot = createGenerationSlot(
    (scopeId: DashboardScopeId) =>
        `hub-prewarm:market-briefing-cooldown:${scopeId}`,
    MARKET_BRIEFING_COOLDOWN_SECONDS,
    '[market-briefing-cooldown]'
);
