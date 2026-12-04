import {
    BUTTON_CHIP_GHOST,
    BUTTON_CHIP_GHOST_SELECTED,
    BUTTON_DANGER,
    BUTTON_GHOST,
    BUTTON_ICON_GHOST,
    BUTTON_ICON_GHOST_ON,
    BUTTON_OUTLINE,
    BUTTON_OUTLINE_DANGER,
    BUTTON_PRIMARY,
    TOUCH_TARGET_44,
} from '@/shared/lib/buttonStyles';

const GHOST_CONTROLS = {
    BUTTON_ICON_GHOST,
    BUTTON_ICON_GHOST_ON,
    BUTTON_CHIP_GHOST,
    BUTTON_CHIP_GHOST_SELECTED,
};

const ALL = {
    BUTTON_PRIMARY,
    BUTTON_DANGER,
    BUTTON_OUTLINE,
    BUTTON_OUTLINE_DANGER,
    BUTTON_GHOST,
    ...GHOST_CONTROLS,
};

const tokens = (classes: string): string[] => classes.split(' ');

describe('buttonStyles', () => {
    it.each(Object.entries(ALL))(
        '%s carries a 2px focus ring, reduced-motion and a non-opacity disabled state',
        (_, classes) => {
            expect(classes).toContain('focus-visible:ring-2');
            expect(classes).toContain('motion-reduce:transition-none');
            expect(classes).toContain('disabled:cursor-not-allowed');
            expect(classes).not.toMatch(/disabled:opacity-/);
        }
    );

    it('darkens the primary fill on hover (hover:bg-primary-500 drops white-text contrast)', () => {
        expect(BUTTON_PRIMARY).toContain('hover:bg-primary-700');
        expect(BUTTON_PRIMARY).not.toContain('hover:bg-primary-500');
    });

    it('draws outline borders with opaque control-contrast tokens', () => {
        expect(BUTTON_OUTLINE).toContain('border-border-control');
        expect(BUTTON_OUTLINE_DANGER).toMatch(/(^| )border-ui-danger( |$)/);
    });

    // 고스트 단계(DESIGN.md#DS-20): 경계 없이 호버 면으로 누를 수 있음을 알리고, 44px 누를 높이는 그대로다.
    it.each(Object.entries(GHOST_CONTROLS))(
        '%s has no border, a hover surface and the 44px touch target',
        (_, classes) => {
            expect(tokens(classes)).not.toContain('border');
            expect(classes).not.toMatch(/(^| )border-(?!transparent)/);
            expect(classes).toContain('hover:bg-');
            TOUCH_TARGET_44.split(' ').forEach(token =>
                expect(tokens(classes)).toContain(token)
            );
        }
    );

    it('marks the selected ghost chip with a tinted fill and weight, not colour alone (DS-22)', () => {
        expect(tokens(BUTTON_CHIP_GHOST_SELECTED)).toEqual(
            expect.arrayContaining(['bg-primary-500/15', 'font-semibold'])
        );
        expect(tokens(BUTTON_CHIP_GHOST)).toContain('font-medium');
        expect(tokens(BUTTON_CHIP_GHOST)).not.toContain('bg-primary-500/15');
        expect(tokens(BUTTON_ICON_GHOST_ON)).toContain('bg-primary-500/15');
    });

    it('gives the tertiary text button a hover surface but no border', () => {
        expect(tokens(BUTTON_GHOST)).toContain('hover:bg-secondary-700/50');
        expect(tokens(BUTTON_GHOST)).not.toContain('border');
    });
});
