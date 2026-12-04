// 담기 토스트의 "메일로 받기" 판정은 React Query를 쓴다 — 여기서는 헤더 배치만 보므로 고정한다(판정은
// `useMailAlertStarOffer.test.tsx`가 본다).
const mailStarOffer = vi.hoisted(() => vi.fn(async () => null));
vi.mock('@/features/mail-alert/hooks/useMailAlertStarOffer', () => ({
    useMailAlertStarOffer: () => mailStarOffer,
}));
vi.mock('@/widgets/analysis/AnalysisSettingsMenu', () => ({
    AnalysisSettingsMenu: () => <div data-testid="settings" />,
}));
vi.mock('@/widgets/share/ui/ShareButton', () => ({
    ShareButton: () => <div data-testid="share" />,
}));
const starProps = vi.hoisted(() => vi.fn());
vi.mock('@/features/watchlist/ui/WatchlistToggleButton', () => ({
    WatchlistToggleButton: (props: unknown) => {
        starProps(props);
        return <div data-testid="star" />;
    },
}));
vi.mock('@/features/watchlist/ui/RecordRecentSymbol', () => ({
    RecordRecentSymbol: () => null,
}));
vi.mock('@/features/portfolio-holding/ui/PortfolioChipMounted', () => ({
    PortfolioChipMounted: () => <div data-testid="holding" />,
}));
vi.mock('@/views/symbol/ui/header/SymbolMoreMenu', () => ({
    SymbolMoreMenu: () => <div data-testid="more" />,
}));
const launched = vi.hoisted(() => ({ value: true }));
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/mailAlertConstants')
        >()),
        isMailAlertLaunched: () => launched.value,
    })
);
const mailButton = vi.hoisted(() => vi.fn());
vi.mock('@/features/mail-alert/ui/MailAlertButton', () => ({
    MailAlertButton: (props: unknown) => {
        mailButton(props);
        return <div data-testid="mail-alert" />;
    },
}));

import { render, screen } from '@testing-library/react';
import { SymbolHeaderControls } from '@/views/symbol/ui/header/SymbolHeaderControls';
import type { MailAlertSlot } from '@/views/symbol/ui/header/types';

const SETTINGS = {} as React.ComponentProps<
    typeof SymbolHeaderControls
>['settings'];

function renderControls(mailAlertSlot: MailAlertSlot) {
    return render(
        <SymbolHeaderControls
            ticker="AAPL"
            watchlistLabel="애플"
            settings={SETTINGS}
            mailAlertSlot={mailAlertSlot}
        />
    );
}

describe('SymbolHeaderControls의 알림 버튼', () => {
    beforeEach(() => {
        mailButton.mockClear();
        launched.value = true;
    });

    it('대상 종목이면 ☆ 바로 뒤에 그 종목의 알림 버튼을 둔다', () => {
        renderControls('button');

        const star = screen.getByTestId('star');
        const mail = screen.getByTestId('mail-alert');
        expect(
            star.compareDocumentPosition(mail) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(star.nextElementSibling).toBe(mail);
        expect(mailButton).toHaveBeenCalledWith({
            symbol: 'AAPL',
            name: '애플',
        });
    });

    it('알림 버튼이 있는 종목이면 ☆ 담기 토스트에 "메일로 받기" 판정을 넘기고, 없으면 넘기지 않는다', () => {
        renderControls('button');
        expect(starProps).toHaveBeenLastCalledWith(
            expect.objectContaining({ resolveAddedAction: mailStarOffer })
        );

        renderControls('none');
        expect(starProps).toHaveBeenLastCalledWith(
            expect.objectContaining({ resolveAddedAction: undefined })
        );
    });

    it('크립토·지수처럼 대상이 아니면 버튼도 자리도 그리지 않는다', () => {
        const { container } = renderControls('none');

        expect(screen.queryByTestId('mail-alert')).not.toBeInTheDocument();
        expect(mailButton).not.toHaveBeenCalled();
        expect(container.querySelectorAll('span.size-11')).toHaveLength(0);
    });

    it('자산 정보를 아직 모르면(reserved) 같은 크기의 빈 자리만 잡는다', () => {
        const { container } = renderControls('reserved');

        expect(screen.queryByTestId('mail-alert')).not.toBeInTheDocument();
        const slot = container.querySelector('span.size-11');
        expect(slot).toHaveAttribute('aria-hidden', 'true');
    });

    it('공개 전에는 reserved여도 자리를 잡지 않는다(기존 헤더와 같은 줄)', () => {
        launched.value = false;
        const { container } = renderControls('reserved');

        expect(container.querySelectorAll('span.size-11')).toHaveLength(0);
    });
});
