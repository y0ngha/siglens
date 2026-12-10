const actions = vi.hoisted(() => ({
    state: vi.fn(),
    request: vi.fn(),
    confirm: vi.fn(),
    add: vi.fn(),
    remove: vi.fn(),
}));
vi.mock('@/entities/mail-alert/actions/getSymbolMailAlertStateAction', () => ({
    getSymbolMailAlertStateAction: actions.state,
}));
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

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
    SymbolMailAlertKind,
    SymbolMailAlertState,
} from '@/entities/mail-alert/model';
import {
    getGuestAlertKnown,
    setGuestAlertKnown,
} from '@/features/mail-alert/lib/guestAlertIdentity';
import { SymbolAlertPanel } from '@/features/mail-alert/ui/SymbolAlertPanel';
import { BUTTON_GHOST } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { createQueryWrapper } from './support';

const SIGNALS = '추세나 주요 신호가 바뀌면';
const FEAR_GREED = '공포 탐욕 지수가 극단 구간에 들어서면';
const SIGNALS_TOPIC = { kind: 'symbol', symbol: 'AAPL' };
const FEAR_GREED_TOPIC = { kind: 'symbol_fear_greed', symbol: 'AAPL' };

function ready(
    overrides: Partial<Extract<SymbolMailAlertState, { status: 'ready' }>> = {}
): SymbolMailAlertState {
    return {
        status: 'ready',
        owner: 'member',
        maskedEmail: 'm***@example.com',
        signals: false,
        portfolio: false,
        fearGreed: false,
        ...overrides,
    };
}

function open(
    state: SymbolMailAlertState,
    entry: SymbolMailAlertKind = 'signals',
    onClose: () => void = vi.fn()
) {
    actions.state.mockResolvedValue(state);
    return render(
        <SymbolAlertPanel
            symbol="AAPL"
            name="애플"
            entry={entry}
            onClose={onClose}
        />,
        { wrapper: createQueryWrapper() }
    );
}

const switchOf = (name: string) => screen.findByRole('switch', { name });
/** 패널의 상태 줄(늘 렌더된다) — 불러오는 중, 켰어요·껐어요, 실패 이유가 여기에 온다. */
const statusLine = () => within(screen.getByRole('dialog')).getByRole('status');

beforeEach(() => {
    vi.clearAllMocks();
    setGuestAlertKnown(false);
});

