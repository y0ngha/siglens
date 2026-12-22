/**
 * "종합 분석 보기"를 누른 사람의 요청을 종합 탭까지 잇는 한 번짜리 표식(이 탭의 메모리).
 *
 * 차트 탭에서 그 버튼을 누른 사람은 이미 분석을 청했다. 종합 탭에 저장된 분석이 없을 때 "AI 분석 시작"을 한 번 더 누르게
 * 하지 않고 바로 시작한다. URL 쿼리로 넘기지 않는다 — 공유한 주소나 새로고침, 크롤러가 분석 생성(비용)을 시작하게 된다.
 * 새 탭으로 열면 표식이 없어 평소의 시작 카드가 나온다.
 */
import { MS_PER_MINUTE } from '@/shared/config/time';

/** 이 시간이 지난 표식은 버린다. 종합 탭에 닿지 못하고 다른 곳으로 간 요청이 나중에 되살아나지 않게 한다. */
export const OVERALL_REQUEST_VALID_MS = MS_PER_MINUTE;

interface OverallAnalysisRequest {
    readonly symbol: string;
    /** 누른 시각(epoch ms). */
    readonly at: number;
    /** 종합 탭이 이 요청으로 기다리는 중인가. 그동안은 시간이 지나도 버리지 않는다. */
    readonly isHeld: boolean;
}

let pending: OverallAnalysisRequest | null = null;
const listeners = new Set<() => void>();

function setPending(next: OverallAnalysisRequest | null): void {
    pending = next;
    listeners.forEach(listener => listener());
}

/** 종합 탭으로 가는 버튼을 눌렀을 때 부른다. 앞선 요청은 새 요청으로 바뀐다. */
export function requestOverallAnalysis(
    symbol: string,
    now: number = Date.now()
): void {
    setPending({ symbol: symbol.toUpperCase(), at: now, isHeld: false });
}

/** 이 종목의 아직 쓰지 않은 요청이 있는가. */
export function hasOverallAnalysisRequest(
    symbol: string,
    now: number = Date.now()
): boolean {
    return (
        pending !== null &&
        pending.symbol === symbol.toUpperCase() &&
        (pending.isHeld || now - pending.at < OVERALL_REQUEST_VALID_MS)
    );
}

/**
 * 종합 탭이 요청을 받아 뉴스 카드 준비를 기다리는 동안 붙잡아 둔다 — 기다림이 유효 시간을 넘어도 만드는 중 화면이 시작
 * 버튼으로 되돌아가지 않게 한다. 돌려준 함수를 부르면(탭을 떠남) 다시 누른 시각 기준으로 만료된다.
 */
export function holdOverallAnalysisRequest(): () => void {
    if (pending === null) return () => {};
    const held = { ...pending, isHeld: true };
    pending = held;
    return () => {
        if (pending === held) pending = { ...held, isHeld: false };
    };
}

/** 요청을 지운다. 분석을 시작했거나 이미 결과가 있어 더 쓸 일이 없을 때 부른다. */
export function clearOverallAnalysisRequest(): void {
    if (pending !== null) setPending(null);
}

/** `useSyncExternalStore`용 구독. */
export function subscribeOverallAnalysisRequest(
    listener: () => void
): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
