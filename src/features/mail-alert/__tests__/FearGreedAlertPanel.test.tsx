const actions = vi.hoisted(() => ({
    state: vi.fn(),
    request: vi.fn(),
    confirm: vi.fn(),
    add: vi.fn(),
    remove: vi.fn(),
    option: vi.fn(),
}));
vi.mock(
    '@/entities/mail-alert/actions/getFearGreedMailAlertStateAction',
    () => ({
        getFearGreedMailAlertStateAction: actions.state,
    })
);
vi.mock('@/entities/mail-alert/actions/requestMailAlertCodeAction', () => ({
    requestMailAlertCodeAction: actions.request,
}));
vi.mock('@/entities/mail-alert/actions/confirmMailAlertAction', () => ({
    confirmMailAlertAction: actions.confirm,
}));
vi.mock('@/entities/mail-alert/actions/addMailAlertTopicAction', () => ({
    addMailAlertTopicAction: actions.add,
}));
vi.mock('@/entities/mail-alert/actions/removeMailAlertTopicAction', () => ({
    removeMailAlertTopicAction: actions.remove,
}));
vi.mock('@/entities/mail-alert/actions/setSymbolAlertOptionAction', () => ({
    setSymbolAlertOptionAction: actions.option,
}));

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FearGreedMailAlertState } from '@/entities/mail-alert/model';
import { setGuestAlertKnown } from '@/features/mail-alert/lib/guestAlertIdentity';
import {
    FearGreedAlertPanel,
    type FearGreedAlertMarkets,
} from '@/features/mail-alert/ui/FearGreedAlertPanel';
import { koMessage } from '@/shared/test-utils/koMessage';
import { createQueryWrapper } from './support';

const US = koMessage('features.mail-alert.marketUs');
const KR = koMessage('features.mail-alert.marketKr');
const RECEIVE = koMessage('features.mail-alert.receiveFearGreed');
const EXTREME = ['EXTREME_FEAR', 'EXTREME_GREED'] as const;
const US_KR: FearGreedAlertMarkets = ['us', 'kr'];

function ready(
    zones: Extract<FearGreedMailAlertState, { status: 'ready' }>['zones']
): FearGreedMailAlertState {
    return {
        status: 'ready',
        owner: 'member',
        maskedEmail: 'm***@example.com',
        zones,
    };
}

function open(
    state: FearGreedMailAlertState,
    markets: FearGreedAlertMarkets = US_KR
) {
    actions.state.mockResolvedValue(state);
    return render(
        <FearGreedAlertPanel
            markets={markets}
            title="미국과 한국 공포 탐욕 지수 알림"
            onClose={vi.fn()}
        />,
        { wrapper: createQueryWrapper() }
    );
}

const switchOf = (name: string) => screen.findByRole('switch', { name });
const chip = (zone: string) =>
    screen.findByRole('button', {
        name: koMessage(`features.mail-alert.${zone}`),
    });
const statusLine = () => within(screen.getByRole('dialog')).getByRole('status');

beforeEach(() => {
    vi.clearAllMocks();
    setGuestAlertKnown(false);
});

