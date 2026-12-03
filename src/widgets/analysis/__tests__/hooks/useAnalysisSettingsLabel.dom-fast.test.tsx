import { renderHook } from '@testing-library/react';
import type { ModelId } from '@y0ngha/siglens-core';
import { DEFAULT_ANALYSIS_MODEL } from '@/shared/config/analysisDefaultModel';
import { getModelDisplay } from '@/shared/lib/modelDisplay';
import { IntlTestProvider } from '@/shared/test-utils/intlRenderWrapper';
import { useAnalysisSettingsLabel } from '@/widgets/analysis/hooks/useAnalysisSettingsLabel';

function render(modelId: ModelId, reasoning: boolean) {
    return renderHook(() => useAnalysisSettingsLabel(modelId, reasoning), {
        wrapper: IntlTestProvider,
    }).result.current;
}

/** 기본 모델이 아닌 아무 모델. 기본값이 바뀌어도 테스트가 "다른 모델"을 고르게 한다. */
const OTHER_MODEL = (['gpt-6-luna', 'deepseek-v4.1-flash'] as ModelId[]).find(
    id => id !== DEFAULT_ANALYSIS_MODEL
) as ModelId;

describe('useAnalysisSettingsLabel', () => {
    it('기본 모델에 상세 분석이 꺼져 있으면 변경 표시가 없다', () => {
        const label = render(DEFAULT_ANALYSIS_MODEL, false);
        expect(label.isActive).toBe(false);
        expect(label.accessibleLabel).toBe(
            `분석 설정, 현재 모델: ${getModelDisplay(DEFAULT_ANALYSIS_MODEL).label}`
        );
    });

    it('기본이 아닌 모델이면 변경으로 표시한다', () => {
        const label = render(OTHER_MODEL, false);
        expect(label.isActive).toBe(true);
        expect(label.accessibleLabel).toBe(
            `분석 설정, 현재 모델: ${getModelDisplay(OTHER_MODEL).label} (변경됨)`
        );
    });

    it('기본 모델이어도 상세 분석이 켜져 있으면 변경으로 표시한다', () => {
        const label = render(DEFAULT_ANALYSIS_MODEL, true);
        expect(label.isActive).toBe(true);
        expect(label.accessibleLabel).toMatch(/\(변경됨\)$/);
    });
});
