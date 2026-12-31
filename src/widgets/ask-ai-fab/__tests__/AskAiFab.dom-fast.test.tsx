import { render, screen } from '@testing-library/react';
/**
 * `AskAiFab` 렌더 계약 — 링크 대상(href)·새 탭 속성·접근성 이름·고정 위치 클래스.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { aiAskUrl } from '@/shared/config/aiHost';
import { useAppPathname } from '@/shared/i18n/useAppPathname';
import { getAskAiTarget } from '@/shared/lib/askAiTargetStore';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AskAiFab } from '../AskAiFab';

vi.mock('@/shared/i18n/useAppPathname', () => ({
    useAppPathname: vi.fn(() => '/AAPL/overall'),
}));

/** 떠 있는 버튼은 누를 때만 열리므로 도착한 AI 화면이 질문을 바로 보낸다(`ask=1`). */
const SEND = { sendOnArrival: true } as const;

/** async 서버 컴포넌트라 element 트리를 await한 뒤 렌더한다. */
async function renderFab(name: string, localePrefix: string) {
    return render(await AskAiFab({ name, ticker: 'AAPL', localePrefix }));
}

describe('AskAiFab', () => {
    afterEach(() => {
        vi.mocked(useAppPathname).mockReturnValue('/AAPL/overall');
    });

    describe('탭별 질문', () => {
        it.each([
            ['/AAPL/news', '애플(AAPL) 최근 뉴스에서 중요한 것만 정리해줘'],
            ['/AAPL/financials', '애플(AAPL) 재무제표에서 눈여겨볼 점 알려줘'],
            [
                '/AAPL/fear-greed',
                '애플(AAPL) 공포 탐욕 지수가 지금 어떤 상태인지 알려줘',
            ],
            [
                '/AAPL/overall',
                '애플(AAPL) 지금 어떤 상황인지 종합적으로 알려줘',
            ],
            [
                '/AAPL/position',
                '애플(AAPL) 지금 어떤 상황인지 종합적으로 알려줘',
            ],
        ])('%s → %s', async (pathname, question) => {
            vi.mocked(useAppPathname).mockReturnValue(pathname);
            await renderFab('애플', '/');

            expect(screen.getByRole('link')).toHaveAttribute(
                'href',
                aiAskUrl('/', question, SEND)
            );
        });

        it('question(가이드)을 주면 탭과 무관하게 그 문장을 쓴다', async () => {
            vi.mocked(useAppPathname).mockReturnValue('/AAPL/news');
            render(
                await AskAiFab({ question: '가이드 질문', localePrefix: '/' })
            );

            expect(screen.getByRole('link')).toHaveAttribute(
                'href',
                aiAskUrl('/', '가이드 질문', SEND)
            );
        });
    });

    it('이름이 곧 티커면 한 번만 쓴다', async () => {
        render(
            await AskAiFab({ name: 'AAPL', ticker: 'AAPL', localePrefix: '/' })
        );

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            aiAskUrl('/', 'AAPL 지금 어떤 상황인지 종합적으로 알려줘', SEND)
        );
    });

    describe('헤더 버튼과 하나로 합치기', () => {
        it('lg 이상에서는 숨고, 고른 질문을 헤더 버튼이 읽게 올렸다가 떠나면 내린다', async () => {
            vi.mocked(useAppPathname).mockReturnValue('/AAPL/news');
            const { unmount } = await renderFab('애플', '/');
            const link = screen.getByRole('link');

            expect(link).toHaveClass('lg:hidden');
            expect(getAskAiTarget()).toEqual({
                href: link.getAttribute('href'),
                path: 'symbol_ai',
            });
            unmount();
            expect(getAskAiTarget()).toBeNull();
        });

        it('가이드의 질문은 종목 화면에서 넘어간 이동으로 세지 않는다', async () => {
            render(
                await AskAiFab({ question: '가이드 질문', localePrefix: '/' })
            );

            expect(getAskAiTarget()?.path).toBeUndefined();
        });
    });

    it('AI에게 묻기 라벨을 렌더한다', async () => {
        await renderFab('애플', '/');

        expect(
            screen.getByText(koMessage('widgets.ask-ai-fab.label'))
        ).toBeVisible();
    });

    it('href가 aiAskUrl(localePrefix, question)과 같다 — 질문에 종목명과 티커가 들어간다', async () => {
        await renderFab('애플', '/');

        const link = screen.getByRole('link');
        const expectedQuestion =
            '애플(AAPL) 지금 어떤 상황인지 종합적으로 알려줘';
        expect(link).toHaveAttribute(
            'href',
            aiAskUrl('/', expectedQuestion, SEND)
        );
        expect(
            new URL(link.getAttribute('href') ?? '').searchParams.get('ask')
        ).toBe('1');
    });

    it('차트 팝오버나 모달 시트가 열릴 때 CSS가 숨길 수 있게 data-ask-ai-fab 속성을 단다', async () => {
        await renderFab('애플', '/');

        expect(screen.getByRole('link')).toHaveAttribute('data-ask-ai-fab');
    });

    it('새 탭으로 열린다 (target=_blank, rel=nofollow noopener)', async () => {
        await renderFab('애플', '/');

        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('target', '_blank');
        // nofollow — 종목별 고유 `?q=` URL로 크롤 예산이 새지 않게 한다.
        expect(link).toHaveAttribute('rel', 'nofollow noopener');
    });

    it('모든 폭에서 같은 라벨 하나를 그린다(폭에 따라 바뀌는 긴 라벨이 없다)', async () => {
        await renderFab('애플', '/');

        const labels = screen.getAllByText(
            koMessage('widgets.ask-ai-fab.label')
        );
        expect(labels).toHaveLength(1);
        expect(labels[0]?.className ?? '').not.toMatch(/hidden|2xl:/);
    });

    it('인라인 링크 표식(data-ask-ai-inline)은 달지 않는다', async () => {
        await renderFab('애플', '/');

        expect(screen.getByRole('link')).not.toHaveAttribute(
            'data-ask-ai-inline'
        );
    });

    it('별 아이콘이 아니라 AI 스파클 아이콘을 렌더한다', async () => {
        const { container } = await renderFab('애플', '/');

        const paths = Array.from(container.querySelectorAll('svg path')).map(
            p => p.getAttribute('d')
        );
        // 5각 별 path는 "즐겨찾기"로 읽히므로 쓰지 않는다.
        expect(paths.some(d => d?.startsWith('M9.049 2.927'))).toBe(false);
        // 스파클(두 개의 다이아몬드) path를 렌더한다.
        expect(paths).toContain(
            'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z'
        );
    });

    it('question을 주면 종목명 질문 대신 그 문장이 href에 실린다', async () => {
        render(
            await AskAiFab({
                question: '가이드: RSI — 차트 예시와 함께 쉽게 설명해 줘',
                localePrefix: '/',
            })
        );

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            aiAskUrl('/', '가이드: RSI — 차트 예시와 함께 쉽게 설명해 줘', SEND)
        );
    });

    it('question을 줄 때도 라벨·새 탭·nofollow 계약은 그대로다', async () => {
        render(await AskAiFab({ question: '질문', localePrefix: '/' }));

        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'nofollow noopener');
        expect(link).toHaveAttribute('data-ask-ai-fab');
        expect(
            screen.getByText(koMessage('widgets.ask-ai-fab.label'))
        ).toBeVisible();
    });

    it('iconOnlyOnMobile이면 sm 미만에서 원형 44px에 라벨은 sr-only로만 남는다', async () => {
        render(
            await AskAiFab({
                question: '질문',
                localePrefix: '/',
                iconOnlyOnMobile: true,
            })
        );

        const link = screen.getByRole('link');
        expect(link).toHaveClass('max-sm:size-11', 'max-sm:px-0');
        expect(
            screen.getByText(koMessage('widgets.ask-ai-fab.label'))
        ).toHaveClass('max-sm:sr-only');
        expect(link).toHaveAccessibleName(/AI에게 묻기/);
    });

    it('기본(종목 페이지)은 모바일에서도 글자 알약이다', async () => {
        await renderFab('애플', '/');

        expect(screen.getByRole('link')).not.toHaveClass('max-sm:size-11');
    });

    // 실제 번역 카탈로그는 이 트리 위(RouteMessages)의 `setRequestLocale`이
    // 정하므로, 컴포넌트 단위 테스트에서는 앰비언트 로케일이 항상 ko다.
    // 여기서 검증할 것은 번역 문구가 아니라 이 컴포넌트가 `localePrefix` prop을
    // `aiAskUrl`에 그대로 꽂는지다 — 비기본 로케일에서는 접두 경로가 붙는다.
    it('비기본 로케일의 localePrefix가 href 경로에 그대로 반영된다', async () => {
        await renderFab('애플', '/en');

        const link = screen.getByRole('link');
        const href = link.getAttribute('href');
        expect(href).not.toBeNull();
        expect(new URL(href!).pathname).toBe('/en');
    });

    describe('접근성 이름', () => {
        // 이름을 `aria-label`로 못박으면 보이는 글자가 이름에 없어 음성 제어가 링크를
        // 못 찾는다 — 이름은 보이는 텍스트에서 나와야 한다.
        it('aria-label로 이름을 덮어쓰지 않고, 보이는 라벨이 이름에 들어간다', async () => {
            await renderFab('애플', '/');

            const link = screen.getByRole('link');
            expect(link).not.toHaveAttribute('aria-label');
            expect(link).toHaveAccessibleName(/AI에게 묻기/);
        });

        it('라벨과 새 탭 안내가 이름에 들어간다', async () => {
            await renderFab('애플', '/');

            const link = screen.getByRole('link');
            expect(link).toHaveAccessibleName(/^AI에게 묻기 \(새 탭\)$/);
        });

        it('새 탭 안내는 화면에 보이지 않는 sr-only 조각이다', async () => {
            await renderFab('애플', '/');

            expect(screen.getByText('(새 탭)')).toHaveClass('sr-only');
            // 브라우저는 인라인 조각을 공백 없이 잇는다 — 안내 앞 공백이 이름을 띄어 읽게 한다.
            expect(screen.getByText('(새 탭)').textContent).toBe(' (새 탭)');
        });
    });

    // 보조 출구라 채움(primary 면)이 아니다 — 채움은 그 화면의 주 행동 하나에만 쓴다(DESIGN.md#DS-20).
    it('중립 면과 컨트롤 경계를 쓰고 AI 단서는 아이콘 색이 맡는다', async () => {
        await renderFab('애플', '/');

        const link = screen.getByRole('link');
        expect(link).toHaveClass('bg-secondary-800', 'border-border-control');
        expect(link.className).not.toContain('bg-primary-600');
        expect(link.querySelector('svg')?.parentElement).toHaveClass(
            'text-primary-400'
        );
    });

    // 링이 버튼 경계에 붙어 보이지 않게 페이지 배경색 간격을 둔다.
    it('포커스 링을 버튼 면에서 띄우는 ring-offset을 단다', async () => {
        await renderFab('애플', '/');

        expect(screen.getByRole('link')).toHaveClass(
            'focus-visible:ring-2',
            'focus-visible:ring-primary-500',
            'focus-visible:ring-offset-2',
            'focus-visible:ring-offset-secondary-900'
        );
    });

    // `viewportFit: 'cover'`라 가로 모드 iPhone(폭 768px 이상 → md)에서는 노치가 오른쪽
    // 인셋(약 47px)을 차지한다. 고정 오프셋(24px)만 주면 버튼이 노치 밑으로 들어간다.
    it('오른쪽 오프셋이 모든 폭에서 safe-area-inset-right 이상이다', async () => {
        await renderFab('애플', '/');

        expect(screen.getByRole('link')).toHaveClass(
            'right-[max(1rem,env(safe-area-inset-right))]',
            'md:right-[max(1.5rem,env(safe-area-inset-right))]'
        );
    });
});

/** 종목 화면의 버튼만 화면 이동 클릭(`symbol_ai`) 묶음으로 감싼다. 가이드의 같은 버튼은 세지 않는다. */
describe('AskAiFab 이동 클릭 묶음', () => {
    it('종목 화면(name)이면 링크를 묶음으로 감싼다', async () => {
        await renderFab('애플', '/');
        expect(screen.getByRole('link').closest('div.contents')).not.toBeNull();
    });

    it('가이드(question)면 감싸지 않는다', async () => {
        render(await AskAiFab({ question: '가이드 질문', localePrefix: '/' }));
        expect(screen.getByRole('link').closest('div.contents')).toBeNull();
    });
});
