/**
 * 재분석 버튼 상태 판정 — 분석 중 / 쿨다운 / 대기 중 하나를 고르고 남은 시간을 분·초로 나눈다.
 * 번역은 버튼 컴포넌트가 리터럴 키로 한다(extract.mjs가 키를 정적으로 수집하도록).
 */
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from '@/shared/config/time';

export type ReanalyzeLabelKind = 'analyzing' | 'cooldown' | 'idle';

/** 남은 쿨다운. 문구가 "N분 N초 뒤에"·"N초 뒤에"로 읽히도록 분과 초를 따로 준다. */
export interface CooldownParts {
    minutes: number;
    seconds: number;
}

/** 남은 쿨다운(ms)을 분·초로 나눈다(초 단위 올림). */
export function splitCooldown(ms: number): CooldownParts {
    const totalSec = Math.ceil(ms / MS_PER_SECOND);
    return {
        minutes: Math.floor(totalSec / SECONDS_PER_MINUTE),
        seconds: totalSec % SECONDS_PER_MINUTE,
    };
}

/** 재분석 버튼 문구의 종류. 분석 중이 쿨다운보다 우선한다. */
export function selectReanalyzeLabelKind(
    isAnalyzing: boolean,
    cooldownMs: number
): ReanalyzeLabelKind {
    if (isAnalyzing) return 'analyzing';
    if (cooldownMs > 0) return 'cooldown';
    return 'idle';
}
