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
vi.mock('@/entities/mail-alert/actions/getSymbolMailAlertStateAction', () => ({
    getSymbolMailAlertStateAction: vi.fn(),
}));
/**
 * 지연 로드되는 패널은 여기서 가짜로 바꾼다 — `next/dynamic`이 첫 렌더 때 모듈을 내려받는 시간에 따라
 * 테스트가 갈리지(느린 CI에서 `findByRole` 타임아웃) 않게 한다. 패널 자체는 `SymbolAlertPanel.test.tsx`가 본다.
 */
vi.mock('@/features/mail-alert/ui/SymbolAlertPanel', async () => {
    const { useRef } = await import('react');
    // 진짜 패널(`ModalShell`)과 같은 포커스 트랩을 건다 — 닫힌 뒤 포커스가 어디로 돌아가는지까지 본다.
    const { useFocusTrap } = await import('@/shared/hooks/useFocusTrap');
    return {
        SymbolAlertPanel: function SymbolAlertPanel({
            symbol,
            name,
            entry,
            onClose,
        }: {
            symbol: string;
            name: string;
            entry: string;
            onClose: () => void;
        }) {
            const ref = useRef<HTMLDivElement>(null);
            useFocusTrap(ref, true);
            return (
                <div
                    ref={ref}
                    role="dialog"
                    aria-label={`${name}|${symbol}|${entry}`}
                >
                    <button type="button" onClick={onClose}>
                        닫기
                    </button>
                </div>
            );
        },
    };
});

import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getSymbolMailAlertStateAction } from '@/entities/mail-alert/actions/getSymbolMailAlertStateAction';
import type { SymbolMailAlertState } from '@/entities/mail-alert/model';
import { setGuestAlertKnown } from '@/features/mail-alert/lib/guestAlertIdentity';
import { requestSymbolAlertPanel } from '@/features/mail-alert/lib/symbolAlertPanelRequests';
import { MailAlertButton } from '@/features/mail-alert/ui/MailAlertButton';
import { AUTH_HINT_COOKIE_NAME } from '@/shared/config/cookieNames';
import { LOCALES } from '@/shared/i18n/locales';
import {
    BUTTON_ICON_GHOST,
    BUTTON_ICON_GHOST_ON,
} from '@/shared/lib/buttonStyles';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { createQueryWrapper } from './support';

/** 상태와 무관하게 하나로 고정된 이름(REACT.md#AX-3). */
const OFF_NAME = '알림 받기';
/** 받는 중일 때만 붙는 설명. */
const ON_DESCRIPTION = '알림 받는 중';
const ON_QUERY = { name: OFF_NAME, description: ON_DESCRIPTION } as const;

function ready(
    flags: { signals: boolean; fearGreed: boolean },
    owner: 'member' | 'guest' = 'member'
): SymbolMailAlertState {
    return {
        status: 'ready',
        owner,
        maskedEmail: 'm***@example.com',
        portfolio: false,
        categories: flags.signals ? ['trend'] : [],
        fearGreedZones: flags.fearGreed ? ['EXTREME_FEAR'] : [],
        ...flags,
    };
}

function signIn(): void {
    document.cookie = `${AUTH_HINT_COOKIE_NAME}=1; path=/`;
}

function renderButton(symbol = 'AAPL', name = '애플') {
    return render(<MailAlertButton symbol={symbol} name={name} />, {
        wrapper: createQueryWrapper(),
    });
}

beforeEach(() => {
    launched.value = true;
    setGuestAlertKnown(false);
    vi.mocked(getSymbolMailAlertStateAction).mockReset();
    vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue({
        status: 'new',
        accountEmail: null,
    });
});

afterEach(() => {
    document.cookie = `${AUTH_HINT_COOKIE_NAME}=; max-age=0; path=/`;
});

