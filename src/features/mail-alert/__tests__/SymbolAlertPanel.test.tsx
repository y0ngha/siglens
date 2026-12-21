const actions = vi.hoisted(() => ({
    state: vi.fn(),
    request: vi.fn(),
    confirm: vi.fn(),
    add: vi.fn(),
    remove: vi.fn(),
    option: vi.fn(),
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
vi.mock('@/entities/mail-alert/actions/setSymbolAlertOptionAction', () => ({
    setSymbolAlertOptionAction: actions.option,
}));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { BUTTON_GHOST } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { createQueryWrapper } from './support';

const TREND = '추세가 바뀔 때';
const LEVEL = '지지선이나 저항선을 넘을 때';
const BULLISH = '매수 신호가 나올 때';
const BEARISH = '매도 신호가 나올 때';
const FEAR_GREED = '공포 탐욕 구간에 들어설 때';
const ALL_CATEGORIES = [
    'trend',
    'level',
    'plan',
    'bullish',
    'bearish',
] as const;
const EXTREME_ZONES = ['EXTREME_FEAR', 'EXTREME_GREED'] as const;
const SIGNALS_ON = { signals: true, categories: ALL_CATEGORIES } as const;
const FEAR_GREED_ON = {
    fearGreed: true,
    fearGreedZones: EXTREME_ZONES,
} as const;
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
        categories: [],
        fearGreedZones: [],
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
    it('종목 이름이 든 제목, 범주 다섯과 공포 탐욕 스위치, 받는 주소, 회원의 메일과 알림 링크를 보인다', async () => {
        open(ready({ signals: true, categories: ['trend', 'bullish'] }));

        expect(
            await screen.findByRole('dialog', { name: '애플 알림' })
        ).toBeInTheDocument();
        expect(await switchOf(TREND)).toBeChecked();
        expect(await switchOf(LEVEL)).not.toBeChecked();
        expect(await switchOf(BULLISH)).toBeChecked();
        expect(await switchOf(BEARISH)).not.toBeChecked();
        expect(await switchOf(FEAR_GREED)).not.toBeChecked();
        expect(
            screen.getByText(
                '장마다 한 통씩 보내 드려요. 받는 주소: m***@example.com'
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: /메일과 알림/ })
        ).toHaveAttribute('href', '/email-report');
        expect(actions.state).toHaveBeenCalledWith('AAPL');
        // 보유·관심종목 함께 받기는 이 패널에 없다(메일 설정에만 있다).
        expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });

    it('보조 문장이 없는 줄(추세)은 라벨 하나만 가진다', async () => {
        open(ready(SIGNALS_ON));

        const row = (await switchOf(TREND)).closest('li');
        expect(row?.querySelector('.text-xs')).toBeNull();
    });

    it('매수·매도 줄 아래에 그 범주에 드는 신호 이름을 보인다', async () => {
        open(ready(SIGNALS_ON));

        await switchOf(BULLISH);
        expect(
            screen.getByText(koMessage('features.mail-alert.hintBullish'))
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('features.mail-alert.hintBearish'))
        ).toBeInTheDocument();
    });

    it('매수·매도 스위치는 보조 문장을 aria-describedby로 가리킨다', async () => {
        open(ready(SIGNALS_ON));

        const bullish = await switchOf(BULLISH);
        const bearish = await switchOf('매도 신호가 나올 때');
        expect(bullish).toHaveAccessibleDescription(
            koMessage('features.mail-alert.hintBullish')
        );
        expect(bearish).toHaveAccessibleDescription(
            koMessage('features.mail-alert.hintBearish')
        );
        expect(await switchOf(TREND)).not.toHaveAttribute('aria-describedby');
    });

    it('비회원의 설정 링크는 알림만 있는 설정 화면으로 간다', async () => {
        open(ready({ owner: 'guest', maskedEmail: 'g***@example.com' }));

        await switchOf(TREND);
        expect(
            screen.getByRole('link', { name: /메일과 알림/ })
        ).toHaveAttribute('href', '/email-report/alerts');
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

    it('범주 스위치를 켜면 그 범주 하나를 켜는 요청을 바로 보내고 상태 줄에 알린다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        open(ready({ signals: true, categories: ['trend'] }));
        await switchOf(BEARISH);
        // 저장 뒤 다시 읽는 서버 상태.
        actions.state.mockResolvedValue(
            ready({ signals: true, categories: ['trend', 'bearish'] })
        );

        await user.click(await switchOf(BEARISH));

        expect(actions.option).toHaveBeenCalledWith(
            { symbol: 'AAPL', part: 'signals', value: 'bearish', on: true },
            undefined
        );
        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.turnedOn')
            )
        );
        expect(await switchOf(BEARISH)).toBeChecked();
        expect(await switchOf(TREND)).toBeChecked();
    });

    it('켜진 범주를 끄면 그 범주 하나를 끄는 요청을 보내고, 다른 범주는 그대로다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        open(ready(SIGNALS_ON));
        await switchOf(BEARISH);
        actions.state.mockResolvedValue(
            ready({
                signals: true,
                categories: ['trend', 'level', 'plan', 'bullish'],
            })
        );

        await user.click(await switchOf(BEARISH));

        expect(actions.option).toHaveBeenCalledWith(
            { symbol: 'AAPL', part: 'signals', value: 'bearish', on: false },
            undefined
        );
        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.turnedOff')
            )
        );
        expect(await switchOf(BEARISH)).not.toBeChecked();
        expect(await switchOf(BULLISH)).toBeChecked();
    });

    it('공포 탐욕 스위치를 켜면 그 항목을 극단 구간 기본으로 더하고 구간 칩이 펼쳐진다', async () => {
        const user = userEvent.setup();
        actions.add.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'm***@example.com',
        });
        open(ready(SIGNALS_ON));
        await switchOf(FEAR_GREED);
        expect(
            screen.queryByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeFear'),
            })
        ).not.toBeInTheDocument();
        actions.state.mockResolvedValue(
            ready({ ...SIGNALS_ON, ...FEAR_GREED_ON })
        );

        await user.click(await switchOf(FEAR_GREED));

        expect(actions.add).toHaveBeenCalledWith(FEAR_GREED_TOPIC);
        expect(
            await screen.findByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeFear'),
            })
        ).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: '공포' })).toHaveAttribute(
            'aria-pressed',
            'false'
        );
        expect(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeGreed'),
            })
        ).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('group')).toHaveAccessibleName(
            '이 구간에 들어서면 알려 드려요'
        );
    });

    it('구간 칩을 누르면 그 구간 하나를 켜는 요청을 보낸다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        open(ready(FEAR_GREED_ON));
        actions.state.mockResolvedValue(
            ready({
                fearGreed: true,
                fearGreedZones: ['EXTREME_FEAR', 'FEAR', 'EXTREME_GREED'],
            })
        );

        await user.click(await screen.findByRole('button', { name: '공포' }));

        expect(actions.option).toHaveBeenCalledWith(
            { symbol: 'AAPL', part: 'fearGreed', value: 'FEAR', on: true },
            undefined
        );
        await waitFor(() =>
            expect(
                screen.getByRole('button', { name: '공포' })
            ).toHaveAttribute('aria-pressed', 'true')
        );
    });

    it('구간이 둘 이상 켜져 있으면 칩 하나를 끌 수 있다(마지막 하나만 막는다)', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        open(ready(FEAR_GREED_ON));
        actions.state.mockResolvedValue(
            ready({ fearGreed: true, fearGreedZones: ['EXTREME_FEAR'] })
        );

        await user.click(
            await screen.findByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeGreed'),
            })
        );

        expect(actions.option).toHaveBeenCalledWith(
            {
                symbol: 'AAPL',
                part: 'fearGreed',
                value: 'EXTREME_GREED',
                on: false,
            },
            undefined
        );
    });

    it('마지막 하나가 아닌 켜지지 않은 칩은 막히지 않는다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        open(ready({ fearGreed: true, fearGreedZones: ['NEUTRAL'] }));

        const other = await screen.findByRole('button', { name: '탐욕' });
        await user.click(other);

        expect(actions.option).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('button', { name: '중립' })).not.toHaveClass(
            'cursor-not-allowed'
        );
    });

    it('마지막 하나 남은 구간 칩은 고른 모양 그대로 두고, 누르면 스위치를 끄라고 알린다', async () => {
        const user = userEvent.setup();
        open(ready({ fearGreed: true, fearGreedZones: ['NEUTRAL'] }));

        const chip = await screen.findByRole('button', { name: '중립' });
        const selectedClass = chip.className;
        await user.click(chip);

        expect(chip).toHaveAttribute('aria-pressed', 'true');
        expect(chip).toHaveAttribute('aria-disabled', 'false');
        expect(chip).not.toHaveClass('cursor-not-allowed');
        expect(chip.className).toBe(selectedClass);
        expect(actions.option).not.toHaveBeenCalled();
        expect(statusLine()).toHaveTextContent(
            koMessage('features.mail-alert.zoneKeepOne')
        );
    });

    it('저장 중인 칩만 막힌 모양이 되고, 끝나면 풀린다', async () => {
        const user = userEvent.setup();
        let finish: (value: { status: 'saved' }) => void = () => {};
        actions.option.mockReturnValue(
            new Promise(resolve => {
                finish = resolve;
            })
        );
        open(ready({ fearGreed: true, fearGreedZones: ['NEUTRAL'] }));

        const other = await screen.findByRole('button', { name: '탐욕' });
        await user.click(other);

        await waitFor(() =>
            expect(other).toHaveAttribute('aria-disabled', 'true')
        );
        expect(other).toHaveClass('cursor-not-allowed');
        finish({ status: 'saved' });
        await waitFor(() =>
            expect(other).toHaveAttribute('aria-disabled', 'false')
        );
    });

    it('항목 스위치를 끄면 그 항목을 지우는 요청을 보낸다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'ok' });
        open(ready({ ...SIGNALS_ON, ...FEAR_GREED_ON }));
        await switchOf(FEAR_GREED);
        actions.state.mockResolvedValue(ready(SIGNALS_ON));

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
        expect(await switchOf(TREND)).toBeChecked();
    });

    it('저장 뒤에는 서버 값으로 다시 맞춘다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'saved' });
        open(ready({ signals: true, categories: ['trend'] }));
        await switchOf(LEVEL);
        // 다른 탭에서 공포 탐욕도 켰다 — 다시 읽으면 함께 켜져 있다.
        actions.state.mockResolvedValue(
            ready({
                signals: true,
                categories: ['trend', 'level'],
                ...FEAR_GREED_ON,
            })
        );

        await user.click(await switchOf(LEVEL));

        await waitFor(async () =>
            expect(await switchOf(FEAR_GREED)).toBeChecked()
        );
    });

    it('스위치 둘을 잇달아 켜면 먼저 끝난 저장이 다시 읽지 않아, 아직 저장 중인 스위치가 옛 값으로 튀지 않는다', async () => {
        const user = userEvent.setup();
        const levelSave = Promise.withResolvers<{ status: 'saved' }>();
        const planSave = Promise.withResolvers<{ status: 'saved' }>();
        actions.option.mockImplementation((input: { value: string }) =>
            input.value === 'level' ? levelSave.promise : planSave.promise
        );
        open(ready({ signals: true, categories: ['trend'] }));
        await switchOf(LEVEL);
        const readsBefore = actions.state.mock.calls.length;
        // 서버는 아직 가격대만 저장된 상태다 — 지금 다시 읽으면 매매 계획이 꺼진 값이 온다.
        actions.state.mockResolvedValue(
            ready({ signals: true, categories: ['trend', 'level'] })
        );

        await user.click(await switchOf(LEVEL));
        await user.click(
            await switchOf('진입 구간이나 흐름이 깨지는 가격에 닿을 때')
        );
        levelSave.resolve({ status: 'saved' });
        await waitFor(async () =>
            expect(await switchOf(LEVEL)).not.toHaveAttribute('aria-busy')
        );

        expect(actions.state.mock.calls.length).toBe(readsBefore);
        expect(
            await switchOf('진입 구간이나 흐름이 깨지는 가격에 닿을 때')
        ).toBeChecked();

        actions.state.mockResolvedValue(
            ready({ signals: true, categories: ['trend', 'level', 'plan'] })
        );
        planSave.resolve({ status: 'saved' });
        // 마지막으로 끝난 저장이 서버 값으로 한 번 맞춘다.
        await waitFor(() =>
            expect(actions.state.mock.calls.length).toBe(readsBefore + 1)
        );
        expect(await switchOf(LEVEL)).toBeChecked();
        expect(
            await switchOf('진입 구간이나 흐름이 깨지는 가격에 닿을 때')
        ).toBeChecked();
    });

    it('한 스위치의 저장이 실패하면 그 스위치만 되돌리고, 저장 중인 다른 스위치의 값은 그대로 둔다', async () => {
        const user = userEvent.setup();
        const levelSave = Promise.withResolvers<{ status: 'saved' }>();
        actions.option.mockImplementation((input: { value: string }) =>
            input.value === 'level'
                ? levelSave.promise
                : Promise.resolve({ status: 'limit_reached' })
        );
        open(ready({ signals: true, categories: ['trend'] }));

        await user.click(await switchOf(LEVEL));
        await user.click(await switchOf(BULLISH));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(/받을 항목은 \d+개까지예요/)
        );
        expect(await switchOf(BULLISH)).not.toBeChecked();
        expect(await switchOf(LEVEL)).toBeChecked();
        levelSave.resolve({ status: 'saved' });
    });

    it('켜기가 거절되면 스위치를 되돌리고 이유를 상태 줄에 알린다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'limit_reached' });
        open(ready({ signals: true, categories: ['trend'] }));

        await user.click(await switchOf(BEARISH));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(/받을 항목은 \d+개까지예요/)
        );
        expect(await switchOf(BEARISH)).not.toBeChecked();
    });

    it('요청이 던져도 스위치를 되돌리고 알린다', async () => {
        const user = userEvent.setup();
        actions.option.mockRejectedValue(new Error('network'));
        open(ready({ signals: true, categories: ['trend', 'level'] }));

        await user.click(await switchOf(LEVEL));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(/지금은 신청할 수 없어요/)
        );
        expect(await switchOf(LEVEL)).toBeChecked();
    });

    it('저장이 가는 동안 그 스위치만 진행 중이고 다시 눌러도 요청이 겹치지 않는다', async () => {
        const user = userEvent.setup();
        const pending = Promise.withResolvers<{ status: 'needs_code' }>();
        actions.option.mockReturnValue(pending.promise);
        open(ready({ signals: true, categories: ['trend'] }));

        await user.click(await switchOf(LEVEL));
        await waitFor(async () =>
            expect(await switchOf(LEVEL)).toHaveAttribute('aria-busy', 'true')
        );
        await user.click(await switchOf(LEVEL));

        expect(actions.option).toHaveBeenCalledTimes(1);
        expect(await switchOf(BEARISH)).not.toHaveAttribute('aria-busy');
        pending.resolve({ status: 'needs_code' });
        await waitFor(async () =>
            expect(await switchOf(LEVEL)).not.toHaveAttribute('aria-busy')
        );
    });

    describe('아무 알림도 켜지 않은 사람에게', () => {
        it('헤더 버튼으로 열면 추세와 신호 알림 받기 버튼 하나를 맨 위에 두고, 누르면 기본 선택(모든 범주)을 켠다', async () => {
            const user = userEvent.setup();
            actions.add.mockResolvedValue({
                status: 'subscribed',
                maskedEmail: 'm***@example.com',
            });
            open(ready(), 'signals');
            actions.state.mockResolvedValue(ready(SIGNALS_ON));

            await user.click(
                await screen.findByRole('button', {
                    name: koMessage('features.mail-alert.receiveSignals'),
                })
            );

            expect(actions.add).toHaveBeenCalledWith(SIGNALS_TOPIC);
            expect(await switchOf(BEARISH)).toBeChecked();
            expect(
                screen.queryByRole('button', {
                    name: koMessage('features.mail-alert.receiveSignals'),
                })
            ).not.toBeInTheDocument();
        });

        it('공포 탐욕 탭의 카드로 열면 공포 탐욕 알림 받기 버튼이다', async () => {
            open(ready(), 'fearGreed');

            expect(
                await screen.findByRole('button', {
                    name: koMessage('features.mail-alert.receiveFearGreed'),
                })
            ).toBeInTheDocument();
            expect(
                screen.queryByRole('button', {
                    name: koMessage('features.mail-alert.receiveSignals'),
                })
            ).not.toBeInTheDocument();
        });

        it('하나라도 켜져 있으면 받기 버튼이 없다', async () => {
            open(ready(FEAR_GREED_ON), 'signals');

            await switchOf(FEAR_GREED);
            expect(
                screen.queryByRole('button', {
                    name: koMessage('features.mail-alert.receiveSignals'),
                })
            ).not.toBeInTheDocument();
        });
    });

    it('받기 버튼은 서버 응답 전에 스위치를 먼저 켠다(낙관적 값)', async () => {
        const user = userEvent.setup();
        actions.add.mockReturnValue(new Promise(() => {}));
        open(ready(), 'signals');

        await user.click(
            await screen.findByRole('button', {
                name: koMessage('features.mail-alert.receiveSignals'),
            })
        );

        expect(await switchOf(TREND)).toBeChecked();
        expect(await switchOf(BEARISH)).toBeChecked();
        expect(await switchOf(FEAR_GREED)).not.toBeChecked();
    });

    it('비회원이 마지막 범주를 끄면 신청 정보가 지워졌다는 문구만 남고, 다음 조회부터 다시 묻지 않는다', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'subscriber_removed' });
        open(ready({ owner: 'guest', signals: true, categories: ['trend'] }));
        await switchOf(TREND);
        expect(getGuestAlertKnown()).toBe(true);

        await user.click(await switchOf(TREND));

        expect(
            await screen.findByText(/알림을 모두 껐어요/)
        ).toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        expect(screen.queryByLabelText('이메일')).not.toBeInTheDocument();
        expect(getGuestAlertKnown()).toBe(false);
    });

    it('비회원이 마지막 받을 것을 스위치로 끄면 신청 정보가 지워졌다는 문구만 남고 이 탭은 비회원 주소를 잊는다', async () => {
        const user = userEvent.setup();
        actions.remove.mockResolvedValue({ status: 'subscriber_removed' });
        open(ready({ owner: 'guest', ...FEAR_GREED_ON }), 'fearGreed');
        await switchOf(FEAR_GREED);
        expect(getGuestAlertKnown()).toBe(true);

        await user.click(await switchOf(FEAR_GREED));

        expect(
            await screen.findByText(/알림을 모두 껐어요/)
        ).toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        expect(getGuestAlertKnown()).toBe(false);
    });

    it('비회원이 마지막 범주를 끄면 이 종목의 상태 캐시도 처음인 비회원(new)으로 바뀐다', async () => {
        const user = userEvent.setup();
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        actions.option.mockResolvedValue({ status: 'subscriber_removed' });
        actions.state.mockResolvedValue(
            ready({ owner: 'guest', signals: true, categories: ['trend'] })
        );
        render(
            <SymbolAlertPanel
                symbol="AAPL"
                name="애플"
                entry="signals"
                onClose={vi.fn()}
            />,
            {
                wrapper: ({ children }) => (
                    <QueryClientProvider client={client}>
                        {children}
                    </QueryClientProvider>
                ),
            }
        );

        await user.click(await switchOf(TREND));
        await screen.findByText(/알림을 모두 껐어요/);

        expect(
            client.getQueryData(
                QUERY_KEYS.mailAlertSymbolState('AAPL', 'guest')
            )
        ).toEqual({ status: 'new', accountEmail: null });
    });

    it('먼저 끝난 저장이 마지막 항목을 지운 뒤 늦게 실패한 저장은 처음인 비회원 상태를 건드리지 않는다', async () => {
        const user = userEvent.setup();
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        const first = Promise.withResolvers<{ status: 'subscriber_removed' }>();
        const second = Promise.withResolvers<{ status: 'unavailable' }>();
        actions.option.mockImplementation((input: { value: string }) =>
            input.value === 'trend' ? first.promise : second.promise
        );
        actions.state.mockResolvedValue(
            ready({
                owner: 'guest',
                signals: true,
                categories: ['trend', 'level'],
            })
        );
        render(
            <SymbolAlertPanel
                symbol="AAPL"
                name="애플"
                entry="signals"
                onClose={vi.fn()}
            />,
            {
                wrapper: ({ children }) => (
                    <QueryClientProvider client={client}>
                        {children}
                    </QueryClientProvider>
                ),
            }
        );
        await user.click(await switchOf(TREND));
        await user.click(await switchOf(LEVEL));

        first.resolve({ status: 'subscriber_removed' });
        await screen.findByText(/알림을 모두 껐어요/);
        second.resolve({ status: 'unavailable' });
        // 늦게 실패한 저장의 되돌림과 알림이 끝난 뒤에 캐시를 본다.
        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(/지금은 신청할 수 없어요/)
        );

        expect(
            client.getQueryData(
                QUERY_KEYS.mailAlertSymbolState('AAPL', 'guest')
            )
        ).toEqual({ status: 'new', accountEmail: null });
    });

    it('회원이 마지막 범주를 꺼도 스위치 화면에 머문다(계정 주소로 다시 켤 수 있다)', async () => {
        const user = userEvent.setup();
        actions.option.mockResolvedValue({ status: 'subscriber_removed' });
        open(ready({ signals: true, categories: ['trend'] }));
        await switchOf(TREND);
        actions.state.mockResolvedValue(ready());

        await user.click(await switchOf(TREND));

        await waitFor(() =>
            expect(statusLine()).toHaveTextContent(
                koMessage('features.mail-alert.turnedOff')
            )
        );
        expect(await switchOf(TREND)).not.toBeChecked();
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
        [
            'signals',
            '추세나 주요 신호가 바뀌면 장이 끝난 뒤 메일로 알려 드려요.',
        ],
        [
            'fearGreed',
            '공포 탐욕 지수가 극단 구간에 들어서면 장이 끝난 뒤 메일로 알려 드려요.',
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
            signInToManage: false,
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
                ...FEAR_GREED_ON,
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
        expect(await switchOf(TREND)).not.toBeChecked();
        expect(
            screen.getByText(
                '장마다 한 통씩 보내 드려요. 받는 주소: g***@example.com'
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

    // 확인한 주소가 회원 계정의 것이면 행이 그 계정에 붙고 쿠키를 쓸 수 없다. 다시 읽은 상태가 `new`라 주소 칸으로
    // 되돌아가던 화면 대신 로그인 안내가 있는 완료 화면에 머문다.
    it('확인한 주소가 로그인하지 않은 회원 계정의 것이면 주소 칸으로 돌아가지 않고 로그인 안내를 보인다', async () => {
        const user = userEvent.setup();
        actions.request.mockResolvedValue({
            status: 'code_sent',
            email: 'member@example.com',
        });
        actions.confirm.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'm***@example.com',
            signInToManage: true,
        });
        open({ status: 'new', accountEmail: null }, 'signals');
        await user.type(
            await screen.findByLabelText('이메일'),
            'member@example.com'
        );
        await user.click(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.sendCode'),
            })
        );
        const stateCalls = actions.state.mock.calls.length;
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

        expect(
            await screen.findByText(
                koMessage('features.mail-alert.successLogin')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage('features.mail-alert.loginLink'),
            })
        ).toHaveAttribute('href', expect.stringContaining('/login'));
        expect(screen.queryByLabelText('이메일')).not.toBeInTheDocument();
        expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        // 스위치 화면으로 넘기지 않으니 상태를 다시 읽지도 않는다.
        expect(actions.state.mock.calls.length).toBe(stateCalls);
    });

    it('이메일 인증 전 회원은 계정 주소가 채워진 채 고정된다', async () => {
        open({
            status: 'new',
            accountEmail: 'member@example.com',
        });

        const email = await screen.findByLabelText('이메일');
        expect(email).toHaveValue('member@example.com');
        expect(email).toHaveAttribute('readonly');
    });
});

