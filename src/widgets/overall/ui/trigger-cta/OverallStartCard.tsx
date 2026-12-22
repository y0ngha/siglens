'use client';

import { OverallLoadingCard } from '../state-cards/OverallLoadingCard';
import { OverallPollErrorCard } from '../state-cards/OverallPollErrorCard';
import { OverallTriggerCta } from './OverallTriggerCta';

interface OverallStartCardProps {
    /** 뉴스 카드 준비가 실패했는가. */
    hasPollError: boolean;
    /** 앞 화면에서 이미 분석을 청하고 왔는가(`useRequestedOverallStart`). */
    isStartRequested: boolean;
    /** 뉴스 카드 기다리기가 끝났는가 — 준비됐거나, 더 기다려도 준비되지 않는다. */
    isCardWaitOver: boolean;
    onTrigger: () => void;
}

/** 저장된 분석이 없을 때의 카드. 보통은 시작 버튼이고, 이미 청하고 왔으면 만드는 중으로 보여 준다. */
export function OverallStartCard({
    hasPollError,
    isStartRequested,
    isCardWaitOver,
    onTrigger,
}: OverallStartCardProps) {
    if (hasPollError) return <OverallPollErrorCard />;
    // 뉴스 카드 준비를 기다리는 동안에도 만드는 중이다.
    if (isStartRequested) return <OverallLoadingCard variant="generating" />;
    // /news와 동일 게이트 — 새 뉴스 fetch+분석을 백그라운드에서 끝낸 뒤 submit이 일어나야
    // submitNewsAnalysis cache key가 /news와 일치(axis hit)한다.
    return (
        <OverallTriggerCta onTrigger={onTrigger} disabled={!isCardWaitOver} />
    );
}
