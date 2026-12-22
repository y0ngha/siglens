import { renderHook } from '@testing-library/react';
import { useTierLabel } from '@/widgets/layout/hooks/useTierLabel';

describe('useTierLabel', () => {
    it.each([
        ['free', '일반'],
        ['member', '회원'],
        ['pro', '프로'],
    ] as const)('%s 등급은 "%s"이다', (tier, label) => {
        const { result } = renderHook(() => useTierLabel(tier));
        expect(result.current).toBe(label);
    });
});
