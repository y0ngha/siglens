import { render, screen } from '@testing-library/react';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { LocaleProvider } from '@/shared/i18n/LocaleContext';
import { localePath } from '@/shared/i18n/locales';
import { AiNavLink } from '../AiNavLink';

describe('AiNavLink', () => {
    it('ko href는 AI_SITE_URL + localePath(ko, "/")', () => {
        render(<AiNavLink />);

        const link = screen.getByRole('link', { name: '시그렌즈 AI Beta' });
        expect(link).toHaveAttribute(
            'href',
            `${AI_SITE_URL}${localePath('ko', '/')}`
        );
    });

    it('pill 라벨은 로케일 브랜드다 — ko 시그렌즈 AI, en SIGLENS AI', () => {
        const { unmount } = render(<AiNavLink />);
        expect(
            screen.getByRole('link', { name: '시그렌즈 AI Beta' })
        ).toHaveTextContent(/^시그렌즈 AI Beta$/);
        unmount();

        render(
            <LocaleProvider locale="en">
                <AiNavLink />
            </LocaleProvider>
        );
        expect(
            screen.getByRole('link', { name: 'SIGLENS AI Beta' })
        ).toHaveTextContent(/^SIGLENS AI Beta$/);
    });

    it('en href는 AI_SITE_URL + localePath(en, "/")', () => {
        render(
            <LocaleProvider locale="en">
                <AiNavLink />
            </LocaleProvider>
        );

        const link = screen.getByRole('link', { name: 'SIGLENS AI Beta' });
        expect(link).toHaveAttribute(
            'href',
            `${AI_SITE_URL}${localePath('en', '/')}`
        );
    });

    it('브랜드명은 번역기 대상에서 뺀다(translate="no")', () => {
        render(<AiNavLink />);

        expect(
            screen.getByRole('link', { name: '시그렌즈 AI Beta' })
        ).toHaveAttribute('translate', 'no');
    });

    it('기본은 aria-current를 달지 않는다(메인 호스트)', () => {
        render(<AiNavLink />);

        expect(
            screen.getByRole('link', { name: '시그렌즈 AI Beta' })
        ).not.toHaveAttribute('aria-current');
    });

    it('ai 호스트(hrefBase 설정)에서는 aria-current="page"', () => {
        render(
            <LocaleProvider locale="ko" hrefBase="https://siglens.io">
                <AiNavLink />
            </LocaleProvider>
        );

        expect(
            screen.getByRole('link', { name: '시그렌즈 AI Beta' })
        ).toHaveAttribute('aria-current', 'page');
    });

    describe('text variant (footer sitemap row)', () => {
        it('shows "시그렌즈 AI" in ko with no Beta badge and no aria-label override', () => {
            render(<AiNavLink variant="text" />);
            const link = screen.getByRole('link', { name: '시그렌즈 AI' });
            expect(link).toHaveTextContent('시그렌즈 AI');
            expect(link).not.toHaveAttribute('aria-label');
            expect(link).toHaveAttribute(
                'href',
                `${AI_SITE_URL}${localePath('ko', '/')}`
            );
        });

        it('applies the given className', () => {
            render(<AiNavLink variant="text" className="my-class" />);
            expect(
                screen.getByRole('link', { name: '시그렌즈 AI' })
            ).toHaveClass('my-class');
        });

        it('shows "SIGLENS AI" outside ko', () => {
            render(
                <LocaleProvider locale="en">
                    <AiNavLink variant="text" />
                </LocaleProvider>
            );
            expect(
                screen.getByRole('link', { name: 'SIGLENS AI' })
            ).toHaveTextContent('SIGLENS AI');
        });
    });

    describe('wordmark variant (logo lockup)', () => {
        it('shows "AI" + the Beta tag but keeps the full accessible name and the ai href', () => {
            render(<AiNavLink variant="wordmark" />);
            const link = screen.getByRole('link', { name: '시그렌즈 AI Beta' });
            expect(link).toHaveTextContent(/^AI Beta$/);
            expect(link).toHaveAttribute('translate', 'no');
            expect(link).toHaveAttribute(
                'href',
                `${AI_SITE_URL}${localePath('ko', '/')}`
            );
            expect(link).not.toHaveAttribute('aria-current');
            expect(link.className).toMatch(/font-mono/);
        });

        it('is the current page on the ai host', () => {
            render(
                <LocaleProvider locale="ko" hrefBase="https://siglens.io">
                    <AiNavLink variant="wordmark" />
                </LocaleProvider>
            );
            expect(
                screen.getByRole('link', { name: '시그렌즈 AI Beta' })
            ).toHaveAttribute('aria-current', 'page');
        });

        it('names the product in the locale: SIGLENS AI Beta outside ko', () => {
            render(
                <LocaleProvider locale="en">
                    <AiNavLink variant="wordmark" />
                </LocaleProvider>
            );
            expect(
                screen.getByRole('link', { name: 'SIGLENS AI Beta' })
            ).toHaveTextContent(/^AI Beta$/);
        });
    });
});
