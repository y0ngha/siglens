import { render, screen, within } from '@testing-library/react';
import { RADAR_SITE_URL } from '@/shared/config/radar';
import { defined } from '@/shared/test-utils/defined';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { MobileNavGroup } from '../../../ui/mobile-menu/MobileNavGroup';
import { NAV_TREE } from '../../../utils/headerNavTree';

const NEWS = NAV_TREE.find(v => v.id === 'news')!;

describe('MobileNavGroup', () => {
    it('버티컬 제목으로 이름 붙은 그룹이다', () => {
        render(
            <MobileNavGroup vertical={NEWS} pathname="/" onNavigate={vi.fn()} />
        );

        expect(screen.getByRole('group', { name: '뉴스' })).toBeInTheDocument();
    });

    it('개요와 지역까지만 그리고 하위 분류는 그리지 않는다', () => {
        render(
            <MobileNavGroup vertical={NEWS} pathname="/" onNavigate={vi.fn()} />
        );

        const hrefs = within(screen.getByRole('group'))
            .getAllByRole('link')
            .map(a => a.getAttribute('href'));
        expect(hrefs).toEqual([
            '/news',
            '/news/us',
            '/news/kr',
            '/news/crypto',
        ]);
    });

    it('하위 분류 페이지에서는 그 지역 줄이 현재 위치다', () => {
        render(
            <MobileNavGroup
                vertical={NEWS}
                pathname="/news/stock"
                onNavigate={vi.fn()}
            />
        );

        const current = screen
            .getAllByRole('link')
            .filter(link => link.getAttribute('aria-current') === 'page');
        expect(current.map(link => link.getAttribute('href'))).toEqual([
            '/news/us',
        ]);
    });

    it('현재 경로와 정확히 일치하는 링크만 aria-current다', () => {
        render(
            <MobileNavGroup
                vertical={NEWS}
                pathname="/news/us"
                onNavigate={vi.fn()}
            />
        );

        const current = screen
            .getAllByRole('link')
            .filter(a => a.getAttribute('aria-current') === 'page')
            .map(a => a.getAttribute('href'));
        expect(current).toEqual(['/news/us']);
    });

    describe('외부 링크(종목 레이더)', () => {
        const BRIEFING = defined(NAV_TREE.find(v => v.id === 'briefing'));

        function renderBriefing(locale: 'ko' | 'en') {
            renderWithIntl(
                <MobileNavGroup
                    vertical={BRIEFING}
                    pathname="/market/daily"
                    onNavigate={vi.fn()}
                />,
                { locale }
            );
            return within(screen.getByRole('group'));
        }

        it('한국어에서는 마지막 줄로 새 탭 일반 앵커와 밖으로 나감 표시를 낸다', () => {
            const links = renderBriefing('ko').getAllByRole('link');

            const radar = links[links.length - 1];
            expect(links).toHaveLength(4);
            expect(radar).toHaveAttribute('href', RADAR_SITE_URL);
            expect(radar).toHaveAttribute('target', '_blank');
            expect(radar).toHaveAttribute('rel', 'noopener');
            expect(radar).toHaveTextContent('종목 레이더↗');
            expect(radar).not.toHaveAttribute('aria-current');
        });

        it('다른 로케일에서는 그리지 않는다', () => {
            const hrefs = renderBriefing('en')
                .getAllByRole('link')
                .map(a => a.getAttribute('href'));

            expect(hrefs).toEqual([
                '/en/market/daily',
                '/en/market/issues',
                '/en/market/expectations',
            ]);
        });

        it('내부 링크는 새 탭으로 열지 않는다', () => {
            const links = renderBriefing('ko').getAllByRole('link');

            expect(links[0]).not.toHaveAttribute('target');
            expect(links[0]).not.toHaveAttribute('rel');
        });
    });
});
