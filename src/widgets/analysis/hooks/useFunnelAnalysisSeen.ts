'use client';

import { useEffect, useState } from 'react';
import { sendOnHumanInteraction } from '@/shared/lib/beacon';
import { claimShownToday } from '@/shared/lib/funnel/meterShownDedupe';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { isUsageEventsEffective } from '@/shared/lib/funnel/usageEvents';

/**
 * 가격 줄 묶음이 이만큼 보여야 "보였다"로 친다. 모바일 시트의 PEEK 띠에 카드 머리만 걸친 상태는 세지 않는다.
 */
const SEEN_THRESHOLD = 0.5;

/**
 * 결론 카드의 가격 줄 묶음(`<dl>`)이 실제 값으로 **사람에게** 보였을 때 `analysis_seen`을 보낸다. 돌려받는 ref
 * 콜백을 그 요소에 붙인다.
 *
 * - `eligible`은 카드가 판정한다: 결과가 있고(`ready`), 잠금 안내가 없고, 가격 값인 행이 하나 이상이다.
 * - 보내는 순간에 두 조건이 함께 참이어야 한다: 묶음이 절반 이상 화면 안에 있고, 첫 신뢰 입력이 있었다
 *   (`sendOnHumanInteraction`, 종목 조회수와 같은 봇 필터). 순서는 상관없다 — 이미 입력이 있었으면 보이는 순간,
 *   먼저 보이고 있었으면 첫 입력 순간에 보낸다. 보였다가 화면 밖으로 나간 뒤의 첫 입력은 세지 않는다.
 * - (종목, KST 날짜)당 한 번이다(`claimShownToday`의 `seen`). 데스크톱 패널과 모바일 시트가 카드를 한 벌씩
 *   마운트해도 숨은 쪽은 교차하지 않고, 둘 다 보여도 한 번만 나간다.
 * - 방침 v19 시행 전에는 관찰조차 시작하지 않는다.
 * - `IntersectionObserver`가 없는 환경은 보인 것으로 친다(`useFunnelMeterShown`과 같다).
 */
export function useFunnelAnalysisSeen(
    eligible: boolean,
    symbol: string
): (node: Element | null) => void {
    const [node, setNode] = useState<Element | null>(null);

    useEffect(() => {
        if (!eligible || node === null || !isUsageEventsEffective(Date.now()))
            return;
        let visible = false;
        let human = false;
        let done = false;
        let observer: IntersectionObserver | undefined;
        const report = (): void => {
            if (done || !visible || !human) return;
            done = true;
            observer?.disconnect();
            if (claimShownToday(symbol, 'seen')) {
                trackFunnelEvent('analysis_seen', {});
            }
        };
        // 이미 입력이 있었으면 콜백이 여기서 바로 불린다. 그때는 아직 보이는지 모르므로 아래 관찰이 마저 판정한다.
        const stopWaiting = sendOnHumanInteraction(() => {
            human = true;
            report();
        });
        if (typeof IntersectionObserver === 'undefined') {
            visible = true;
            report();
        } else {
            observer = new IntersectionObserver(
                entries => {
                    const entry = entries.at(-1);
                    if (entry === undefined) return;
                    // `isIntersecting`은 조금만 걸쳐도 참이라 비율로 다시 본다(문턱 아래로 내려갈 때도 콜백이 온다).
                    visible =
                        entry.isIntersecting &&
                        entry.intersectionRatio >= SEEN_THRESHOLD;
                    report();
                },
                { threshold: SEEN_THRESHOLD }
            );
            observer.observe(node);
        }
        return () => {
            stopWaiting?.();
            observer?.disconnect();
        };
    }, [eligible, node, symbol]);

    return setNode;
}
