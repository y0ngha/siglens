import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ShareUnavailableNotice } from '../../ui/button/ShareUnavailableNotice';

describe('ShareUnavailableNotice', () => {
    it('keeps an empty status region mounted while hidden', () => {
        render(<ShareUnavailableNotice id="notice" visible={false} />);
        expect(screen.getByRole('status')).toBeEmptyDOMElement();
    });

    it('renders the notice text inside the status region when visible', () => {
        render(<ShareUnavailableNotice id="notice" visible />);
        expect(screen.getByRole('status')).toHaveTextContent(
            koMessage('widgets.share.ShareButton.30b27f')
        );
    });

    it('puts the id on the status region for aria-describedby', () => {
        render(<ShareUnavailableNotice id="notice" visible />);
        expect(screen.getByRole('status')).toHaveAttribute('id', 'notice');
    });
});
