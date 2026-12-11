import type { ExpectationOutcome } from '@/entities/market-expectations/model';

/** 연준 결정 결과를 출처와 상관없이 "몇 칸 움직였나"로 읽은 값. */
export interface FedOutcomeStep {
    /** 인상은 양수, 동결은 0, 인하는 음수(25bp가 1). `over`면 그 칸 수 이상이다. */
    readonly steps: number;
    /** "50bp 이상"처럼 정확한 폭을 모르고 최소만 안다. */
    readonly over: boolean;
}

/** Kalshi 시장 티커 끝마디: `H0` 동결, `H25` 25bp 인상, `H26` 25bp 초과 인상, `C25`·`C26`은 인하. */
const KALSHI_KEY = /^([HC])(\d+)$/;
/**
 * 중앙은행(한국은행·일본은행·ECB) 결정의 끝마디: `HOLD` 동결, `H25` 1~25bp 인상, `H25P`·`C25P`는 25bp 초과 인하·인상.
 * 연준(`H26`)과 달리 초과를 `P` 접미사로 쓴다. 한 칸 크기(25bp)는 연준과 같게 읽는다.
 */
const CENTRAL_BANK_KEY = /^([HC])25(P?)$/;
/** Polymarket 결과 이름: `No change`, `25 bps decrease`, `50+ bps increase`. */
const POLYMARKET_LABEL = /^(\d+)(\+?)\s*bps?\s*(increase|hike|decrease|cut)$/i;
const BP_PER_STEP = 25;
/**
 * Kalshi는 "25bp 초과"를 `26`으로 표시한다. 연준은 25bp 단위로 움직이니 25bp를 넘으면 50bp 이상(2칸 이상)이다.
 */
const KALSHI_OVER_MARKER = 26;
const KALSHI_OVER_STEPS = 2;

/** 읽을 수 없으면 `null` — 화면은 출처가 준 이름을 그대로 보인다. */
export function readFedOutcomeStep(
    outcome: Pick<ExpectationOutcome, 'key' | 'label'>
): FedOutcomeStep | null {
    const key = outcome.key.toUpperCase();
    if (key === 'HOLD') return { steps: 0, over: false };
    const central = CENTRAL_BANK_KEY.exec(key);
    if (central?.[2] === 'P') {
        return {
            steps: (central[1] === 'H' ? 1 : -1) * KALSHI_OVER_STEPS,
            over: true,
        };
    }
    const kalshi = KALSHI_KEY.exec(key);
    if (kalshi !== null) {
        const sign = kalshi[1] === 'H' ? 1 : -1;
        const bp = Number(kalshi[2]);
        if (bp === 0) return { steps: 0, over: false };
        const over = bp === KALSHI_OVER_MARKER;
        return {
            steps:
                sign *
                (over ? KALSHI_OVER_STEPS : Math.round(bp / BP_PER_STEP)),
            over,
        };
    }
    const label = outcome.label?.trim() ?? '';
    if (/^no change$/i.test(label)) return { steps: 0, over: false };
    const poly = POLYMARKET_LABEL.exec(label);
    if (poly === null) return null;
    const sign = /increase|hike/i.test(poly[3] ?? '') ? 1 : -1;
    return {
        steps: sign * Math.max(1, Math.round(Number(poly[1]) / BP_PER_STEP)),
        over: poly[2] === '+',
    };
}

/** 인하부터 인상 순으로 늘어놓는 정렬 키. 같은 칸이면 "초과"가 더 먼 쪽이다. */
export function fedOutcomeOrder(step: FedOutcomeStep): number {
    const overBias = step.over ? Math.sign(step.steps) * 0.5 : 0;
    return step.steps + overBias;
}
