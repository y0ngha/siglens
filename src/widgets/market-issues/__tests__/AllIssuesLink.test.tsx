import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import ko from '../../../../messages/ko.json';
import { AllIssuesLink } from '../AllIssuesLink';

describe('AllIssuesLink', () => {
    it('주요 이슈 인덱스로 가는 링크 하나를 그린다', () => {
        renderWithIntl(<AllIssuesLink />);

        const link = screen.getByRole('link', {
            name: new RegExp(ko.widgets['market-issues'].strip.viewAll),
        });
        expect(link).toHaveAttribute('href', '/market/issues');
    });

    it('화살표는 읽는 이름에 들어가지 않는다(aria-hidden)', () => {
        renderWithIntl(<AllIssuesLink />);

        expect(
            screen.getByRole('link').querySelector('[aria-hidden="true"]')
        ).toHaveTextContent('→');
    });

    it('로케일 접두사가 붙은 화면에서는 접두사를 지킨다', () => {
        renderWithIntl(<AllIssuesLink />, { locale: 'en' });

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            '/en/market/issues'
        );
    });

    it('className을 더한다', () => {
        renderWithIntl(<AllIssuesLink className="mt-4" />);

        expect(screen.getByRole('link')).toHaveClass('mt-4');
    });
});
