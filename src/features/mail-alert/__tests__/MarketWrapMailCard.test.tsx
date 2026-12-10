/** 열림 여부는 `GET /api/mail-alert/market-wrap-open`으로 읽는다. 실제 네트워크로 새지 않게 fetch를 통째로 대체한다. */
const fetchMock = vi.hoisted(() => vi.fn());
/**
 * 지연 로드되는 대화상자는 가짜로 바꾼다(`MailAlertCard.test.tsx`와 같은 이유). 열린 항목을 이름에 실어 어떤 항목을
 * 신청하는 대화상자인지 본다.
 */
vi.mock('@/features/mail-alert/ui/MailAlertDialog', () => ({
    MailAlertDialog: ({
        topic,
        title,
    }: {
        topic: { kind: string; market?: string };
        title: string;
    }) => (
        <div
            role="dialog"
            aria-label={`${topic.kind}|${topic.market}|${title}`}
        />
    ),
}));

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { MarketWrapMailCard } from '@/features/mail-alert/ui/MarketWrapMailCard';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { withLocale } from '@/shared/test-utils/intlRenderWrapper';
import { koMessage } from '@/shared/test-utils/koMessage';
import { createQueryWrapper } from './support';

const BUTTON = koMessage('features.mail-alert.buttonMarketWrap');
const LINE = koMessage('features.mail-alert.cardMarketWrap');
const TITLE = koMessage('features.mail-alert.titleMarketWrap');

function renderCard() {
    return render(<MarketWrapMailCard />, { wrapper: createQueryWrapper() });
}

function respondOpen(open: boolean) {
    return new Response(JSON.stringify({ open }), { status: 200 });
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('MarketWrapMailCard', () => {
    it('닫혀 있으면 카드도 버튼도 그리지 않는다', async () => {
        fetchMock.mockResolvedValue(respondOpen(false));
        const { container } = renderCard();

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        expect(screen.queryByText(LINE)).not.toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
        expect(container).toBeEmptyDOMElement();
    });

    it('열려 있으면 문구와, 이 화면의 유일한 채움 버튼 "매일 아침 메일로 받기"를 그린다', async () => {
        fetchMock.mockResolvedValue(respondOpen(true));
        renderCard();

        expect(await screen.findByText(LINE)).toBeInTheDocument();
        const buttons = screen.getAllByRole('button');
        expect(buttons).toHaveLength(1);
        expect(buttons[0]).toHaveTextContent(BUTTON);
        BUTTON_PRIMARY.split(' ').forEach(token =>
            expect(buttons[0]).toHaveClass(token)
        );
    });

    it('누르면 미국 아침 시장 요약(market_wrap, us)을 신청하는 대화상자가 열린다', async () => {
        const user = userEvent.setup();
        fetchMock.mockResolvedValue(respondOpen(true));
        renderCard();

        await user.click(await screen.findByRole('button', { name: BUTTON }));

        expect(
            screen.getByRole('dialog', { name: `market_wrap|us|${TITLE}` })
        ).toBeInTheDocument();
    });

    it('서버가 2xx가 아닌 응답을 주면 닫힘으로 둔다', async () => {
        fetchMock.mockResolvedValue(new Response('', { status: 500 }));
        renderCard();

        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('열림 여부를 읽지 못하면(요청 실패) 닫힘으로 둔다', async () => {
        fetchMock.mockRejectedValue(new Error('network failed'));
        renderCard();

        await waitFor(() => expect(fetchMock).toHaveBeenCalled());
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('서버 렌더 중에는 열림 여부를 읽지 않고 아무것도 그리지 않는다(정적 페이지에 시각이 굳지 않는다)', () => {
        const Wrapper = createQueryWrapper();
        const html = renderToString(
            <Wrapper>{withLocale(<MarketWrapMailCard />, 'ko')}</Wrapper>
        );

        expect(html).toBe('');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('마운트마다 서버에 시각을 새로 묻는다: 닫힌 응답이 나중에 열림으로 바뀌면 다음 마운트에 카드가 뜬다', async () => {
        fetchMock
            .mockResolvedValueOnce(respondOpen(false))
            .mockResolvedValueOnce(respondOpen(true));

        const first = renderCard();
        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
        expect(first.container).toBeEmptyDOMElement();
        first.unmount();

        renderCard();
        expect(
            await screen.findByRole('button', { name: BUTTON })
        ).toBeVisible();
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });
});
