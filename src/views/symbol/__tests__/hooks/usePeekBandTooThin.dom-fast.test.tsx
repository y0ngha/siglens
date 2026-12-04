import { render, screen } from '@testing-library/react';
import {
    PEEK_BAND_MIN_PX,
    usePeekBandTooThin,
} from '@/views/symbol/hooks/usePeekBandTooThin';

function Probe({ height }: { height: number }) {
    const { isThin, probeRef } = usePeekBandTooThin();
    return (
        <>
            <span
                ref={el => {
                    if (el !== null)
                        el.getBoundingClientRect = () =>
                            ({ height }) as DOMRect;
                    return probeRef(el);
                }}
            />
            <output>{isThin ? 'thin' : 'ok'}</output>
        </>
    );
}

describe('usePeekBandTooThin', () => {
    it('띠가 44px보다 얇으면 thin이다', () => {
        render(<Probe height={PEEK_BAND_MIN_PX - 1} />);
        expect(screen.getByRole('status')).toHaveTextContent('thin');
    });

    it('띠가 44px 이상이면 thin이 아니다', () => {
        render(<Probe height={PEEK_BAND_MIN_PX} />);
        expect(screen.getByRole('status')).toHaveTextContent('ok');
    });
});
