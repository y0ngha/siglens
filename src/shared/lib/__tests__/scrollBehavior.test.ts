// @vitest-environment jsdom
import { preferredScrollBehavior } from '@/shared/lib/scrollBehavior';

function stubReducedMotion(matches: boolean | null): void {
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value:
            matches === null
                ? undefined
                : vi.fn((query: string) => ({
                      matches:
                          matches &&
                          query === '(prefers-reduced-motion: reduce)',
                  })),
    });
}

describe('preferredScrollBehavior', () => {
    const original = window.matchMedia;
    afterEach(() => {
        Object.defineProperty(window, 'matchMedia', {
            configurable: true,
            writable: true,
            value: original,
        });
    });

    it('jumps (auto) when the user asked for reduced motion', () => {
        stubReducedMotion(true);
        expect(preferredScrollBehavior()).toBe('auto');
    });

    it('scrolls smoothly otherwise', () => {
        stubReducedMotion(false);
        expect(preferredScrollBehavior()).toBe('smooth');
    });

    it('scrolls smoothly where matchMedia is missing', () => {
        stubReducedMotion(null);
        expect(preferredScrollBehavior()).toBe('smooth');
    });
});