describe('SymbolAlertPanel 코드 없이 켜고 끌 수 있을 때(ready)', () => {
    it('종목 이름이 든 제목, 두 스위치, 받는 주소, 회원의 메일 설정 링크를 보인다', async () => {
        open(ready({ signals: true }));

        expect(
            await screen.findByRole('dialog', { name: '애플 알림' })
        ).toBeInTheDocument();
        expect(await switchOf(SIGNALS)).toBeChecked();
        expect(await switchOf(FEAR_GREED)).not.toBeChecked();
        expect(
            screen.getByText(
                '아침에 한 통 보내 드려요. 받는 주소: m***@example.com'
            )
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /메일 설정/ })).toHaveAttribute(
            'href',
            '/email-report'
        );
        expect(actions.state).toHaveBeenCalledWith('AAPL');
        // 보유·관심종목 함께 받기는 이 패널에 없다(메일 설정에만 있다).
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('비회원의 설정 링크는 알림만 있는 설정 화면으로 간다', async () => {
        open(ready({ owner: 'guest', maskedEmail: 'g***@example.com' }));

        await switchOf(SIGNALS);
        expect(screen.getByRole('link', { name: /메일 설정/ })).toHaveAttribute(
            'href',
            '/email-report/alerts'
        );
    });

    it('열리는 동안에는 상태 줄이 불러오는 중을 알린다', async () => {
        actions.state.mockReturnValue(new Promise(() => {}));
        render(
            <SymbolAlertPanel
                symbol="AAPL"
                name="애플"
                entry="signals"
                onClose={vi.fn()}
            />,
            { wrapper: createQueryWrapper() }
        );

        expect(
            await screen.findByText(koMessage('features.mail-alert.loading'))
        ).toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });

    it.each([
        ['추세·신호', SIGNALS, SIGNALS_TOPIC, { signals: true }],
        ['공포 탐욕', FEAR_GREED, FEAR_GREED_TOPIC, { fearGreed: true }],
    ])(
        '%s 스위치를 켜면 그 항목을 더하는 요청을 바로 보내고 상태 줄에 알린다',
        async (_, label, topic, saved) => {
            const user = userEvent.setup();
            actions.add.mockResolvedValue({
                status: 'subscribed',
                maskedEmail: 'm***@example.com',
            });
            open(ready());
            await switchOf(label);
            // 저장 뒤 다시 읽는 서버 상태.
            actions.state.mockResolvedValue(ready(saved));

            await user.click(await switchOf(label));

            expect(actions.add).toHaveBeenCalledWith(topic);
            await waitFor(() =>
                expect(statusLine()).toHaveTextContent(
                    koMessage('features.mail-alert.turnedOn')
                )
            );
            expect(await switchOf(label)).toBeChecked();
        }
    );

    it('켜진 스위치를 끄면 그 항목을 지우는 요청을 보낸다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'ok' });
        open(ready({ signals: true, fearGreed: true }));
        await switchOf(FEAR_GREED);
        actions.state.mockResolvedValue(ready({ signals: true }));

        await user.click(await switchOf(FEAR_GREED));

        expect(actions.remove).toHaveBeenCalledWith(
            FEAR_GREED_TOPIC,
            undefined
        );
        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.turnedOff')
            )
        );
        expect(await switchOf(FEAR_GREED)).not.toBeChecked();
        expect(await switchOf(SIGNALS)).toBeChecked();
    });

    it('저장 뒤에는 서버 값으로 다시 맞춘다', async () => {
        const user = userEvent.setup();
        actions.add.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'm***@example.com',
        });
        open(ready());
        await switchOf(SIGNALS);
        // 다른 탭에서 공포 탐욕도 켰다 — 다시 읽으면 함께 켜져 있다.
        actions.state.mockResolvedValue(
            ready({ signals: true, fearGreed: true })
        );

        await user.click(await switchOf(SIGNALS));

        await waitFor(async () =>
            expect(await switchOf(FEAR_GREED)).toBeChecked()
        );
    });

    it('두 스위치를 잇달아 켜면 먼저 끝난 저장이 다시 읽지 않아, 아직 저장 중인 스위치가 옛 값으로 튀지 않는다', async () => {
        const user = userEvent.setup();
        const signalsSave = Promise.withResolvers<{
            status: 'subscribed';
            maskedEmail: string;
        }>();
        const fearGreedSave = Promise.withResolvers<{
            status: 'subscribed';
            maskedEmail: string;
        }>();
        actions.add.mockImplementation((topic: { kind: string }) =>
            topic.kind === 'symbol'
                ? signalsSave.promise
                : fearGreedSave.promise
        );
        open(ready());
        await switchOf(SIGNALS);
        const readsBefore = actions.state.mock.calls.length;
        // 서버는 아직 추세·신호만 저장된 상태다 — 지금 다시 읽으면 공포 탐욕이 꺼진 값이 온다.
        actions.state.mockResolvedValue(ready({ signals: true }));

        await user.click(await switchOf(SIGNALS));
        await user.click(await switchOf(FEAR_GREED));
        signalsSave.resolve({
            status: 'subscribed',
            maskedEmail: 'm***@example.com',
        });
        await waitFor(async () =>
            expect(await switchOf(SIGNALS)).not.toHaveAttribute('aria-busy')
        );

        expect(actions.state.mock.calls.length).toBe(readsBefore);
        expect(await switchOf(FEAR_GREED)).toBeChecked();

        actions.state.mockResolvedValue(
            ready({ signals: true, fearGreed: true })
        );
        fearGreedSave.resolve({
            status: 'subscribed',
            maskedEmail: 'm***@example.com',
        });
        // 마지막으로 끝난 저장이 서버 값으로 한 번 맞춘다.
        await waitFor(() =>
            expect(actions.state.mock.calls.length).toBe(readsBefore + 1)
        );
        expect(await switchOf(SIGNALS)).toBeChecked();
        expect(await switchOf(FEAR_GREED)).toBeChecked();
    });

    it('한 스위치의 저장이 실패하면 그 스위치만 되돌리고, 저장 중인 다른 스위치의 값은 그대로 둔다', async () => {
        const user = userEvent.setup();
        const fearGreedSave = Promise.withResolvers<{
            status: 'subscribed';
            maskedEmail: string;
        }>();
        actions.add.mockImplementation((topic: { kind: string }) =>
            topic.kind === 'symbol'
                ? Promise.resolve({ status: 'limit_reached' })
                : fearGreedSave.promise
        );
        open(ready());

        await user.click(await switchOf(FEAR_GREED));
        await user.click(await switchOf(SIGNALS));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(/받을 항목은 \d+개까지예요/)
        );
        expect(await switchOf(SIGNALS)).not.toBeChecked();
        expect(await switchOf(FEAR_GREED)).toBeChecked();
        fearGreedSave.resolve({
            status: 'subscribed',
            maskedEmail: 'm***@example.com',
        });
    });

    it('켜기가 거절되면 스위치를 되돌리고 이유를 상태 줄에 알린다', async () => {
        const user = userEvent.setup();
        actions.add.mockResolvedValue({ status: 'limit_reached' });
        open(ready());

        await user.click(await switchOf(SIGNALS));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(/받을 항목은 \d+개까지예요/)
        );
        expect(await switchOf(SIGNALS)).not.toBeChecked();
    });

    it('요청이 던져도 스위치를 되돌리고 알린다', async () => {
        const user = userEvent.setup();
        actions.remove.mockRejectedValue(new Error('network'));
        open(ready({ signals: true }));

        await user.click(await switchOf(SIGNALS));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(/지금은 신청할 수 없어요/)
        );
        expect(await switchOf(SIGNALS)).toBeChecked();
    });

    it('저장이 가는 동안 그 스위치만 진행 중이고 다시 눌러도 요청이 겹치지 않는다', async () => {
        const user = userEvent.setup();
        const pending = Promise.withResolvers<{ status: 'needs_code' }>();
        actions.add.mockReturnValue(pending.promise);
        open(ready());

        await user.click(await switchOf(SIGNALS));
        await waitFor(async () =>
            expect(await switchOf(SIGNALS)).toHaveAttribute('aria-busy', 'true')
        );
        await user.click(await switchOf(SIGNALS));

        expect(actions.add).toHaveBeenCalledTimes(1);
        expect(await switchOf(FEAR_GREED)).not.toHaveAttribute('aria-busy');
        pending.resolve({ status: 'needs_code' });
        await waitFor(async () =>
            expect(await switchOf(SIGNALS)).not.toHaveAttribute('aria-busy')
        );
    });

    describe('아무 알림도 켜지 않은 사람에게', () => {
        const isSuggested = async (label: string): Promise<boolean> =>
            (await switchOf(label))
                .closest('li')
                ?.classList.contains('border-primary-500') ?? false;

        it('헤더 버튼으로 열면 추세·신호 줄을 다음에 할 일로 강조한다', async () => {
            open(ready(), 'signals');

            expect(await isSuggested(SIGNALS)).toBe(true);
            expect(await isSuggested(FEAR_GREED)).toBe(false);
        });

        it('공포 탐욕 탭의 카드로 열면 공포 탐욕 줄을 강조한다', async () => {
            open(ready(), 'fearGreed');

            expect(await isSuggested(FEAR_GREED)).toBe(true);
            expect(await isSuggested(SIGNALS)).toBe(false);
        });

        it('하나라도 켜져 있으면 강조하지 않는다', async () => {
            open(ready({ fearGreed: true }), 'signals');

            expect(await isSuggested(SIGNALS)).toBe(false);
            expect(await isSuggested(FEAR_GREED)).toBe(false);
        });
    });

    it('비회원이 마지막 항목을 끄면 신청 정보가 지워졌다는 문구만 남고, 다음 조회부터 다시 묻지 않는다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'subscriber_removed' });
        open(ready({ owner: 'guest', signals: true }));
        await switchOf(SIGNALS);
        expect(getGuestAlertKnown()).toBe(true);

        await user.click(await switchOf(SIGNALS));

        expect(
            await screen.findByText(/알림을 모두 껐어요/)
        ).toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('이메일')).not.toBeInTheDocument();
        expect(getGuestAlertKnown()).toBe(false);
    });

    it('회원이 마지막 항목을 꺼도 스위치 화면에 머문다(계정 주소로 다시 켤 수 있다)', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'subscriber_removed' });
        open(ready({ signals: true }));
        await switchOf(SIGNALS);
        actions.state.mockResolvedValue(ready());

        await user.click(await switchOf(SIGNALS));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.turnedOff')
            )
        );
        expect(await switchOf(SIGNALS)).not.toBeChecked();
        expect(screen.queryByText(/알림을 모두 껐어요/)).toBeNull();
    });
});

