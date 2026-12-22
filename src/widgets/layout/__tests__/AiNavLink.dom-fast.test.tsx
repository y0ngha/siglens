const trackPathClick = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/funnel/usageEvents', () => ({ trackPathClick }));

import { act, fireEvent, render, screen } from '@testing-library/react';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { LocaleProvider } from '@/shared/i18n/LocaleContext';
import { localePath } from '@/shared/i18n/locales';
import { publishAskAiTarget } from '@/shared/lib/askAiTargetStore';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AiNavLink } from '../AiNavLink';

describe('AiNavLink', () => {
    /** 기본 모양은 헤더·드로어의 "AI에게 묻기"다. 로고 옆 "AI" 워드마크는 ai 호스트에서만 쓴다. */
    const ASK = koMessage('widgets.layout.HeaderNav.askAi');

    it('ko href는 AI_SITE_URL + localePath(ko, "/")', () => {
        render(<AiNavLink />);

        const link = screen.getByRole('link', { name: ASK });
        expect(link).toHaveAttribute(
            'href',
            `${AI_SITE_URL}${localePath('ko', '/')}`
        );
    });

    it('기본(ask) 라벨은 행동 문구이고 Beta 배지 없이 보이는 글자가 곧 이름이다', () => {
        render(<AiNavLink />);

        const link = screen.getByRole('link', { name: ASK });
        expect(link).toHaveTextContent(new RegExp(`^${ASK}$`));
        expect(link).not.toHaveAttribute('aria-label');
    });

    it('en href는 AI_SITE_URL + localePath(en, "/")', () => {
        render(
            <LocaleProvider locale="en">
                <AiNavLink />
            </LocaleProvider>
        );

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            `${AI_SITE_URL}${localePath('en', '/')}`
        );
    });

    it('행동 문구는 번역 대상이다(translate="no"를 달지 않는다)', () => {
        render(<AiNavLink />);

        expect(screen.getByRole('link', { name: ASK })).not.toHaveAttribute(
            'translate'
        );
    });

    it('기본은 aria-current를 달지 않는다(메인 호스트)', () => {
        render(<AiNavLink />);

        expect(screen.getByRole('link', { name: ASK })).not.toHaveAttribute(
            'aria-current'
        );
    });

    it('ai 호스트(hrefBase 설정)에서는 aria-current="page"', () => {
        render(
            <LocaleProvider locale="ko" hrefBase="https://siglens.io">
                <AiNavLink />
            </LocaleProvider>
        );

        expect(screen.getByRole('link', { name: ASK })).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    describe('보던 화면의 질문을 이어받기', () => {
        const NEWS = `${AI_SITE_URL}/?q=news&ask=1`;
        const ASK_IN_NEW_TAB = `${ASK} ${koMessage('widgets.layout.HeaderNav.newTab')}`;

        it('화면이 올린 대상이 있으면 새 탭에서 그 질문으로 가고, 내리면 AI 첫 화면으로 돌아간다', () => {
            render(<AiNavLink />);
            const link = screen.getByRole('link', { name: ASK });

            let withdraw = (): void => {};
            act(() => {
                withdraw = publishAskAiTarget({ href: NEWS });
            });
            expect(link).toHaveAttribute('href', NEWS);
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'nofollow noopener');
            expect(link).toHaveAccessibleName(ASK_IN_NEW_TAB);

            act(() => withdraw());
            expect(link).toHaveAttribute(
                'href',
                `${AI_SITE_URL}${localePath('ko', '/')}`
            );
            expect(link).not.toHaveAttribute('target');
        });

        // 데스크탑에서는 떠 있는 버튼이 숨으므로, 그 버튼이 세던 이동을 헤더 버튼이 이어서 센다.
        it.each([
            ['종목 화면이 올린 대상은 눌렀을 때 그 이름으로 센다', 'symbol_ai'],
            ['이름이 없는 대상(가이드)은 세지 않는다', undefined],
        ] as const)('%s', (_, path) => {
            trackPathClick.mockClear();
            const withdraw = publishAskAiTarget({ href: NEWS, path });
            render(<AiNavLink />);

            const link = screen.getByRole('link', { name: ASK_IN_NEW_TAB });
            // 새 탭 이동은 막고 클릭 처리만 본다.
            link.addEventListener('click', event => event.preventDefault());
            fireEvent.click(link);

            expect(trackPathClick.mock.calls.map(([name]) => name)).toEqual(
                path === undefined ? [] : [path]
            );
            act(() => withdraw());
        });

        // 모바일은 질문이 실린 버튼이 같은 화면에 따로 떠 있다.
        it('모바일 아이콘은 대상이 있어도 AI 첫 화면으로 간다', () => {
            const withdraw = publishAskAiTarget({ href: NEWS });
            render(<AiNavLink variant="icon" />);

            expect(screen.getByRole('link', { name: ASK })).toHaveAttribute(
                'href',
                `${AI_SITE_URL}${localePath('ko', '/')}`
            );
            act(() => withdraw());
        });
    });

    describe('icon variant (mobile header row)', () => {
        it('글자 없이 askAi 이름과 같은 ai 목적지를 가지고 아이콘은 aria-hidden이다', () => {
            render(<AiNavLink variant="icon" />);
            const link = screen.getByRole('link', { name: ASK });
            expect(link).toHaveAttribute('aria-label', ASK);
            expect(link).not.toHaveTextContent(/\S/);
            expect(link).toHaveAttribute(
                'href',
                `${AI_SITE_URL}${localePath('ko', '/')}`
            );
            expect(link).not.toHaveAttribute('aria-current');
            expect(link.querySelector('svg')).toHaveAttribute(
                'aria-hidden',
                'true'
            );
        });

        it('className을 합치고 ai 호스트에서도 aria-current를 달지 않는다(헤더는 메인 호스트에서만 그린다)', () => {
            render(
                <LocaleProvider locale="ko" hrefBase="https://siglens.io">
                    <AiNavLink variant="icon" className="lg:hidden" />
                </LocaleProvider>
            );
            const link = screen.getByRole('link', { name: ASK });
            expect(link).not.toHaveAttribute('aria-current');
            expect(link).toHaveClass('lg:hidden');
        });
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
