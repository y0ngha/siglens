import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import {
    ChartSignupCtaProvider,
    useChartSignupCtaShown,
} from '../ui/chart/chartSignupCtaContext';

describe('chartSignupCtaContext', () => {
    it('Provider가 없으면(카드가 없는 화면) false다', () => {
        const { result } = renderHook(() => useChartSignupCtaShown());
        expect(result.current).toBe(false);
    });

    it.each([true, false])('Provider 값 %s를 그대로 돌려준다', value => {
        const wrapper = ({ children }: { children: ReactNode }) => (
            <ChartSignupCtaProvider value={value}>
                {children}
            </ChartSignupCtaProvider>
        );
        const { result } = renderHook(() => useChartSignupCtaShown(), {
            wrapper,
        });
        expect(result.current).toBe(value);
    });
});
