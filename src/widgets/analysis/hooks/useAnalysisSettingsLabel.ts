'use client';

import type { ModelId } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { DEFAULT_ANALYSIS_MODEL } from '@/shared/config/analysisDefaultModel';
import { getModelDisplay } from '@/shared/lib/modelDisplay';

/** "분석 설정" 진입점이 보여 줄 상태. */
export interface AnalysisSettingsLabel {
    /** 기본값이 아닌 선택이 걸려 있다(상세 분석 켜짐, 또는 기본 무료 모델이 아닌 모델). */
    isActive: boolean;
    /** "분석 설정, 현재 모델: DeepSeek Flash"(바뀌었으면 끝에 "(변경됨)"). 진입점의 접근 가능한 이름이다. */
    accessibleLabel: string;
}

/**
 * 데스크톱 톱니바퀴(`AnalysisSettingsMenu`)와 모바일 "더보기" 메뉴의 "분석 설정" 항목이 같은 상태를 말하도록 한 곳에서
 * 만든다. 기본값은 서버 폴백과 같은 `DEFAULT_ANALYSIS_MODEL`에서 읽는다 — 모델 id를 여기 적지 않는다.
 */
export function useAnalysisSettingsLabel(
    modelId: ModelId,
    reasoning: boolean
): AnalysisSettingsLabel {
    const t = useTranslations('widgets.analysis.settingsMenu');
    const isActive = reasoning || modelId !== DEFAULT_ANALYSIS_MODEL;
    const model = getModelDisplay(modelId).label;
    return {
        isActive,
        accessibleLabel: isActive
            ? t('ariaChanged', { v0: model })
            : t('aria', { v0: model }),
    };
}