describe('SymbolAlertPanel 코드 확인 직후의 값', () => {
    async function confirmAs(entry: SymbolMailAlertKind) {
        const user = userEvent.setup();
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        actions.request.mockResolvedValue({
            status: 'code_sent',
            email: 'guest@example.com',
        });
        actions.confirm.mockResolvedValue({
            status: 'subscribed',
            maskedEmail: 'g***@example.com',
        });
        actions.state.mockResolvedValue({
            status: 'new',
            accountEmail: null,
        });
        render(
            <SymbolAlertPanel
                symbol="AAPL"
                name="애플"
                entry={entry}
                onClose={vi.fn()}
            />,
            {
                wrapper: ({ children }) => (
                    <QueryClientProvider client={client}>
                        {children}
                    </QueryClientProvider>
                ),
            }
        );
        await user.type(
            await screen.findByLabelText('이메일'),
            'guest@example.com'
        );
        await user.click(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.sendCode'),
            })
        );
        // 서버 값을 다시 읽기 전(아직 오지 않음)의 화면은 들어온 자리의 기본 선택이다.
        actions.state.mockReturnValue(new Promise(() => {}));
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
        return client;
    }

    it('추세·신호 자리로 들어오면 모든 범주가 켜지고 공포 탐욕은 꺼져 있다', async () => {
        const client = await confirmAs('signals');

        expect(await switchOf(TREND)).toBeChecked();
        expect(await switchOf(BEARISH)).toBeChecked();
        expect(await switchOf(FEAR_GREED)).not.toBeChecked();
        expect(
            client.getQueryData(
                QUERY_KEYS.mailAlertSymbolState('AAPL', 'guest')
            )
        ).toMatchObject({ fearGreedZones: [] });
    });

    it('공포 탐욕 자리로 들어오면 극단 구간 칩이 켜지고 범주는 꺼져 있다', async () => {
        await confirmAs('fearGreed');

        expect(await switchOf(FEAR_GREED)).toBeChecked();
        expect(await switchOf(TREND)).not.toBeChecked();
        expect(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.zoneExtremeFear'),
            })
        ).toHaveAttribute('aria-pressed', 'true');
        expect(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.zoneNeutral'),
            })
        ).toHaveAttribute('aria-pressed', 'false');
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
