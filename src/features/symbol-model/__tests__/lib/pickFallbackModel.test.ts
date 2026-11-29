import type { ModelId } from '@y0ngha/siglens-core';
import { pickFallbackModel } from '@/features/symbol-model/lib/pickFallbackModel';
import { DEFAULT_ANALYSIS_MODEL } from '@/shared/config/analysisDefaultModel';

vi.mock('@y0ngha/siglens-core', () => ({
    getModelAccess: (m: string) =>
        m === 'claude-opus-5-5' || m === 'gpt-6.2-astra' ? 'byok' : 'free',
}));

const PREMIUM_MODEL = 'gemini-4-hydrogen' as ModelId;

describe('pickFallbackModel', () => {
    it('기본 모델이 목록에 있으면 기본 모델', () => {
        expect(pickFallbackModel([PREMIUM_MODEL, DEFAULT_ANALYSIS_MODEL])).toBe(
            DEFAULT_ANALYSIS_MODEL
        );
    });

    it('기본 모델이 빠졌으면(DeepSeek를 끈 경우) BYOK가 아닌 첫 free 모델', () => {
        expect(
            pickFallbackModel([
                'claude-opus-5-5',
                'gemini-3.5-flash-lite',
            ] as ModelId[])
        ).toBe('gemini-3.5-flash-lite');
    });

    it('free 모델이 없으면 첫 항목', () => {
        expect(pickFallbackModel(['claude-opus-5-5'] as ModelId[])).toBe(
            'claude-opus-5-5'
        );
    });

    it('목록이 비면 기본 모델', () => {
        expect(pickFallbackModel([])).toBe(DEFAULT_ANALYSIS_MODEL);
    });
});
