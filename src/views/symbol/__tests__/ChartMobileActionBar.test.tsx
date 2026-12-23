import { fireEvent, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { ChartMobileActionBar } from '@/views/symbol/ui/chart/ChartMobileActionBar';

const visibility = vi.hoisted(() => ({ value: true, observed: '' }));
vi.mock('@/views/symbol/hooks/useChartActionBarVisible', () => ({
    useChartActionBarVisible: (id: string) => {
        visibility.observed = id;
        return visibility.value;
    },
}));

const scrollIntoView = vi.fn();

function renderBar() {
    renderWithIntl(
        <>
            <div id="target" tabIndex={-1} />
            <ChartMobileActionBar
                targetId="target"
                hideAtId="ad"
                askAiLink={<a href="https://ai.example">ask</a>}
            />
        </>
    );
}

const openLink = () =>
    screen.getByRole('link', {
        name: koMessage('views.symbol.ChartMobileActionBar.open'),
    });

describe('ChartMobileActionBar', () => {
    beforeEach(() => {
        visibility.value = true;
        scrollIntoView.mockClear();
        Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('links to the analysis section and shows the ask link', () => {
        renderBar();

        expect(openLink()).toHaveAttribute('href', '#target');
        expect(screen.getByRole('link', { name: 'ask' })).toBeInTheDocument();
    });

    // 바가 광고를 덮거나 바의 버튼이 광고에 붙으면 실수 클릭이 된다.
    it('goes away at the ad region above the analysis section', () => {
        renderBar();

        expect(visibility.observed).toBe('ad');
    });

    it('renders nothing focusable while hidden', () => {
        visibility.value = false;
        renderBar();

        expect(screen.queryByRole('link')).toBeNull();
    });

    it('smooth scrolls when motion is allowed', () => {
        vi.stubGlobal('matchMedia', () => ({ matches: true }));
        renderBar();

        fireEvent.click(openLink());

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
    });

    it('jumps without animation when motion is reduced', () => {
        vi.stubGlobal('matchMedia', () => ({ matches: false }));
        renderBar();

        fireEvent.click(openLink());

        expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto' });
    });

    it.each([true, false])(
        'moves focus to the section before the bar goes away (motion %s)',
        matches => {
            vi.stubGlobal('matchMedia', () => ({ matches }));
            renderBar();

            fireEvent.click(openLink());

            expect(document.getElementById('target')).toHaveFocus();
        }
    );
});
