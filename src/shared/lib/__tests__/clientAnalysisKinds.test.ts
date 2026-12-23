import {
    CLIENT_ANALYSIS_KINDS,
    isClientAnalysisKind,
    usesTimeframe,
} from '@/shared/lib/clientAnalysisKinds';

describe('clientAnalysisKinds', () => {
    it('종류 여덟 가지만 받고, 시간대는 기술적·종합 분석만 쓴다', () => {
        expect(CLIENT_ANALYSIS_KINDS).toHaveLength(8);
        expect(
            CLIENT_ANALYSIS_KINDS.filter(isClientAnalysisKind).filter(
                usesTimeframe
            )
        ).toEqual(['technical', 'overall']);
    });

    it.each(['', 'toString', 'chat', undefined, 3])(
        '%s은 종류가 아니다',
        value => {
            expect(isClientAnalysisKind(value)).toBe(false);
        }
    );
});
