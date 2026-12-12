import { isBackdropDismissClick } from '../backdropDismiss';

describe('isBackdropDismissClick', () => {
    describe('when the click lands on the backdrop', () => {
        it('dismisses when the press also started on the backdrop', () => {
            expect(
                isBackdropDismissClick({
                    pressedBackdrop: true,
                    clickedBackdrop: true,
                    detail: 1,
                })
            ).toBe(true);
        });

        it('stays open when the press started inside (drag out of a field)', () => {
            expect(
                isBackdropDismissClick({
                    pressedBackdrop: false,
                    clickedBackdrop: true,
                    detail: 1,
                })
            ).toBe(false);
        });

        it('dismisses a pointerless click (detail 0) without a press record', () => {
            expect(
                isBackdropDismissClick({
                    pressedBackdrop: false,
                    clickedBackdrop: true,
                    detail: 0,
                })
            ).toBe(true);
        });
    });

    describe('when the click lands inside the panel', () => {
        it('never dismisses', () => {
            expect(
                isBackdropDismissClick({
                    pressedBackdrop: true,
                    clickedBackdrop: false,
                    detail: 0,
                })
            ).toBe(false);
        });
    });
});
