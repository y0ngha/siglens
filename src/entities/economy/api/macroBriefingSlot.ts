import 'server-only';
import { createGenerationSlot } from '@/shared/cache/generationSlot';

/**
 * 거시 브리핑의 생성 자리 — 허브 프리웜과 방문자 경로가 함께 쓴다.
 *
 * 시장 브리핑·다이제스트와 달리 성공 뒤의 쿨다운이 없다: 키가 하루 단위라 성공하면 캐시가 다음 생성을 막는다.
 */
export const macroBriefingSlot = createGenerationSlot<void>(
    () => 'hub-prewarm:macro-briefing-slot',
    null,
    '[macro-briefing-slot]'
);
