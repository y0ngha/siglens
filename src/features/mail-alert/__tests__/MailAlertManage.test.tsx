const actions = vi.hoisted(() => ({
    add: vi.fn(),
    cancelAlert: vi.fn(),
    remove: vi.fn(),
    option: vi.fn(),
    unsubscribe: vi.fn(),
    portfolio: vi.fn(),
    selection: vi.fn(),
}));
vi.mock('@/entities/mail-alert/actions/cancelPriceAlertAction', () => ({
    cancelPriceAlertAction: actions.cancelAlert,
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
vi.mock('@/entities/mail-alert/actions/unsubscribeMailAlertAction', () => ({
    unsubscribeMailAlertAction: actions.unsubscribe,
}));
vi.mock(
    '@/entities/mail-alert/actions/setMailAlertIncludePortfolioAction',
    () => ({
        setMailAlertIncludePortfolioAction: actions.portfolio,
    })
);

vi.mock(
    '@/features/mail-alert/hooks/useMailAlertTopicSelection',
    async importOriginal => {
        const actual =
            await importOriginal<
                typeof import('@/features/mail-alert/hooks/useMailAlertTopicSelection')
            >();
        return {
            ...actual,
            useMailAlertTopicSelection: (
                ...args: Parameters<typeof actual.useMailAlertTopicSelection>
            ) => {
                actions.selection(...args);
                return actual.useMailAlertTopicSelection(...args);
            },
        };
    }
);

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MailAlertTopic } from '@/entities/mail-alert/model';
import { MailAlertManage } from '@/features/mail-alert/ui/MailAlertManage';
import type { MailAlertManagePriceAlert } from '@/features/mail-alert/ui/MailAlertPriceAlerts';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ToastProvider } from '@/shared/ui/ToastProvider';
import { createQueryWrapper } from './support';

const AAPL: MailAlertTopic = { kind: 'symbol', symbol: 'AAPL' };
const HUB: MailAlertTopic = { kind: 'signal', signalType: 'golden_cross' };
const LINK = { s: 'sub-1', sig: 'abc' };

const ALERT_ID = '3f0c8e3e-6b9a-4e4d-9d3a-1a2b3c4d5e6f';
const PRICE_ALERTS: readonly MailAlertManagePriceAlert[] = [
    {
        id: ALERT_ID,
        label: 'AAPL 종가가 US$180.00 이하로 내려가면 메일로 알려 드려요.',
        lines: [
            { key: 'basis', text: '대화에서 정한 가격이에요.' },
            { key: 'created', text: '만든 날 11월 20일, 그때 가격 US$190.50' },
            {
                key: 'expires',
                text: '12월 20일까지 유지되고, 한 번 알리면 끝나요.',
            },
        ],
    },
    {
        id: 'second-id',
        label: 'MSFT 종가가 US$400.00 이상으로 올라가면 메일로 알려 드려요.',
        lines: [{ key: 'basis', text: '대화에서 정한 가격이에요.' }],
    },
];
const FIRED_ALERTS = [
    {
        id: 'fired-id',
        text: 'NVDA 알림을 11월 21일에 보냈어요. (11월 20일 종가 US$120.00)',
    },
];

const AAPL_LABEL = '애플 (AAPL) 추세와 신호';
const HUB_LABEL = '새로 잡힌 골든크로스 종목';
const TOPICS = [
    { topic: AAPL, label: AAPL_LABEL },
    { topic: HUB, label: HUB_LABEL },
];
const PORTFOLIO_LABEL = '보유종목과 관심종목 전체';
const STOP_ALL = '알림 모두 끄기';
const ALL_STOPPED = /알림을 모두 껐어요/;

function show(
    overrides: Partial<React.ComponentProps<typeof MailAlertManage>> = {}
) {
    return render(
        <MailAlertManage
            maskedEmail="g***@example.com"
            topics={TOPICS}
            priceAlerts={[]}
            firedPriceAlerts={[]}
            includePortfolio={null}
            hasSubscriber
            {...overrides}
        />,
        { wrapper: createWrapper() }
    );
}

/** 쿼리 클라이언트와 토스트(저장 결과를 알린다)를 함께 감싸는 래퍼를 만든다. 테스트마다 새 쿼리 클라이언트다. */
function createWrapper() {
    const Query = createQueryWrapper();
    return function Wrapper({ children }: { children: React.ReactNode }) {
        return (
            <Query>
                <ToastProvider>{children}</ToastProvider>
            </Query>
        );
    };
}

const topicSwitch = (label: string) =>
    screen.getByRole('switch', { name: label });

beforeEach(() => {
    vi.clearAllMocks();
});

describe('MailAlertManage', () => {
    it('받는 주소와 항목마다 켜진 스위치 한 줄을 보인다(회원 아니면 전체 받기 스위치가 없다)', () => {
        show();

        expect(
            screen.getByText('받는 주소: g***@example.com')
        ).toBeInTheDocument();
        // 종목 항목은 접힌 칸 안에 범주 스위치 다섯이 더 있다.
        expect(screen.getAllByRole('switch')).toHaveLength(7);
        expect(topicSwitch(AAPL_LABEL)).toBeChecked();
        expect(topicSwitch(HUB_LABEL)).toBeChecked();
        expect(
            screen.queryByRole('switch', { name: PORTFOLIO_LABEL })
        ).not.toBeInTheDocument();
    });

    describe('항목 스위치', () => {
        it('끄면 바로 그 항목을 지우는 요청을 보내고(저장 버튼 없음) 꺼진 스위치로 남기며 토스트로 알린다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'ok' });
            show();

            await user.click(topicSwitch(AAPL_LABEL));

            expect(actions.remove).toHaveBeenCalledWith(AAPL, undefined);
            expect(
                await screen.findByText(
                    koMessage('features.mail-alert.turnedOff')
                )
            ).toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).not.toBeChecked();
            expect(topicSwitch(HUB_LABEL)).toBeChecked();
            expect(
                screen.queryByRole('button', { name: /저장/ })
            ).not.toBeInTheDocument();
        });

        it('꺼 둔 항목을 다시 켜면 코드 없이 더하는 요청을 보내고 켜진다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'ok' });
            actions.add.mockResolvedValue({
                status: 'subscribed',
                maskedEmail: 'g***@example.com',
            });
            show();
            await user.click(topicSwitch(AAPL_LABEL));
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));

            await user.click(topicSwitch(AAPL_LABEL));

            expect(actions.add).toHaveBeenCalledWith(AAPL);
            expect(
                await screen.findByText(
                    koMessage('features.mail-alert.turnedOn')
                )
            ).toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).toBeChecked();
        });

        it('끄기가 실패하면 스위치를 되돌리고 이유를 알린다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'unavailable' });
            show();

            await user.click(topicSwitch(AAPL_LABEL));

            expect(
                await screen.findByText(/지금은 신청할 수 없어요/)
            ).toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).toBeChecked();
        });

        it('요청이 던져도 스위치를 되돌리고 알린다', async () => {
            const user = userEvent.setup();
            actions.remove.mockRejectedValue(new Error('network'));
            show();

            await user.click(topicSwitch(AAPL_LABEL));

            expect(
                await screen.findByText(/지금은 신청할 수 없어요/)
            ).toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).toBeChecked();
        });

        it('다시 켜기가 거절되면(항목 상한) 꺼진 채로 두고 이유를 알린다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'ok' });
            actions.add.mockResolvedValue({ status: 'limit_reached' });
            show();
            await user.click(topicSwitch(AAPL_LABEL));
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));

            await user.click(topicSwitch(AAPL_LABEL));

            expect(
                await screen.findByText(/받을 항목은 \d+개까지예요/)
            ).toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).not.toBeChecked();
        });

        it('이미 없는 항목(not_found)도 꺼진 것으로 두고 오류로 알리지 않는다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'not_found' });
            show();

            await user.click(topicSwitch(AAPL_LABEL));

            expect(
                await screen.findByText(
                    koMessage('features.mail-alert.turnedOff')
                )
            ).toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).not.toBeChecked();
            expect(screen.queryByText(/요청을 처리하지 못했어요/)).toBeNull();
        });

        it('저장이 가는 동안 그 스위치만 진행 중이고 다시 눌러도 요청이 겹치지 않는다', async () => {
            const user = userEvent.setup();
            const pending = Promise.withResolvers<{ status: 'ok' }>();
            actions.remove.mockReturnValue(pending.promise);
            show();

            await user.click(topicSwitch(AAPL_LABEL));
            await user.click(topicSwitch(AAPL_LABEL));

            expect(topicSwitch(AAPL_LABEL)).toHaveAttribute(
                'aria-busy',
                'true'
            );
            expect(topicSwitch(HUB_LABEL)).not.toHaveAttribute('aria-busy');
            expect(actions.remove).toHaveBeenCalledTimes(1);
            expect(actions.add).not.toHaveBeenCalled();
            pending.resolve({ status: 'ok' });
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));
        });
    });

    describe('메일 속 서명 링크로 열었을 때', () => {
        it('끄는 요청에 링크 값을 그대로 싣는다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'ok' });
            show({ link: LINK });

            await user.click(topicSwitch(AAPL_LABEL));

            expect(actions.remove).toHaveBeenCalledWith(AAPL, LINK);
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));
        });

        it('끈 항목을 다시 켜려 하면 서버를 부르지 않고 이유를 알린다(링크로는 끌 수만 있다)', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'ok' });
            show({ link: LINK });
            await user.click(topicSwitch(AAPL_LABEL));
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));

            await user.click(topicSwitch(AAPL_LABEL));

            expect(
                await screen.findByText(/메일 속 링크로는 끌 수만 있어요/)
            ).toBeInTheDocument();
            expect(actions.add).not.toHaveBeenCalled();
            expect(topicSwitch(AAPL_LABEL)).not.toBeChecked();
        });
    });

    describe('마지막 받을 것을 껐을 때(서버가 구독자를 지움)', () => {
        it('비회원은 다시 켤 수 없으므로 완료 문구만 남는다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'subscriber_removed' });
            show({ topics: [TOPICS[0] as (typeof TOPICS)[number]] });

            await user.click(topicSwitch(AAPL_LABEL));

            expect(await screen.findByText(ALL_STOPPED)).toHaveAttribute(
                'role',
                'status'
            );
            expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        });

        it('회원은 스위치가 꺼진 화면에 그대로 머물고 다시 켤 수 있다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'subscriber_removed' });
            actions.add.mockResolvedValue({
                status: 'subscribed',
                maskedEmail: 'm***@example.com',
            });
            show({
                topics: [TOPICS[0] as (typeof TOPICS)[number]],
                includePortfolio: false,
            });

            await user.click(topicSwitch(AAPL_LABEL));
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));

            expect(screen.queryByText(ALL_STOPPED)).not.toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).not.toBeChecked();
            await user.click(topicSwitch(AAPL_LABEL));
            expect(
                await screen.findByText(
                    koMessage('features.mail-alert.turnedOn')
                )
            ).toBeInTheDocument();
            expect(topicSwitch(AAPL_LABEL)).toBeChecked();
        });
    });

    describe('보유종목과 관심종목 전체 스위치(회원)', () => {
        it('현재 값으로 보이고, 바꾸면 바로 서버에 보내 토스트로 알린다', async () => {
            const user = userEvent.setup();
            actions.portfolio.mockResolvedValue({ status: 'ok' });
            show({ includePortfolio: false });
            const toggle = screen.getByRole('switch', {
                name: PORTFOLIO_LABEL,
            });
            expect(toggle).not.toBeChecked();

            await user.click(toggle);

            expect(actions.portfolio).toHaveBeenCalledWith(true);
            expect(
                await screen.findByText(
                    koMessage('features.mail-alert.turnedOn')
                )
            ).toBeInTheDocument();
            expect(toggle).toBeChecked();
        });

        it('받는 항목이 하나도 없는 회원에게도 보인다(여기서 켤 수 있다)', () => {
            show({ topics: [], includePortfolio: false });

            expect(
                screen.getByRole('switch', { name: PORTFOLIO_LABEL })
            ).not.toBeChecked();
            expect(screen.getByText(/켜 둔 알림이 없어요/)).toBeInTheDocument();
        });

        it('끄면서 받을 것이 없어져 구독자가 지워져도 회원은 꺼진 스위치로 남는다', async () => {
            const user = userEvent.setup();
            actions.portfolio.mockResolvedValue({
                status: 'subscriber_removed',
            });
            show({ topics: [], includePortfolio: true });

            await user.click(
                screen.getByRole('switch', { name: PORTFOLIO_LABEL })
            );

            expect(
                await screen.findByText(
                    koMessage('features.mail-alert.turnedOff')
                )
            ).toBeInTheDocument();
            expect(
                screen.getByRole('switch', { name: PORTFOLIO_LABEL })
            ).not.toBeChecked();
            expect(screen.queryByText(ALL_STOPPED)).not.toBeInTheDocument();
        });

        it('변경이 실패하면 값을 되돌리고 이유를 알린다', async () => {
            const user = userEvent.setup();
            actions.portfolio.mockResolvedValue({ status: 'unavailable' });
            show({ includePortfolio: true });

            await user.click(
                screen.getByRole('switch', { name: PORTFOLIO_LABEL })
            );

            expect(
                await screen.findByText(/지금은 신청할 수 없어요/)
            ).toBeInTheDocument();
            expect(
                screen.getByRole('switch', { name: PORTFOLIO_LABEL })
            ).toBeChecked();
        });
    });

    describe('알림 모두 끄기', () => {
        it('한 번 더 묻고, 취소하면 아무것도 보내지 않는다', async () => {
            const user = userEvent.setup();
            show();

            await user.click(screen.getByRole('button', { name: STOP_ALL }));
            expect(screen.getByText(/정말 모두 끌까요/)).toBeInTheDocument();
            await user.click(screen.getByRole('button', { name: '취소' }));

            expect(actions.unsubscribe).not.toHaveBeenCalled();
            expect(
                screen.getByRole('button', { name: STOP_ALL })
            ).toBeInTheDocument();
        });

        it('확인하면 전체 해지를 보내고(링크 값 포함) 완료 문구를 보인다', async () => {
            const user = userEvent.setup();
            actions.unsubscribe.mockResolvedValue({
                status: 'subscriber_removed',
            });
            show({ link: LINK });

            await user.click(screen.getByRole('button', { name: STOP_ALL }));
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.stopAllYes'),
                })
            );

            expect(actions.unsubscribe).toHaveBeenCalledWith(LINK);
            expect(await screen.findByText(ALL_STOPPED)).toHaveAttribute(
                'role',
                'status'
            );
        });

        it('회원도 모두 끄면 완료 문구다', async () => {
            const user = userEvent.setup();
            actions.unsubscribe.mockResolvedValue({
                status: 'subscriber_removed',
            });
            show({ includePortfolio: true });

            await user.click(screen.getByRole('button', { name: STOP_ALL }));
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.stopAllYes'),
                })
            );

            expect(await screen.findByText(ALL_STOPPED)).toHaveAttribute(
                'role',
                'status'
            );
        });

        it('실패하면 문구를 알리고 목록은 남는다', async () => {
            const user = userEvent.setup();
            actions.unsubscribe.mockResolvedValue({ status: 'unavailable' });
            show();

            await user.click(screen.getByRole('button', { name: STOP_ALL }));
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.stopAllYes'),
                })
            );

            expect(
                await screen.findByText(/지금은 신청할 수 없어요/)
            ).toBeInTheDocument();
            expect(screen.getAllByRole('switch')).toHaveLength(7);
        });

        it('버튼 자리는 메일 속 #unsubscribe 링크가 가리키는 id를 가진다', () => {
            const { container } = show();

            expect(
                within(
                    container.querySelector('#unsubscribe') as HTMLElement
                ).getByRole('button', { name: STOP_ALL })
            ).toBeInTheDocument();
        });

        it('켜진 항목이 없어도 구독자 행이 남아 있으면(서버가 행을 지우지 않음) 버튼과 #unsubscribe 자리가 남는다', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'ok' });
            const { container } = show({
                topics: [TOPICS[0] as (typeof TOPICS)[number]],
                includePortfolio: false,
            });

            await user.click(topicSwitch(AAPL_LABEL));
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));

            expect(
                screen.getByRole('button', { name: STOP_ALL })
            ).toBeInTheDocument();
            expect(container.querySelector('#unsubscribe')).not.toBeNull();
        });

        it('회원이 마지막 것을 꺼 서버가 구독자 행을 지우면 버튼을 거둔다(지울 신청 정보가 없다)', async () => {
            const user = userEvent.setup();
            actions.remove.mockResolvedValue({ status: 'subscriber_removed' });
            show({
                topics: [TOPICS[0] as (typeof TOPICS)[number]],
                includePortfolio: false,
            });
            expect(
                screen.getByRole('button', { name: STOP_ALL })
            ).toBeInTheDocument();

            await user.click(topicSwitch(AAPL_LABEL));
            await screen.findByText(koMessage('features.mail-alert.turnedOff'));

            expect(
                screen.queryByRole('button', { name: STOP_ALL })
            ).not.toBeInTheDocument();
        });

        it('알린 가격대 알림만 남은 비회원(수신거부 링크로 옴)도 #unsubscribe 자리에서 모두 끌 수 있다', async () => {
            const user = userEvent.setup();
            actions.unsubscribe.mockResolvedValue({
                status: 'subscriber_removed',
            });
            const { container } = show({
                topics: [],
                priceAlerts: [],
                firedPriceAlerts: FIRED_ALERTS,
                link: LINK,
            });

            const anchor = container.querySelector(
                '#unsubscribe'
            ) as HTMLElement | null;
            expect(anchor).not.toBeNull();
            await user.click(
                within(anchor as HTMLElement).getByRole('button', {
                    name: STOP_ALL,
                })
            );
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.stopAllYes'),
                })
            );

            expect(actions.unsubscribe).toHaveBeenCalledWith(LINK);
            expect(await screen.findByText(ALL_STOPPED)).toBeInTheDocument();
        });
    });

    it('구독자 행이 없는 회원 화면은 안내만 보이고 모두 끄기가 없다', () => {
        show({ topics: [], hasSubscriber: false });

        expect(screen.getByText(/켜 둔 알림이 없어요/)).toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: STOP_ALL })
        ).not.toBeInTheDocument();
    });

    describe('가격대 알림', () => {
        it('진행 중인 알림은 문장과 설명 줄, 지우기 버튼을 보이고 알린 알림은 따로 나열한다', () => {
            show({ priceAlerts: PRICE_ALERTS, firedPriceAlerts: FIRED_ALERTS });

            expect(
                screen.getByRole('heading', { name: '가격대 알림' })
            ).toBeInTheDocument();
            expect(
                screen.getByText(PRICE_ALERTS[0]?.label ?? '')
            ).toBeInTheDocument();
            const first = screen
                .getByText(PRICE_ALERTS[0]?.label ?? '')
                .closest('li') as HTMLElement;
            PRICE_ALERTS[0]?.lines.forEach(line =>
                expect(within(first).getByText(line.text)).toBeInTheDocument()
            );
            expect(
                screen.getByRole('heading', {
                    name: koMessage(
                        'features.mail-alert.priceAlertsFiredHeading'
                    ),
                })
            ).toBeInTheDocument();
            expect(
                screen.getByText(FIRED_ALERTS[0]?.text ?? '')
            ).toBeInTheDocument();
            expect(
                screen.getAllByRole('button', { name: /^가격대 알림 지우기: / })
            ).toHaveLength(2);
        });

        it('알림이 없으면 알림 구역을 그리지 않는다', () => {
            show();

            expect(
                screen.queryByRole('heading', { name: '가격대 알림' })
            ).not.toBeInTheDocument();
            expect(
                screen.queryByRole('heading', {
                    name: koMessage(
                        'features.mail-alert.priceAlertsFiredHeading'
                    ),
                })
            ).not.toBeInTheDocument();
        });

        it('항목이 없고 알림만 있으면 "켜 둔 알림이 없어요"라고 하지 않고, 모두 끄기는 남는다', () => {
            show({ topics: [], priceAlerts: PRICE_ALERTS });

            expect(
                screen.queryByText(/켜 둔 알림이 없어요/)
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: STOP_ALL })
            ).toBeInTheDocument();
        });

        it('지우기를 누르면 그 알림 id와 링크 값을 보내고, 그 알림만 목록에서 빠진다', async () => {
            const user = userEvent.setup();
            actions.cancelAlert.mockResolvedValue({ status: 'ok' });
            show({ priceAlerts: PRICE_ALERTS, link: LINK });

            await user.click(
                screen.getByRole('button', {
                    name: `가격대 알림 지우기: ${PRICE_ALERTS[0]?.label}`,
                })
            );

            expect(actions.cancelAlert).toHaveBeenCalledWith(ALERT_ID, LINK);
            await screen.findByText(PRICE_ALERTS[1]?.label ?? '');
            expect(
                screen.queryByText(PRICE_ALERTS[0]?.label ?? '')
            ).not.toBeInTheDocument();
        });

        it('이미 없는 알림(not_found)도 화면에서 빼고 오류로 알리지 않는다', async () => {
            const user = userEvent.setup();
            actions.cancelAlert.mockResolvedValue({ status: 'not_found' });
            show({ priceAlerts: PRICE_ALERTS });

            await user.click(
                screen.getByRole('button', {
                    name: `가격대 알림 지우기: ${PRICE_ALERTS[0]?.label}`,
                })
            );

            await screen.findByText(PRICE_ALERTS[1]?.label ?? '');
            expect(
                screen.queryByText(PRICE_ALERTS[0]?.label ?? '')
            ).not.toBeInTheDocument();
            expect(screen.queryByText(/지금은 신청할 수 없어요/)).toBeNull();
        });

        it('지우기가 실패하면 문구를 알리고 알림은 남는다', async () => {
            const user = userEvent.setup();
            actions.cancelAlert.mockResolvedValue({ status: 'unavailable' });
            show({ priceAlerts: PRICE_ALERTS });

            await user.click(
                screen.getByRole('button', {
                    name: `가격대 알림 지우기: ${PRICE_ALERTS[0]?.label}`,
                })
            );

            expect(
                await screen.findByText(/지금은 신청할 수 없어요/)
            ).toBeInTheDocument();
            expect(
                screen.getByText(PRICE_ALERTS[0]?.label ?? '')
            ).toBeInTheDocument();
        });

        it('받을 것이 없어져 구독자가 지워지면 비회원은 완료 문구만 남는다', async () => {
            const user = userEvent.setup();
            actions.cancelAlert.mockResolvedValue({
                status: 'subscriber_removed',
            });
            show({
                topics: [],
                priceAlerts: [PRICE_ALERTS[0] as (typeof PRICE_ALERTS)[number]],
            });

            await user.click(
                screen.getByRole('button', {
                    name: `가격대 알림 지우기: ${PRICE_ALERTS[0]?.label}`,
                })
            );

            expect(await screen.findByText(ALL_STOPPED)).toBeInTheDocument();
            expect(
                screen.queryByText(PRICE_ALERTS[0]?.label ?? '')
            ).not.toBeInTheDocument();
        });
    });
});

