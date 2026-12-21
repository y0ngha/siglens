'use client';

import { useTranslations } from 'next-intl';
import { AiAnalysisAwaitingSection } from '@/shared/ui/AiAnalysisAwaitingSection';

interface OverallTriggerCtaProps {
    onTrigger: () => void;
    /**
     * `true`면 버튼 비활성. 보통 개별 뉴스 카드 분석이 진행 중이라 종합 분석이
     * 새 뉴스 누락 부분 결과로 진행되는 걸 막을 때 사용한다(/news와 동일 게이트).
     */
    disabled?: boolean;
}

/**
 * 종합 분석 시작 CTA. 저장된 분석이 없을 때만 나온다(캐시 확인이 미스로 끝난 뒤). 화면의 유일한
 * 채움 버튼이다.
 *
 * 다른 탭의 AI 분석 카드와 같은 모양·같은 버튼 이름("AI 분석 시작")인 `AiAnalysisAwaitingSection`을 쓴다 — 탭마다
 * 시작 카드가 달라 보이면 같은 일을 하는 버튼인지 다시 읽어야 한다. 개별 뉴스 카드 분석이 끝날 때까지 버튼을 끄고,
 * 설명 줄 자리에 그 이유 한 줄을 둔다(같은 줄을 바꿔 써서 버튼이 켜져도 높이가 같다).
 */
export function OverallTriggerCta({
    onTrigger,
    disabled = false,
}: OverallTriggerCtaProps) {
    const t = useTranslations('widgets.overall');
    return (
        <AiAnalysisAwaitingSection
            heading={t('OverallTriggerCta.8b7ae7')}
            idPrefix="overall"
            onStart={onTrigger}
            disabledReason={disabled ? t('OverallTriggerCta.5f4a34') : null}
        />
    );
}
