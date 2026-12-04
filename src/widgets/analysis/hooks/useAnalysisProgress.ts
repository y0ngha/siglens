'use client';

import { useEffect, useRef, useState } from 'react';
import { MS_PER_SECOND } from '@/shared/config/time';

/**
 * 단계·팁 **개수**만 코드가 안다. 문구는 `widgets.analysis.progress`에 있다.
 *
 * 예전에는 한국어 문자열 배열이라 분석 진행 화면이 네 로케일 전부 한국어였다.
 * 개수는 타이머 간격과 진행 점 개수를 정하므로 코드에 남는다.
 */
export const ANALYSIS_PHASE_COUNT = 6;

/**
 * 단계 하나를 보여 주는 시간. 기본 모델(flash) 차트 분석은 LLM 응답이 약 20초, 쉽게보기 재작성이 약 5초라
 * (로컬 dev `[Usage]` 로그 `latencyMs` 20,328·19,972·21,086 / 5,022·5,341) 화면에서는 약 40초 만에 끝난다
 * (2026-12-04 로컬 실측, AAPL 1시간 봉). 예전 1분 간격은 그 40초 내내 첫 단계에 머물러 멈춘 것처럼 보였다.
 * 8초면 여섯 단계가 약 40초에 마지막 단계에 닿는다. 더 느린 모델(프리미엄 248.5초 사례, `withDeadline.ts`)은
 * 마지막 단계에 머문다. 진행 문구의 "보통 1분 안에 끝나요"(`progress.tip.t1`)와 같은 근거다.
 */
export const ANALYSIS_PHASE_INTERVAL_MS = 8 * MS_PER_SECOND;

export const ANALYSIS_TIP_COUNT = 8;

const TIP_INTERVAL_MS = 8000;
/** 조기 완료 시 마지막 단계로 이동하기 전 잠시 멈추는 시간(ms). */
const FINISHING_HOLD_MS = 3500;
/** 마무리 모드에서 단계를 한 칸씩 진행시키는 간격(ms). */
const FINISHING_STEP_MS = 1000;
/** 마지막 단계에 도달한 뒤 onFinished를 호출하기까지의 여유(ms). */
const FINISHING_TAIL_MS = 600;

interface UseAnalysisProgressOptions {
    /** 부모의 실제 분석 진행 상태. true → 진행 중, false → 응답 도착. */
    isAnalyzing: boolean;
    /**
     * 참이면 응답이 와도 마무리 시퀀스를 돌리지 않는다(그 경우 `onFinished`도 부르지 않는다).
     * 서버가 생성 없이 즉시 돌려준 캐시 응답에 가짜 진행(첫 단계에서 끝나면
     * `FINISHING_HOLD_MS + (ANALYSIS_PHASE_COUNT - 1) × FINISHING_STEP_MS + FINISHING_TAIL_MS`
     * = 약 9초)을 덧붙이지 않기 위해서다 — 호출부가 표시 상태를 직접 내린다(`useAnalysisDisplay`).
     */
    skipFinishing?: boolean;
    /** 마무리 애니메이션까지 모두 끝난 시점에 호출된다. */
    onFinished?: () => void;
}

interface UseAnalysisProgressResult {
    phaseIndex: number;
    tipIndex: number;
}

/**
 * AI 분석 진행 상태(단계 인덱스, 팁 인덱스)를 관리한다.
 *
 * 이 훅을 ChartContent에서 한 번만 호출하고, 반환값을 AnalysisProgress 컴포넌트에
 * props로 전달한다. 그래야 데스크톱·모바일 두 인스턴스가 동일한 상태를 공유하고,
 * 모바일 시트의 unmount/remount 사이클에서도 상태가 초기화되지 않는다.
 */