describe('MailAlertManage 종목 알림 세부 선택', () => {
    const NARROW: MailAlertTopic = {
        kind: 'symbol',
        symbol: 'AAPL',
        categories: ['trend', 'bearish'],
    };
    const ZONES: MailAlertTopic = {
        kind: 'symbol_fear_greed',
        symbol: 'AAPL',
        zones: ['FEAR', 'EXTREME_FEAR'],
    };
    const FG_LABEL = '애플 (AAPL) 공포 탐욕';
    const categorySwitch = (name: string) =>
        screen.getByRole('switch', { name });

    it('저장된 범주만 켜진 모양으로 접힌 칸 안에 보이고, 접는 요약이 있다', () => {
        show({ topics: [{ topic: NARROW, label: AAPL_LABEL }] });

        expect(
            screen.getByText(koMessage('features.mail-alert.optionsSummary'))
        ).toBeInTheDocument();
        expect(categorySwitch('추세가 바뀔 때')).toBeChecked();
        expect(categorySwitch('지지선이나 저항선을 넘을 때')).not.toBeChecked();
        expect(categorySwitch('매도 신호가 나올 때')).toBeChecked();
        expect(categorySwitch('매수 신호가 나올 때')).not.toBeChecked();
    });

    it('범주를 켜면 그 범주 하나를 켜는 요청을 보낸다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        show({ topics: [{ topic: NARROW, label: AAPL_LABEL }] });

        await user.click(categorySwitch('매수 신호가 나올 때'));

        expect(actions.option).toHaveBeenCalledWith(
            { symbol: 'AAPL', part: 'signals', value: 'bullish', on: true },
            undefined
        );
        expect(
            await screen.findByText(koMessage('features.mail-alert.turnedOn'))
        ).toBeInTheDocument();
        expect(categorySwitch('매수 신호가 나올 때')).toBeChecked();
    });

    it('저장이 실패하면 범주를 되돌리고 이유를 알린다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'limit_reached' });
        show({ topics: [{ topic: NARROW, label: AAPL_LABEL }] });

        await user.click(categorySwitch('매수 신호가 나올 때'));

        expect(
            await screen.findByText(/받을 항목은 \d+개까지예요/)
        ).toBeInTheDocument();
        expect(categorySwitch('매수 신호가 나올 때')).not.toBeChecked();
    });

    it('범주를 모두 끄면 항목 스위치도 꺼진 모양이 되고 접힌 칸이 사라진다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        show({
            topics: [
                {
                    topic: {
                        kind: 'symbol',
                        symbol: 'AAPL',
                        categories: ['trend'],
                    },
                    label: AAPL_LABEL,
                },
            ],
        });

        await user.click(categorySwitch('추세가 바뀔 때'));

        await waitFor(() => expect(topicSwitch(AAPL_LABEL)).not.toBeChecked());
        expect(
            screen.queryByText(koMessage('features.mail-alert.optionsSummary'))
        ).not.toBeInTheDocument();
    });

    it('메일 속 링크로는 범주를 끌 수만 있고, 켜려 하면 서버를 부르지 않고 알린다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        show({
            topics: [{ topic: NARROW, label: AAPL_LABEL }],
            link: LINK,
        });

        await user.click(categorySwitch('매수 신호가 나올 때'));
        expect(actions.option).not.toHaveBeenCalled();
        expect(
            await screen.findByText(
                koMessage('features.mail-alert.linkOffOnly')
            )
        ).toBeInTheDocument();

        await user.click(categorySwitch('추세가 바뀔 때'));
        expect(actions.option).toHaveBeenCalledWith(
            { symbol: 'AAPL', part: 'signals', value: 'trend', on: false },
            LINK
        );
    });

    it('공포 탐욕 항목은 저장된 구간이 고른 칩으로 보이고, 칩을 누르면 그 구간 하나를 켠다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        show({ topics: [{ topic: ZONES, label: FG_LABEL }] });

        expect(screen.getByRole('button', { name: '공포' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );
        expect(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeGreed'),
            })
        ).toHaveAttribute('aria-pressed', 'false');

        await user.click(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeGreed'),
            })
        );

        expect(actions.option).toHaveBeenCalledWith(
            {
                symbol: 'AAPL',
                part: 'fearGreed',
                value: 'EXTREME_GREED',
                on: true,
            },
            undefined
        );
        await waitFor(() =>
            expect(
                screen.getByRole('button', {
                    name: koMessage('features.mail-alert.zoneExtremeGreed'),
                })
            ).toHaveAttribute('aria-pressed', 'true')
        );
    });

    it('꺼 두었다가 다시 켠 종목 항목은 기본 선택(모든 범주)으로 돌아온다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'ok' });
        actions.add.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'g***@example.com',
        });
        show({ topics: [{ topic: NARROW, label: AAPL_LABEL }] });

        await user.click(topicSwitch(AAPL_LABEL));
        await screen.findByText(koMessage('features.mail-alert.turnedOff'));
        await user.click(topicSwitch(AAPL_LABEL));

        await waitFor(() => expect(topicSwitch(AAPL_LABEL)).toBeChecked());
        expect(categorySwitch('매수 신호가 나올 때')).toBeChecked();
        expect(categorySwitch('지지선이나 저항선을 넘을 때')).toBeChecked();
    });
});