describe('SymbolAlertPanel 처음인 비회원(new)', () => {
    /** 이 액션이 받은 폼 값 — 호출 순서가 아니라 필드 이름으로 읽는다. */
    function formValues(
        mock: ReturnType<typeof vi.fn>
    ): Record<string, string> {
        const data = mock.mock.calls
            .map(call => call[1])
            .find((arg): arg is FormData => arg instanceof FormData);
        return Object.fromEntries(
            [...(data?.entries() ?? [])].map(([key, value]) => [
                key,
                String(value),
            ])
        );
    }

    it.each([
        ['signals', '추세나 주요 신호가 바뀌면 아침에 메일로 알려 드려요.'],
        [
            'fearGreed',
            '공포 탐욕 지수가 극단 구간에 들어서면 아침에 메일로 알려 드려요.',
        ],
    ] as const)(
        '%s 자리로 열면 그 알림의 안내와 주소 칸부터 보이고 스위치는 아직 없다',
        async (entry, intro) => {
            open({ status: 'new', accountEmail: null }, entry);

            expect(await screen.findByText(intro)).toBeInTheDocument();
            expect(screen.getByLabelText('이메일')).toHaveAttribute(
                'type',
                'email'
            );
            expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        }
    );

    it('주소 → 코드를 거치면 같은 패널의 스위치 화면으로 오고, 들어온 자리의 스위치가 켜져 있다', async () => {
        const user = userEvent.setup();
        actions.request.mockResolvedValue({
            status: 'code_sent',
            email: 'guest@example.com',
        });
        actions.confirm.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'g***@example.com',
        });
        open({ status: 'new', accountEmail: null }, 'fearGreed');
        await user.type(
            await screen.findByLabelText('이메일'),
            'guest@example.com'
        );
        await user.click(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.sendCode'),
            })
        );
        // 코드 확인 뒤 다시 읽는 서버 상태: 이 주소는 방금 켠 공포 탐욕만 받는다.
        actions.state.mockResolvedValue(
            ready({
                owner: 'guest',
                maskedEmail: 'g***@example.com',
                fearGreed: true,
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

        expect(await switchOf(FEAR_GREED)).toBeChecked();
        expect(await switchOf(SIGNALS)).not.toBeChecked();
        expect(
            screen.getByText(
                '아침에 한 통 보내 드려요. 받는 주소: g***@example.com'
            )
        ).toBeInTheDocument();
        // 코드 확인이 들어온 자리의 항목(종목 공포 탐욕)을 함께 확정한다.
        expect(formValues(actions.confirm)).toEqual({
            email: 'guest@example.com',
            code: '482917',
            kind: 'symbol_fear_greed',
            symbol: 'AAPL',
        });
        // 신청 완료 화면(가입 제안)으로 가지 않고 스위치 화면으로 바로 온다.
        expect(screen.queryByText(/신청했어요/)).not.toBeInTheDocument();
        await waitFor(() => expect(getGuestAlertKnown()).toBe(true));
    });

    it('이메일 인증 전 회원은 계정 주소가 채워진 채 고정된다', async () => {
        open({ status: 'new', accountEmail: 'member@example.com' });

        const email = await screen.findByLabelText('이메일');
        expect(email).toHaveValue('member@example.com');
        expect(email).toHaveAttribute('readonly');
    });
});

describe('SymbolAlertPanel 닫기와 실패', () => {
    it('상태를 읽지 못하면 알림 문구만 보인다', async () => {
        open({ status: 'unavailable' });

        expect(await screen.findByRole('alert')).toHaveTextContent(
            /지금은 신청할 수 없어요/
        );
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    });

    it('닫기를 누르면 onClose가 불린다', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        open(ready(), 'signals', onClose);

        await user.click(await screen.findByRole('button', { name: '닫기' }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('닫기는 3순위라 고스트 버튼(경계 없음)이고 누를 높이가 44px이다(DESIGN.md#DS-20, #DS-23)', async () => {
        open(ready());

        const close = await screen.findByRole('button', { name: '닫기' });
        BUTTON_GHOST.split(' ').forEach(token =>
            expect(close).toHaveClass(token)
        );
        expect(close).not.toHaveClass('border');
        expect(close).toHaveClass('h-11');
    });
});