describe('FearGreedAlertPanel', () => {
    it('상태를 패널의 시장 배열 한 번으로 읽고, 처음이면 소개와 이메일 칸을 보인다', async () => {
        open({ status: 'new', accountEmail: null });

        expect(await screen.findByLabelText('이메일')).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('features.mail-alert.panelIntroFearGreedMarket')
            )
        ).toBeInTheDocument();
        expect(actions.state).toHaveBeenCalledWith({ markets: ['us', 'kr'] });
        expect(screen.queryByRole('switch')).toBeNull();
    });

    it('받는 시장이 없으면 주 버튼 하나로 두 시장을 기본 구간으로 켠다', async () => {
        const user = userEvent.setup();
        actions.add.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'm***@example.com',
        });
        open(ready({ us: [], kr: [] }));
        expect(await switchOf(US)).not.toBeChecked();
        expect(await switchOf(KR)).not.toBeChecked();
        actions.state.mockResolvedValue(ready({ us: EXTREME, kr: EXTREME }));

        await user.click(screen.getByRole('button', { name: RECEIVE }));

        await waitFor(() => expect(actions.add).toHaveBeenCalledTimes(2));
        expect(actions.add).toHaveBeenCalledWith({
            kind: 'fear_greed',
            market: 'us',
        });
        expect(actions.add).toHaveBeenCalledWith({
            kind: 'fear_greed',
            market: 'kr',
        });
        expect(await switchOf(US)).toBeChecked();
        expect(await switchOf(KR)).toBeChecked();
        expect(screen.queryByRole('button', { name: RECEIVE })).toBeNull();
    });

    it('시장마다 따로 켜져 있다: 켜진 시장에만 구간 칩이 붙고 받는 주소를 보인다', async () => {
        open(ready({ us: [], kr: ['FEAR'] }));

        expect(await switchOf(US)).not.toBeChecked();
        expect(await switchOf(KR)).toBeChecked();
        expect(await chip('zoneFear')).toHaveAttribute('aria-pressed', 'true');
        expect(await chip('zoneExtremeFear')).toHaveAttribute(
            'aria-pressed',
            'false'
        );
        expect(
            screen.getAllByRole('button', {
                name: koMessage('features.mail-alert.zoneFear'),
            })
        ).toHaveLength(1);
        expect(screen.queryByRole('button', { name: RECEIVE })).toBeNull();
        expect(screen.getByText(/m\*\*\*@example\.com/)).toBeInTheDocument();
    });

    it('구간 칩은 그 시장의 구간 하나를 바꾸는 요청을 보낸다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        open(ready({ us: [], kr: ['FEAR'] }));
        await chip('zoneNeutral');
        actions.state.mockResolvedValue(
            ready({ us: [], kr: ['FEAR', 'NEUTRAL'] })
        );

        await user.click(await chip('zoneNeutral'));

        expect(actions.option).toHaveBeenCalledWith(
            { market: 'kr', part: 'fearGreed', value: 'NEUTRAL', on: true },
            undefined
        );
        await waitFor(async () =>
            expect(await chip('zoneNeutral')).toHaveAttribute(
                'aria-pressed',
                'true'
            )
        );
    });

    it('한 시장의 스위치를 끄면 그 시장 항목만 지운다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'ok' });
        open(ready({ us: EXTREME, kr: EXTREME }));
        await switchOf(KR);
        actions.state.mockResolvedValue(ready({ us: EXTREME, kr: [] }));

        await user.click(await switchOf(KR));

        expect(actions.remove).toHaveBeenCalledWith(
            { kind: 'fear_greed', market: 'kr' },
            undefined
        );
        expect(actions.remove).toHaveBeenCalledTimes(1);
        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.turnedOff')
            )
        );
        expect(await switchOf(US)).toBeChecked();
        expect(await switchOf(KR)).not.toBeChecked();
    });

    it('켜기가 실패하면 스위치를 되돌리고 상태 줄에 이유를 알린다', async () => {
        const user = userEvent.setup();
        actions.add.mockResolvedValue({ status: 'unavailable' });
        open(ready({ us: EXTREME, kr: [] }));
        await switchOf(KR);

        await user.click(await switchOf(KR));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.errUnavailable')
            )
        );
        expect(await switchOf(KR)).not.toBeChecked();
        expect(await switchOf(US)).toBeChecked();
    });

    it('두 시장을 켜다 둘째가 실패하면 알리고, 서버 값(첫째만 저장됨)으로 맞춘다', async () => {
        const user = userEvent.setup();
        actions.add
            .mockResolvedValueOnce({
                status: 'subscribed',
                maskedEmail: 'm***@example.com',
            })
            .mockResolvedValueOnce({ status: 'unavailable' });
        open(ready({ us: [], kr: [] }));
        await switchOf(US);
        actions.state.mockResolvedValue(ready({ us: EXTREME, kr: [] }));

        await user.click(screen.getByRole('button', { name: RECEIVE }));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.errUnavailable')
            )
        );
        await waitFor(async () => expect(await switchOf(US)).toBeChecked());
        expect(await switchOf(KR)).not.toBeChecked();
        expect(actions.add).toHaveBeenCalledTimes(2);
    });

    it('비회원이 마지막 시장을 꺼 구독이 끝나면 다 껐다고 알리고 스위치를 거둔다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'subscriber_removed' });
        actions.state.mockResolvedValue({
            status: 'ready',
            owner: 'guest',
            maskedEmail: 'g***@example.com',
            zones: { kr: EXTREME },
        });
        render(
            <FearGreedAlertPanel
                markets={['kr']}
                title="한국"
                onClose={vi.fn()}
            />,
            { wrapper: createQueryWrapper() }
        );

        await user.click(await switchOf(KR));

        expect(
            await screen.findByText(koMessage('features.mail-alert.allStopped'))
        ).toBeInTheDocument();
        expect(screen.queryByRole('switch')).toBeNull();
    });
});
