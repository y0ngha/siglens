/**
 * 봉 주기 잠금 판정 — 칩(`TimeframeSelector`)과 모바일 선택 상자(`TimeframeSelect`)가 함께 쓴다.
 */
import type { Timeframe } from '@y0ngha/siglens-core';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';

interface TimeframeTier {
    isFreeTier: boolean;
    isTierHydrated: boolean;
}

/** 무료 등급은 일봉만 고를 수 있다. 티어를 아직 모르면 잠금으로 치지 않는다(컨트롤 전체가 비활성이다). */
export function isTimeframeLocked(
    timeframe: Timeframe,
    { isFreeTier, isTierHydrated }: TimeframeTier
): boolean {
    return isTierHydrated && isFreeTier && timeframe !== '1Day';
}

interface PickTimeframeHandlers {
    onChange: (timeframe: Timeframe) => void;
    onLockedClick?: () => void;
}

/** 잠긴 프레임이면 퍼널 이벤트를 남기고 가입 안내를 연다. 아니면 프레임을 바꾼다. */
export function pickTimeframe(
    timeframe: Timeframe,
    locked: boolean,
    { onChange, onLockedClick }: PickTimeframeHandlers
): void {
    if (locked) {
        trackFunnelEvent('gate_clicked', { gate: 'timeframe' });
        onLockedClick?.();
        return;
    }
    onChange(timeframe);
}
