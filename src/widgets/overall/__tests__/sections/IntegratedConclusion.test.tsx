vi.mock('@/shared/ui/MarkdownText', () => ({
    MarkdownText: ({ children }: { children: React.ReactNode }) => (
        <span>{children}</span>
    ),
}));

import { render, screen } from '@testing-library/react';
import React from 'react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { IntegratedConclusion } from '../../sections/IntegratedConclusion';

describe('IntegratedConclusion', () => {
    it('renders nothing when text is empty', () => {
        const { container } = render(<IntegratedConclusion text="" />);
        expect(container.innerHTML).toBe('');
    });

    it('renders the heading and markdown text', () => {
        render(<IntegratedConclusion text="전반적으로 강세 전망" />);

        expect(
            screen.getByRole('heading', { name: /통합 결론/ })
        ).toBeInTheDocument();
        expect(screen.getByText('전반적으로 강세 전망')).toBeInTheDocument();
    });

    it('titles each of the three paragraphs', () => {
        render(<IntegratedConclusion text={'중립\n\n엇갈림\n\n200 돌파'} />);

        expect(
            screen
                .getAllByRole('heading', { level: 3 })
                .map(heading => [
                    heading.textContent,
                    heading.nextElementSibling?.textContent,
                ])
        ).toEqual([
            [koMessage('widgets.overall.IntegratedConclusion.verdict'), '중립'],
            [
                koMessage('widgets.overall.IntegratedConclusion.evidence'),
                '엇갈림',
            ],
            [
                koMessage('widgets.overall.IntegratedConclusion.change'),
                '200 돌파',
            ],
        ]);
    });

    it('adds no title when the conclusion is not three paragraphs', () => {
        render(<IntegratedConclusion text={'중립\n\n엇갈림'} />);

        expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    });

    it('has a primary-tone border section', () => {
        render(<IntegratedConclusion text="결론 내용" />);

        const section = screen.getByRole('region', { name: /통합 결론/ });
        expect(section).toHaveClass('border-primary-500/30');
    });
});
