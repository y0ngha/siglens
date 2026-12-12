// 게이지 아래 종목 검색은 앱 라우터·React Query가 필요한 클라이언트 아일랜드다. 이 파일은 본문 배치만 본다.
// 공포 탐욕 카드 버튼은 받는 중 상태를 React Query로 읽는다. 이 테스트는 루트 프로바이더 없이 페이지만 렌더한다.
vi.mock('@/features/mail-alert/hooks/useFearGreedAlertState', () => ({
    useFearGreedAlertState: () => ({
        query: { data: undefined },
        queryKey: [],
    }),
}));
vi.mock('@/features/ticker-search/ui/TickerAutocomplete', () => ({
    TickerAutocomplete: () => null,
}));
vi.mock('@/widgets/market-fear-greed/MarketFearGreedPage', () => ({
    MarketFearGreedPage: () => <div data-testid="gauge-page" />,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateIfFmpFailedAtBuild: vi.fn(async () => undefined),
    shortenRevalidateIfDatabaseMissingAtBuild: vi.fn(async () => undefined),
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

import { render, screen } from '@testing-library/react';
import { FearGreedRouteBody } from '@/app/[locale]/fear-greed/FearGreedRouteBody';
import type {
    MarketFearGreedHubView,
    MarketFearGreedViewSnapshot,
} from '@/entities/market-fear-greed/model';
import { koMessage } from '@/shared/test-utils/koMessage';

const VIEW: MarketFearGreedHubView<MarketFearGreedViewSnapshot> = {
    snapshot: null,
    comparisons: [],
    history: [],
};

const CARD_LINE = koMessage('features.mail-alert.cardFearGreed');

describe('공포 탐욕 허브의 "알림 받기" 카드', () => {
    it('공개 전에는 그리지 않는다', () => {
        launched.value = false;
        render(<FearGreedRouteBody market="us" view={VIEW} locale="ko" />);

        expect(screen.queryByText(CARD_LINE)).not.toBeInTheDocument();
    });

    it('공개 후에는 게이지 본문과 이력 사이(게이지 뒤)에 카드를 둔다', () => {
        launched.value = true;
        const { container } = render(
            <FearGreedRouteBody market="kr" view={VIEW} locale="ko" />
        );

        const gauge = screen.getByTestId('gauge-page');
        const card = screen.getByText(CARD_LINE);
        expect(
            gauge.compareDocumentPosition(card) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(container.querySelector('main')).toContainElement(card);
        expect(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.button'),
            })
        ).toBeInTheDocument();
    });
});