export function useAnalysisProgress({
    isAnalyzing,
    skipFinishing = false,
    onFinished,
}: UseAnalysisProgressOptions): UseAnalysisProgressResult {
    const [phaseIndex, setPhaseIndex] = useState(0);
    const [tipIndex, setTipIndex] = useState(0);
    const [finishing, setFinishing] = useState(false);
    const [prevIsAnalyzing, setPrevIsAnalyzing] = useState(isAnalyzing);

    // 마무리 effect가 "현재 단계"를 읽기 위한 ref. 예전에는 setPhaseIndex(current => …)
    // 안에서 타이머를 걸어 current를 훔쳐봤는데, React는 updater를 두 번 호출할 수 있어
    // (StrictMode·렌더 재시도) 타이머 체인이 중복 생성되고 onFinished가 두 번 불릴 수 있었다.
    // updater는 순수하게 유지하고 최신 값은 ref로 읽는다.
    const phaseIndexRef = useRef(phaseIndex);
    useEffect(() => {
        phaseIndexRef.current = phaseIndex;
    }, [phaseIndex]);

    // 항상 최신 onFinished를 호출하기 위한 ref. 마무리 effect 자체는 한 번만 돌아야 하므로
    // onFinished를 deps에 넣지 않고 ref로 우회한다.
    const onFinishedRef = useRef(onFinished);

    // isAnalyzing 전환을 감지하여 상태를 관리한다.
    // 렌더 중 setState: effect 없이 prop 변화를 즉시 반영하는 React 공식 파생 상태 패턴.
    if (prevIsAnalyzing !== isAnalyzing) {
        setPrevIsAnalyzing(isAnalyzing);
        if (isAnalyzing) {
            // 새 분석 시작 — 이전 분석에서 남은 phaseIndex·tipIndex·finishing을 초기화한다.
            // 초기화하지 않으면 finishing=true가 유지된 채로 재분석이 완료될 때
            // setFinishing(true) 호출 조건(!finishing)이 충족되지 않아 finishing effect가
            // 재실행되지 않고, onFinished가 영원히 호출되지 않아 결과가 표시되지 않는다.
            setPhaseIndex(0);
            setTipIndex(0);
            setFinishing(false);
        } else if (!finishing && !skipFinishing) {
            // 분석 완료 — 마무리 애니메이션 시작.
            setFinishing(true);
        }
    }

    // 진행 중에는 평소처럼 일정 간격으로 단계 메시지를 순환시킨다.
    // 마무리 모드(finishing)로 들어가면 이 인터벌은 멈추고 별도 effect가 빠른 진행을 담당한다.
    useEffect(() => {
        if (!isAnalyzing || finishing) return;
        const intervalId = window.setInterval(() => {
            setPhaseIndex(prev =>
                prev < ANALYSIS_PHASE_COUNT - 1 ? prev + 1 : prev
            );
        }, ANALYSIS_PHASE_INTERVAL_MS);
        return () => {
            window.clearInterval(intervalId);
        };
    }, [isAnalyzing, finishing]);

    // 팁 메시지를 일정 간격으로 순환시킨다.
    useEffect(() => {
        if (!isAnalyzing || finishing) return;
        const intervalId = window.setInterval(() => {
            setTipIndex(prev => (prev + 1) % ANALYSIS_TIP_COUNT);
        }, TIP_INTERVAL_MS);
        return () => {
            window.clearInterval(intervalId);
        };
    }, [isAnalyzing, finishing]);

    useEffect(() => {
        onFinishedRef.current = onFinished;
    });

    // 마무리 시퀀스: FINISHING_HOLD_MS 만큼 멈췄다가 남은 단계를 1초 간격으로 채운 뒤 종료한다.
    // 이미 마지막 단계에 있었다면 짧은 여운만 두고 곧장 종료한다.
    useEffect(() => {
        if (!finishing) return;
        let cancelled = false;
        const timers: number[] = [];

        const callFinished = () => {
            if (cancelled) return;
            onFinishedRef.current?.();
        };

        const advanceFrom = (current: number) => {
            if (cancelled) return;
            if (current >= ANALYSIS_PHASE_COUNT - 1) {
                timers.push(window.setTimeout(callFinished, FINISHING_TAIL_MS));
                return;
            }
            const next = current + 1;
            setPhaseIndex(next);
            timers.push(
                window.setTimeout(() => advanceFrom(next), FINISHING_STEP_MS)
            );
        };

        // finishing 진입 시점의 phaseIndex를 ref에서 읽는다(커밋된 최신 값).
        const current = phaseIndexRef.current;
        if (current >= ANALYSIS_PHASE_COUNT - 1) {
            timers.push(window.setTimeout(callFinished, FINISHING_TAIL_MS));
        } else {
            timers.push(
                window.setTimeout(() => advanceFrom(current), FINISHING_HOLD_MS)
            );
        }

        return () => {
            cancelled = true;
            timers.forEach(id => window.clearTimeout(id));
        };
    }, [finishing]);

    return { phaseIndex, tipIndex };
}
