import { render, within } from '@testing-library/react';
import { RADAR_SITE_URL } from '@/shared/config/radar';
import { defined } from '@/shared/test-utils/defined';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { NavMenuPanel } from '../../../ui/nav/NavMenuPanel';
import { NAV_TREE } from '../../../utils/headerNavTree';

const NEWS = NAV_TREE.find(v => v.id === 'news')!;

function renderPanel(isOpen: boolean, pathname: string | null = '/') {
    render(
        <NavMenuPanel
            id="panel-1"
            vertical={NEWS}
            pathname={pathname}
            isOpen={isOpen}
            onNavigate={vi.fn()}
        />
    );
    return document.getElementById('panel-1')!;
}

describe('NavMenuPanel', () => {
    it('닫혀 있으면 invisible, 열려 있으면 visible이다', () => {
        expect(renderPanel(false).className).toContain('invisible');
    });

    it('열려 있으면 invisible이 아니다', () => {
        expect(renderPanel(true).className).not.toContain('invisible');
    });

    it('메뉴 역할 없이 이름 붙은 평범한 목록이다', () => {
        const panel = renderPanel(true);

        expect(panel.tagName).toBe('UL');
        expect(panel).toHaveAttribute('aria-label', '뉴스 바로가기');
        expect(panel).not.toHaveAttribute('role');
    });

    it('개요·지역·하위 목적지 링크를 모두 DOM에 남긴다', () => {
        const panel = renderPanel(false);

        const hrefs = within(panel)
            .getAllByRole('link', { hidden: true })
            .map(a => a.getAttribute('href'));
        expect(hrefs).toEqual([
            '/news',
            '/news/us',
            '/news/general',
            '/news/stock',
            '/news/forex',
            '/news/articles',
            '/news/kr',
            '/news/crypto',
        ]);
    });

    it('개요 항목 칸이 아래 지역 목록과의 구분선을 갖는다', () => {
        const panel = renderPanel(true);

        const overviewItem = within(panel)
            .getAllByRole('link')[0]!
            .closest('li')!;
        expect(overviewItem).toHaveClass('border-b');
    });

    it('현재 경로와 정확히 일치하는 링크만 aria-current다', () => {
        const panel = renderPanel(true, '/news/kr');

        const current = within(panel)
            .getAllByRole('link')
            .filter(a => a.getAttribute('aria-current') === 'page')
            .map(a => a.getAttribute('href'));
        expect(current).toEqual(['/news/kr']);
    });

    describe('외부 링크(종목 레이더)', () => {
        const BRIEFING = defined(NAV_TREE.find(v => v.id === 'briefing'));

        function renderBriefing(locale: 'ko' | 'en', pathname: string) {
            renderWithIntl(
                <NavMenuPanel
                    id="briefing-panel"
                    vertical={BRIEFING}
                    pathname={pathname}
                    isOpen
                    onNavigate={vi.fn()}
                />,
                { locale }
            );
            return defined(document.getElementById('briefing-panel'));
        }

        it('한국어에서는 마지막 항목으로 새 탭 일반 앵커와 밖으로 나감 표시를 낸다', () => {
            const panel = renderBriefing('ko', '/market/daily');

            const links = within(panel).getAllByRole('link');
            const radar = links[links.length - 1];
            expect(radar).toHaveAttribute('href', RADAR_SITE_URL);
            expect(radar).toHaveAttribute('target', '_blank');
            expect(radar).toHaveAttribute('rel', 'noopener');
            expect(radar).toHaveTextContent('종목 레이더↗');
            expect(radar).toHaveAccessibleName('종목 레이더 (새 탭)');
            expect(
                radar.querySelector('[aria-hidden="true"]')
            ).toHaveTextContent('↗');
            expect(links).toHaveLength(4);
        });

        it('하위 분류가 없는 항목 밑에 빈 목록을 만들지 않는다', () => {
            const panel = renderBriefing('ko', '/market/daily');

            expect(panel.querySelectorAll('ul')).toHaveLength(0);
        });

        it('현재 경로가 무엇이든 활성(aria-current)이 되지 않는다', () => {
            const panel = renderBriefing('ko', '/market/daily');

            const radar = within(panel).getByRole('link', {
                name: /종목 레이더/,
            });
            expect(radar).not.toHaveAttribute('aria-current');
            const current = within(panel)
                .getAllByRole('link')
                .filter(a => a.getAttribute('aria-current') === 'page');
            expect(current.map(a => a.getAttribute('href'))).toEqual([
                '/market/daily',
            ]);
        });

        it('다른 로케일에서는 그리지 않고 내부 링크는 그대로 둔다', () => {
            const panel = renderBriefing('en', '/market/daily');

            const hrefs = within(panel)
                .getAllByRole('link')
                .map(a => a.getAttribute('href'));
            expect(hrefs).toEqual([
                '/en/market/daily',
                '/en/market/issues',
                '/en/market/expectations',
            ]);
        });
    });
});
