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

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FearGreedMailAlertState } from '@/entities/mail-alert/model';
import {
    getGuestAlertKnown,
    setGuestAlertKnown,
} from '@/features/mail-alert/lib/guestAlertIdentity';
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

    describe('처음 신청한 뒤', () => {
        async function subscribeThroughCode(accountEmail: string | null) {
            const user = userEvent.setup();
            actions.request.mockResolvedValue({
                status: 'code_sent',
                email: 'a@example.com',
            });
            actions.confirm.mockResolvedValue({
                status: 'subscribed',
                maskedEmail: 'a***@example.com',
                signInToManage: false,
            });
            open({ status: 'new', accountEmail });
            if (accountEmail === null) {
                await user.type(
                    await screen.findByLabelText('이메일'),
                    'a@example.com'
                );
            } else {
                await screen.findByLabelText('이메일');
            }
            // 확인 뒤 다시 읽는 서버 상태는 아직 이전 값이라도 화면은 켜진 시장을 보여야 한다.
            actions.state.mockReturnValue(new Promise(() => {}));
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.sendCode'),
                })
            );
            await user.type(
                await screen.findByLabelText(
                    koMessage('features.mail-alert.codeLabel')
                ),
                '482917'
            );
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.confirm'),
                })
            );
        }

        it('패널의 시장 전부가 극단 구간으로 켜진 스위치 화면으로 오고, 비회원 설정 링크를 보인다', async () => {
            await subscribeThroughCode(null);

            expect(await switchOf(US)).toBeChecked();
            expect(await switchOf(KR)).toBeChecked();
            expect(
                await screen.findAllByRole('button', {
                    name: koMessage('features.mail-alert.zoneExtremeFear'),
                })
            ).toHaveLength(2);
            expect(
                screen.getByRole('link', {
                    name: new RegExp(
                        koMessage('features.mail-alert.settingsLink')
                    ),
                })
            ).toHaveAttribute(
                'href',
                expect.stringContaining('/email-report/alerts')
            );
            expect(
                screen.getByText(/a\*\*\*@example\.com/)
            ).toBeInTheDocument();
        });

        it('인증 전 회원이 자기 계정 주소로 확인하면 회원 설정 링크를 보인다', async () => {
            await subscribeThroughCode('member@example.com');

            await switchOf(US);
            const link = screen.getByRole('link', {
                name: new RegExp(koMessage('features.mail-alert.settingsLink')),
            });
            expect(link.getAttribute('href')).toMatch(/\/email-report$/);
        });
    });

    describe('구간 칩의 저장 뒤', () => {
        it('저장되면 서버 값으로 다시 맞춘다', async () => {
            const user = userEvent.setup();
            actions.option.mockResolvedValue({ status: 'saved' });
            open(ready({ us: [], kr: ['FEAR'] }));
            await chip('zoneNeutral');
            expect(actions.state).toHaveBeenCalledTimes(1);

            await user.click(await chip('zoneNeutral'));

            await waitFor(() => expect(actions.state).toHaveBeenCalledTimes(2));
        });

        it('비회원의 신청 정보가 서버에서 이미 지워졌으면 다 껐다고 알리고 스위치를 거둔다', async () => {
            const user = userEvent.setup();
            actions.option.mockResolvedValue({ status: 'subscriber_removed' });
            actions.state.mockResolvedValue({
                status: 'ready',
                owner: 'guest',
                maskedEmail: 'g***@example.com',
                zones: { kr: ['FEAR', 'NEUTRAL'] },
            });
            setGuestAlertKnown(true);
            render(
                <FearGreedAlertPanel
                    markets={['kr']}
                    title="한국"
                    onClose={vi.fn()}
                />,
                { wrapper: createQueryWrapper() }
            );

            await user.click(await chip('zoneNeutral'));

            expect(
                await screen.findByText(
                    koMessage('features.mail-alert.allStopped')
                )
            ).toBeInTheDocument();
            expect(screen.queryByRole('switch')).toBeNull();
            expect(getGuestAlertKnown()).toBe(false);
        });

        it('회원이면 신청 정보가 지워져도 처음으로 돌리지 않고 서버 값을 다시 읽는다', async () => {
            const user = userEvent.setup();
            actions.option.mockResolvedValue({ status: 'subscriber_removed' });
            open(ready({ us: [], kr: ['FEAR', 'NEUTRAL'] }));
            await chip('zoneNeutral');
            actions.state.mockResolvedValue(ready({ us: [], kr: [] }));

            await user.click(await chip('zoneNeutral'));

            await waitFor(async () =>
                expect(await switchOf(KR)).not.toBeChecked()
            );
            expect(
                screen.queryByText(koMessage('features.mail-alert.allStopped'))
            ).toBeNull();
        });
    });

    describe('구간 칩을 누르는 동안', () => {
        it('저장을 기다리지 않고 칩이 바로 눌린 모양이 된다', async () => {
            const user = userEvent.setup();
            actions.option.mockReturnValue(new Promise(() => {}));
            open(ready({ us: [], kr: ['FEAR'] }));

            await user.click(await chip('zoneNeutral'));

            expect(await chip('zoneNeutral')).toHaveAttribute(
                'aria-pressed',
                'true'
            );
        });

        it('같은 패널의 다른 저장이 남아 있으면 먼저 끝난 저장은 다시 읽지 않는다', async () => {
            const user = userEvent.setup();
            const first = Promise.withResolvers<{ status: 'saved' }>();
            const second = Promise.withResolvers<{ status: 'saved' }>();
            actions.option
                .mockReturnValueOnce(first.promise)
                .mockReturnValueOnce(second.promise);
            open(ready({ us: [], kr: ['FEAR'] }));
            await chip('zoneNeutral');

            await user.click(await chip('zoneNeutral'));
            await user.click(await chip('zoneGreed'));
            await act(async () => first.resolve({ status: 'saved' }));

            expect(actions.state).toHaveBeenCalledTimes(1);
            await act(async () => second.resolve({ status: 'saved' }));
            await waitFor(() => expect(actions.state).toHaveBeenCalledTimes(2));
        });
    });

    describe('신청 요청에 싣는 시장', () => {
        async function requestCode(markets: FearGreedAlertMarkets) {
            const user = userEvent.setup();
            actions.request.mockResolvedValue({
                status: 'code_sent',
                email: 'a@example.com',
            });
            open({ status: 'new', accountEmail: null }, markets);
            await user.type(
                await screen.findByLabelText('이메일'),
                'a@example.com'
            );
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.sendCode'),
                })
            );
            // 코드 확인 단계의 숨은 칸이 확인 요청에 실린다.
            await screen.findByLabelText(
                koMessage('features.mail-alert.codeLabel')
            );
            const hidden = screen
                .getByRole('dialog')
                .querySelectorAll<HTMLInputElement>('input[type="hidden"]');
            return Object.fromEntries(
                [...hidden].map(input => [input.name, input.value])
            );
        }

        it('시장이 하나면 그 시장 항목으로 신청한다', async () => {
            expect(await requestCode(['kr'])).toMatchObject({
                kind: 'fear_greed',
                market: 'kr',
            });
        });

        it('시장이 여럿이면 쉼표로 이은 시장 목록 하나로 신청한다', async () => {
            const fields = await requestCode(['us', 'kr']);
            expect(fields).toMatchObject({
                kind: 'fear_greed',
                markets: 'us,kr',
            });
            expect(fields).not.toHaveProperty('market');
        });
    });

    describe('알림과 설명', () => {
        it('쓸 수 없으면 경고를 보이고 대화상자에 설명을 잇지 않는다', async () => {
            open({ status: 'unavailable' });

            expect(await screen.findByRole('alert')).toHaveTextContent(
                koMessage('features.mail-alert.errUnavailable')
            );
            expect(screen.getByRole('dialog')).not.toHaveAttribute(
                'aria-describedby'
            );
        });

        it('상태를 읽다 실패해도 경고를 보인다', async () => {
            actions.state.mockRejectedValue(new Error('network'));
            render(
                <FearGreedAlertPanel
                    markets={US_KR}
                    title="미국과 한국"
                    onClose={vi.fn()}
                />,
                { wrapper: createQueryWrapper() }
            );

            expect(await screen.findByRole('alert')).toBeInTheDocument();
        });

        it('켜고 끌 수 있으면 경고가 없고, 대화상자 설명은 받는 주소다', async () => {
            open(ready({ us: [], kr: [] }));
            await switchOf(US);

            expect(screen.queryByRole('alert')).toBeNull();
            expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
                /m\*\*\*@example\.com/
            );
        });

        it('처음이면 대화상자 설명은 소개 문구다', async () => {
            open({ status: 'new', accountEmail: null });
            await screen.findByLabelText('이메일');

            expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
                koMessage('features.mail-alert.panelIntroFearGreedMarket')
            );
        });

        it('실패 알림은 경고 색으로, 저장 알림은 보통 색으로 보인다', async () => {
            const user = userEvent.setup();
            actions.add.mockResolvedValueOnce({ status: 'unavailable' });
            actions.remove.mockResolvedValue({ status: 'ok' });
            open(ready({ us: EXTREME, kr: [] }));

            await user.click(await switchOf(KR));
            await waitFor(() =>
                expect(statusLine()).toHaveTextContent(
                    koMessage('features.mail-alert.errUnavailable')
                )
            );
            expect(statusLine()).toHaveClass('text-ui-danger-text');

            await user.click(await switchOf(US));
            await waitFor(() =>
                expect(statusLine()).toHaveTextContent(
                    koMessage('features.mail-alert.turnedOff')
                )
            );
            expect(statusLine()).not.toHaveClass('text-ui-danger-text');
        });
    });
});
