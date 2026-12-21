import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

    describe('시장', () => {
        afterEach(() => {
            vi.unstubAllEnvs();
        });

        it('한국 화면은 한국 이슈 목록으로 간다', () => {
            vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
            vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');
            renderWithIntl(<AllIssuesLink market="kr" />);

            expect(screen.getByRole('link')).toHaveAttribute(
                'href',
                '/market/issues/kr'
            );
        });

        it('한국 이슈 목록이 꺼져 있으면(없는 주소) 한국 화면도 미국 목록으로 간다', () => {
            renderWithIntl(<AllIssuesLink market="kr" />);

            expect(screen.getByRole('link')).toHaveAttribute(
                'href',
                '/market/issues'
            );
        });
    });

    it('className을 더한다', () => {
        renderWithIntl(<AllIssuesLink className="mt-4" />);

        expect(screen.getByRole('link')).toHaveClass('mt-4');
    });
});