describe('MailAlertManage 종목 알림 세부 선택의 줄 동작', () => {
    const NARROW: MailAlertTopic = {
        kind: 'symbol',
        symbol: 'AAPL',
        categories: ['trend'],
    };
    const ZONES: MailAlertTopic = {
        kind: 'symbol_fear_greed',
        symbol: 'AAPL',
        zones: ['FEAR'],
    };
    const FG_LABEL = '애플 (AAPL) 공포 탐욕';

    it('종목 항목이 아닌 줄(신호별 새 종목)에는 받을 알림 칸이 없다', () => {
        show({ topics: [{ topic: HUB, label: HUB_LABEL }] });

        expect(
            screen.queryByText(koMessage('features.mail-alert.optionsSummary'))
        ).not.toBeInTheDocument();
    });

    it('세부 선택 상태는 세부 선택이 있는 줄만 쥔다(신호 허브, 시장 글 줄은 훅을 부르지 않는다)', () => {
        show({
            topics: [
                { topic: HUB, label: HUB_LABEL },
                {
                    topic: { kind: 'market_wrap', market: 'us' },
                    label: '시장 마감 요약',
                },
            ],
        });

        expect(actions.selection).not.toHaveBeenCalled();
    });

    it('시장 공포 탐욕 줄의 구간 칩은 그 시장의 구간을 바꾸는 요청을 보낸다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        show({
            topics: [
                {
                    topic: { kind: 'fear_greed', market: 'kr' },
                    label: '한국 공포 탐욕',
                },
            ],
        });

        await user.click(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.zoneNeutral'),
            })
        );

        expect(actions.option).toHaveBeenCalledWith(
            { market: 'kr', part: 'fearGreed', value: 'NEUTRAL', on: true },
            undefined
        );
    });

    it('시장 공포 탐욕 줄은 자기 항목으로 훅을 부른다(시장마다 구간을 고른다)', () => {
        const market = { kind: 'fear_greed', market: 'us' } as const;
        show({ topics: [{ topic: market, label: '시장 공포 탐욕' }] });

        expect(actions.selection).toHaveBeenCalledWith(
            expect.objectContaining({ topic: market })
        );
    });

    it('종목 항목 줄은 자기 항목으로 훅을 부른다', () => {
        show({ topics: [{ topic: ZONES, label: FG_LABEL }] });

        expect(actions.selection).toHaveBeenCalledWith(
            expect.objectContaining({ topic: ZONES })
        );
    });

    it('마지막 하나 남은 구간 칩을 누르면 고른 채로 두고 스위치를 끄라고 알린다', async () => {
        const user = userEvent.setup();
        show({ topics: [{ topic: ZONES, label: FG_LABEL }] });

        const chip = screen.getByRole('button', { name: '공포' });
        await user.click(chip);

        expect(
            await screen.findByText(
                koMessage('features.mail-alert.zoneKeepOne')
            )
        ).toBeInTheDocument();
        expect(chip).toHaveAttribute('aria-pressed', 'true');
        expect(chip).toHaveAttribute('aria-disabled', 'false');
        expect(actions.option).not.toHaveBeenCalled();
    });

    it('끄기가 실패해 되돌려도 고른 범주는 그대로다(기본으로 되돌리지 않는다)', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'unavailable' });
        show({ topics: [{ topic: NARROW, label: AAPL_LABEL }] });

        await user.click(topicSwitch(AAPL_LABEL));
        await screen.findByText(/지금은 신청할 수 없어요/);

        expect(topicSwitch(AAPL_LABEL)).toBeChecked();
        expect(
            screen.getByRole('switch', { name: '추세가 바뀔 때' })
        ).toBeChecked();
        expect(
            screen.getByRole('switch', { name: '매도 신호가 나올 때' })
        ).not.toBeChecked();
    });

    it('꺼 두었다가 다시 켠 공포 탐욕 항목은 극단 구간 기본으로 돌아온다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'ok' });
        actions.add.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'g***@example.com',
        });
        show({ topics: [{ topic: ZONES, label: FG_LABEL }] });
        expect(screen.getByRole('button', { name: '공포' })).toHaveAttribute(
            'aria-pressed',
            'true'
        );

        await user.click(topicSwitch(FG_LABEL));
        await screen.findByText(koMessage('features.mail-alert.turnedOff'));
        await user.click(topicSwitch(FG_LABEL));

        await waitFor(() => expect(topicSwitch(FG_LABEL)).toBeChecked());
        expect(screen.getByRole('button', { name: '공포' })).toHaveAttribute(
            'aria-pressed',
            'false'
        );
        expect(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeFear'),
            })
        ).toHaveAttribute('aria-pressed', 'true');
    });
});
