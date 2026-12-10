import { render, screen } from '@testing-library/react';
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import FearGreedError from '../error';

describe('FearGreedError (/fear-greed route error boundary)', () => {
    const error = Object.assign(new Error('boom'), { digest: 'deadbeef' });

    it('renders exactly one h1 (single-h1 contract is preserved even on error)', () => {
        const { container } = render(
            <FearGreedError error={error} reset={vi.fn()} />
        );
        expect(container.querySelectorAll('h1')).toHaveLength(1);
    });

    it('wires the retry button to reset()', () => {
        const reset = vi.fn();
        render(<FearGreedError error={error} reset={reset} />);

        screen
            .getByRole('button', {
                name: koMessage('app.fear-greed.error.0c767c'),
            })
            .click();

        expect(reset).toHaveBeenCalledTimes(1);
    });

    it('offers a working home link', () => {
        render(<FearGreedError error={error} reset={vi.fn()} />);

        expect(screen.getByRole('link', { name: /홈으로/ })).toHaveAttribute(
            'href',
            '/'
        );
    });

    it('logs the error (with its digest) for server-side correlation', () => {
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);

        render(<FearGreedError error={error} reset={vi.fn()} />);

        expect(errorSpy).toHaveBeenCalledWith(
            '[FearGreedRoute] render error:',
            error
        );
        errorSpy.mockRestore();
    });
});