describe('MailAlertButton', () => {
    it('☆ 담기 토스트가 이 종목의 패널을 열어 달라고 하면 같은 패널을 연다(다른 종목 요청은 무시한다)', async () => {
        renderButton('AAPL', '애플');

        act(() => requestSymbolAlertPanel('MSFT'));
        expect(screen.queryByRole('dialog')).toBeNull();

        act(() => requestSymbolAlertPanel('AAPL'));
        expect(
            await screen.findByRole('dialog', { name: '애플|AAPL|signals' })
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: OFF_NAME })).toHaveAttribute(
            'aria-expanded',
            'true'
        );
    });

    it('요청으로 연 패널을 닫으면 포커스가 알림 버튼으로 돌아간다(요청한 토스트 버튼은 이미 사라졌다)', async () => {
        const user = userEvent.setup();
        renderButton('AAPL', '애플');

        // 요청한 쪽(토스트 버튼)은 요청 직후 사라진다 — 그 버튼에 포커스가 있었다고 본다.
        const toastButton = document.createElement('button');
        document.body.appendChild(toastButton);
        toastButton.focus();
        act(() => {
            requestSymbolAlertPanel('AAPL');
            toastButton.remove();
        });
        const bell = screen.getByRole('button', { name: OFF_NAME });

        await user.click(
            within(
                await screen.findByRole('dialog', { name: '애플|AAPL|signals' })
            ).getByRole('button', { name: '닫기' })
        );
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.activeElement).toBe(bell);
    });

    it('언마운트한 뒤의 요청은 아무것도 열지 않는다', () => {
        const { unmount } = renderButton('AAPL', '애플');
        unmount();

        act(() => requestSymbolAlertPanel('AAPL'));

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('공개 전에는 아무것도 그리지 않는다', () => {
        launched.value = false;
        const { container } = renderButton();

        expect(container).toBeEmptyDOMElement();
    });

    it('아이콘만 있는 size-11 버튼이고 이름은 aria-label이다(보이는 글자가 없다)', () => {
        renderButton();

        const button = screen.getByRole('button', { name: OFF_NAME });
        expect(button).toHaveAttribute('aria-haspopup', 'dialog');
        expect(button).toHaveAttribute('aria-expanded', 'false');
        // 패널을 여는 버튼이지 토글이 아니다.
        expect(button).not.toHaveAttribute('aria-pressed');
        expect(button).not.toHaveAttribute('aria-describedby');
        expect(button.className).toBe(BUTTON_ICON_GHOST);
        expect(button).toHaveTextContent('');
    });

    it.each(LOCALES)(
        '%s에서도 폭이 같다: 같은 클래스, 글자 없음, 로케일별 접근 가능한 이름',
        locale => {
            const Wrapper = createQueryWrapper();
            const { container } = renderWithIntl(
                <Wrapper>
                    <MailAlertButton symbol="AAPL" name="Apple" />
                </Wrapper>,
                { locale }
            );

            const button = screen.getByRole('button', {
                name: MESSAGE_CATALOGS[locale].features['mail-alert'].button,
            });
            expect(button).toHaveTextContent('');
            // 로케일과 무관하게 공용 고스트 아이콘 버튼 그대로다(덧붙인 크기·글자 클래스가 없다).
            expect(container.querySelector('button')?.className).toBe(
                BUTTON_ICON_GHOST
            );
        }
    );

    describe('상태를 읽는 조건', () => {
        it('세션도 알아본 주소도 없으면 서버에 묻지 않고 꺼진 모양이다', async () => {
            renderButton();

            // 하이드레이션 뒤에도 호출이 없어야 한다 — 다른 조건으로 켜지는 조회와 같은 시간을 기다린다.
            await waitFor(() =>
                expect(
                    screen.getByRole('button', { name: OFF_NAME })
                ).toBeInTheDocument()
            );
            expect(getSymbolMailAlertStateAction).not.toHaveBeenCalled();
        });

        it('로그인 힌트 쿠키가 있으면 이 종목의 상태를 읽는다', async () => {
            signIn();
            vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue(
                ready({ signals: false, fearGreed: false })
            );

            renderButton('NVDA', '엔비디아');

            await waitFor(() =>
                expect(getSymbolMailAlertStateAction).toHaveBeenCalledWith(
                    'NVDA'
                )
            );
        });

        it('이 탭에서 같은 브라우저의 신청 주소를 알아본 뒤에는 비회원도 읽는다', async () => {
            setGuestAlertKnown(true);
            vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue(
                ready({ signals: true, fearGreed: false }, 'guest')
            );

            renderButton();

            expect(
                await screen.findByRole('button', ON_QUERY)
            ).toBeInTheDocument();
        });

        it('패널을 열면 세션이 없어도 읽고, 비회원 주소를 알아보면 다른 종목 버튼도 읽기 시작한다', async () => {
            const user = userEvent.setup();
            vi.mocked(getSymbolMailAlertStateAction).mockImplementation(
                async symbol =>
                    ready(
                        { signals: symbol === 'MSFT', fearGreed: false },
                        'guest'
                    )
            );
            const Wrapper = createQueryWrapper();
            render(
                <Wrapper>
                    <MailAlertButton symbol="AAPL" name="애플" />
                    <MailAlertButton symbol="MSFT" name="마이크로소프트" />
                </Wrapper>
            );
            expect(getSymbolMailAlertStateAction).not.toHaveBeenCalled();

            await user.click(
                screen.getAllByRole('button', { name: OFF_NAME })[0]
            );

            await waitFor(() =>
                expect(getSymbolMailAlertStateAction).toHaveBeenCalledWith(
                    'MSFT'
                )
            );
            expect(
                await screen.findByRole('button', ON_QUERY)
            ).toBeInTheDocument();
        });
    });

    describe('받는 중 표시', () => {
        it.each([
            ['추세·신호만 켜짐', { signals: true, fearGreed: false }],
            ['공포 탐욕만 켜짐', { signals: false, fearGreed: true }],
            ['둘 다 켜짐', { signals: true, fearGreed: true }],
        ])(
            '%s: 받는 중 모양과 설명이 붙고 이름은 그대로다',
            async (_, flags) => {
                signIn();
                vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue(
                    ready(flags)
                );

                renderButton();

                const button = await screen.findByRole('button', ON_QUERY);
                expect(button).toHaveAccessibleName(OFF_NAME);
                expect(button).toHaveAccessibleDescription(ON_DESCRIPTION);
                expect(button).not.toHaveAttribute('aria-pressed');
                expect(button.className).toBe(BUTTON_ICON_GHOST_ON);
            }
        );

        it('둘 다 꺼져 있으면 꺼진 모양 그대로다', async () => {
            signIn();
            vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue(
                ready({ signals: false, fearGreed: false })
            );

            renderButton();

            await waitFor(() =>
                expect(getSymbolMailAlertStateAction).toHaveBeenCalled()
            );
            const button = screen.getByRole('button', { name: OFF_NAME });
            expect(button).toHaveAccessibleDescription('');
            expect(button.className).toBe(BUTTON_ICON_GHOST);
        });

        it('주소 확인이 필요한 상태(new)와 읽기 실패는 꺼진 모양이다', async () => {
            signIn();
            vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue({
                status: 'unavailable',
            });

            renderButton();

            await waitFor(() =>
                expect(getSymbolMailAlertStateAction).toHaveBeenCalled()
            );
            expect(
                screen.getByRole('button', { name: OFF_NAME })
            ).toHaveAccessibleDescription('');
        });
    });

    it('누르면 이 종목의 패널이 추세·신호 자리로 열리고, 닫으면 사라진다', async () => {
        const user = userEvent.setup();
        renderButton('AAPL', '애플');

        await user.click(screen.getByRole('button', { name: OFF_NAME }));

        expect(
            await screen.findByRole('dialog', { name: '애플|AAPL|signals' })
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: OFF_NAME })).toHaveAttribute(
            'aria-expanded',
            'true'
        );
        await user.click(await screen.findByRole('button', { name: '닫기' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
});
