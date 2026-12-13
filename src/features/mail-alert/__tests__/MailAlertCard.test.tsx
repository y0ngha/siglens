/**
 * 지연 로드되는 대화상자는 여기서 가짜로 바꾼다 — `next/dynamic`이 첫 렌더 때 모듈을 내려받는 시간에 따라
 * 테스트가 갈리지(느린 CI에서 `findByRole` 타임아웃) 않게 한다. 대화상자 자체는 `MailAlertDialog.test.tsx`가 본다.
 */
vi.mock('@/features/mail-alert/ui/MailAlertDialog', () => ({
    MailAlertDialog: ({
        title,
        topic,
        onClose,
    }: {
        title: string;
        topic: unknown;
        onClose: () => void;
    }) => (
        <div
            role="dialog"
            aria-label={title}
            data-topic={JSON.stringify(topic)}
        >
            <button type="button" onClick={onClose}>
                닫기
            </button>
        </div>
    ),
}));

vi.mock('@/entities/mail-alert/actions/getSymbolMailAlertStateAction', () => ({
    getSymbolMailAlertStateAction: vi.fn(),
}));
vi.mock(
    '@/entities/mail-alert/actions/getFearGreedMailAlertStateAction',
    () => ({
        getFearGreedMailAlertStateAction: vi.fn(),
    })
);
vi.mock('@/features/mail-alert/ui/FearGreedAlertPanel', () => ({
    FearGreedAlertPanel: ({
        title,
        markets,
    }: {
        title: string;
        markets: readonly string[];
    }) => (
        <div
            role="dialog"
            aria-label={title}
            data-markets={markets.join(',')}
        />
    ),
}));
vi.mock('@/features/mail-alert/ui/SymbolAlertPanel', () => ({
    SymbolAlertPanel: ({
        symbol,
        name,
        entry,
    }: {
        symbol: string;
        name: string;
        entry: string;
    }) => <div role="dialog" aria-label={`${name}|${symbol}|${entry}`} />,
}));

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { getFearGreedMailAlertStateAction } from '@/entities/mail-alert/actions/getFearGreedMailAlertStateAction';
import { getSymbolMailAlertStateAction } from '@/entities/mail-alert/actions/getSymbolMailAlertStateAction';
import { setGuestAlertKnown } from '@/features/mail-alert/lib/guestAlertIdentity';
import { MailAlertCard } from '@/features/mail-alert/ui/MailAlertCard';
import { AUTH_HINT_COOKIE_NAME } from '@/shared/config/cookieNames';
import {
    BUTTON_CHIP_SELECTED,
    BUTTON_PRIMARY,
} from '@/shared/lib/buttonStyles';
import { withLocale } from '@/shared/test-utils/intlRenderWrapper';
import { koMessage } from '@/shared/test-utils/koMessage';
import { createQueryWrapper } from './support';

const FEAR_GREED = {
    kind: 'fear_greed',
    market: 'kr',
    marketLabel: '한국',
} as const;
const HUB = {
    kind: 'signal',
    signalType: 'golden_cross',
    hubName: '골든크로스',
} as const;

const MARKET_WRAP = { kind: 'market_wrap', market: 'us' } as const;

const SYMBOL_FEAR_GREED = {
    kind: 'symbol_fear_greed',
    symbol: 'NVDA',
    name: '엔비디아',
} as const;

/** 허브 카드는 쿼리를 쓰지 않지만 종목 카드는 쓴다 — 모든 렌더에 같은 래퍼를 준다. */
function renderCard(ui: React.ReactElement) {
    return render(ui, { wrapper: createQueryWrapper() });
}

beforeEach(() => {
    setGuestAlertKnown(false);
    vi.mocked(getSymbolMailAlertStateAction).mockReset();
});

afterEach(() => {
    document.cookie = `${AUTH_HINT_COOKIE_NAME}=; max-age=0; path=/`;
});

describe('MailAlertCard 종목 공포 탐욕 화면', () => {
    it('종목 이름이 든 문구와, 이 카드의 주 버튼인 채움 "알림 받기"를 그린다', () => {
        renderCard(<MailAlertCard target={SYMBOL_FEAR_GREED} />);

        expect(
            screen.getByText(
                '엔비디아 공포 탐욕 지수가 극단 구간에 들어서면 장이 끝난 뒤 메일로 알려 드려요'
            )
        ).toBeInTheDocument();
        const button = screen.getByRole('button', { name: '알림 받기' });
        // 패널을 여는 버튼이지 토글이 아니다(REACT.md#AX-3).
        expect(button).not.toHaveAttribute('aria-pressed');
        expect(button).toHaveAccessibleDescription('');
        BUTTON_PRIMARY.split(' ').forEach(token =>
            expect(button).toHaveClass(token)
        );
        expect(getSymbolMailAlertStateAction).not.toHaveBeenCalled();
    });

    it('누르면 이 종목의 알림 패널이 공포 탐욕 자리로 열린다', async () => {
        const user = userEvent.setup();
        vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue({
            status: 'new',
            accountEmail: null,
        });
        renderCard(<MailAlertCard target={SYMBOL_FEAR_GREED} />);

        await user.click(screen.getByRole('button', { name: '알림 받기' }));

        expect(
            await screen.findByRole('dialog', {
                name: '엔비디아|NVDA|fearGreed',
            })
        ).toBeInTheDocument();
    });

    it('이 종목의 공포 탐욕 알림이 켜져 있으면 받는 중 모양과 설명이 붙고, 이름(글자)은 그대로다', async () => {
        document.cookie = `${AUTH_HINT_COOKIE_NAME}=1; path=/`;
        vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue({
            status: 'ready',
            owner: 'member',
            maskedEmail: 'm***@example.com',
            signals: false,
            fearGreed: true,
            categories: [],
            fearGreedZones: ['EXTREME_FEAR', 'EXTREME_GREED'],
            portfolio: false,
        });

        renderCard(<MailAlertCard target={SYMBOL_FEAR_GREED} />);

        const button = await screen.findByRole('button', {
            name: '알림 받기',
            description: koMessage('features.mail-alert.receiving'),
        });
        expect(button).not.toHaveAttribute('aria-pressed');
        BUTTON_CHIP_SELECTED.split(' ')
            // 높이와 좌우 여백은 카드 버튼 크기로 덮는다.
            .filter(token => token !== 'h-9' && token !== 'px-3')
            .forEach(token => expect(button).toHaveClass(token));
        expect(getSymbolMailAlertStateAction).toHaveBeenCalledWith('NVDA');
    });

    it('추세·신호 알림만 켜져 있으면 이 카드는 꺼진 모양이다(공포 탐욕 스위치만 본다)', async () => {
        document.cookie = `${AUTH_HINT_COOKIE_NAME}=1; path=/`;
        vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue({
            status: 'ready',
            owner: 'member',
            maskedEmail: 'm***@example.com',
            signals: true,
            fearGreed: false,
            categories: ['trend'],
            fearGreedZones: [],
            portfolio: false,
        });

        renderCard(<MailAlertCard target={SYMBOL_FEAR_GREED} />);

        await vi.waitFor(() =>
            expect(getSymbolMailAlertStateAction).toHaveBeenCalled()
        );
        const button = screen.getByRole('button', { name: '알림 받기' });
        expect(button).toHaveAccessibleDescription('');
        BUTTON_PRIMARY.split(' ').forEach(token =>
            expect(button).toHaveClass(token)
        );
    });
});

const US_KR = { kind: 'fear_greed_markets', markets: ['us', 'kr'] } as const;

describe('MailAlertCard 미국과 한국 공포 탐욕(홈)', () => {
    it('시장 이름을 따로 받지 않고 미국과 한국을 말하는 한 줄 문구와 버튼 하나를 그린다', () => {
        renderCard(<MailAlertCard target={US_KR} />);

        expect(
            screen.getByText(koMessage('features.mail-alert.cardFearGreedUsKr'))
        ).toBeInTheDocument();
        expect(koMessage('features.mail-alert.cardFearGreedUsKr')).toMatch(
            /^미국과 한국 /
        );
        expect(screen.getAllByRole('button')).toHaveLength(1);
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('showMarketInLine이어도 문구는 같다(이미 두 시장을 말한다)', () => {
        renderCard(<MailAlertCard target={US_KR} showMarketInLine />);

        expect(
            screen.getByText(/^미국과 한국 공포 탐욕 지수가/)
        ).toBeInTheDocument();
    });

    it('누르면 미국과 한국 시장을 다루는 공포 탐욕 알림 패널이 열린다', async () => {
        const user = userEvent.setup();
        renderCard(<MailAlertCard target={US_KR} />);

        await user.click(screen.getByRole('button', { name: '알림 받기' }));

        expect(
            await screen.findByRole('dialog', {
                name: koMessage('features.mail-alert.panelTitleFearGreedUsKr'),
            })
        ).toHaveAttribute('data-markets', 'us,kr');
    });

    it('한 시장이라도 받고 있으면 받는 중 모양과 설명이 붙고, 이름(글자)은 그대로다', async () => {
        document.cookie = `${AUTH_HINT_COOKIE_NAME}=1; path=/`;
        vi.mocked(getFearGreedMailAlertStateAction).mockResolvedValue({
            status: 'ready',
            owner: 'member',
            maskedEmail: 'm***@example.com',
            zones: { us: [], kr: ['EXTREME_FEAR'] },
        });
        try {
            renderCard(<MailAlertCard target={US_KR} />);
            const button = screen.getByRole('button', { name: '알림 받기' });
            await screen.findByText(koMessage('features.mail-alert.receiving'));
            expect(button).toHaveAccessibleDescription(
                koMessage('features.mail-alert.receiving')
            );
            expect(getFearGreedMailAlertStateAction).toHaveBeenCalledWith({
                markets: ['us', 'kr'],
            });
            // 받는 중이면 버튼 앞에 채운 벨이 붙는다.
            expect(button.querySelector('svg')).not.toBeNull();
        } finally {
            document.cookie = `${AUTH_HINT_COOKIE_NAME}=; path=/; max-age=0`;
        }
    });

    it('두 시장 모두 받지 않으면 꺼진 모양이다', async () => {
        document.cookie = `${AUTH_HINT_COOKIE_NAME}=1; path=/`;
        vi.mocked(getFearGreedMailAlertStateAction).mockResolvedValue({
            status: 'ready',
            owner: 'member',
            maskedEmail: 'm***@example.com',
            zones: { us: [], kr: [] },
        });
        try {
            renderCard(<MailAlertCard target={US_KR} />);
            await vi.waitFor(() =>
                expect(getFearGreedMailAlertStateAction).toHaveBeenCalled()
            );
            expect(
                screen.queryByText(koMessage('features.mail-alert.receiving'))
            ).toBeNull();
            expect(
                screen
                    .getByRole('button', { name: '알림 받기' })
                    .querySelector('svg')
            ).toBeNull();
        } finally {
            document.cookie = `${AUTH_HINT_COOKIE_NAME}=; path=/; max-age=0`;
        }
    });

    it('hint를 주면 버튼 없이 한 줄 글과 링크만 더하고, 그 줄은 버튼 행 아래에 놓인다', () => {
        const { container } = renderCard(
            <MailAlertCard
                target={US_KR}
                hint={{
                    text: '관심 종목은 종목 화면에서 켤 수 있어요.',
                    linkLabel: 'AAPL 보기',
                    href: '#search',
                }}
            />
        );

        const [row, hintLine] = Array.from(
            container.firstElementChild?.children ?? []
        );
        expect(row).toContainElement(screen.getByRole('button'));
        expect(hintLine).toContainElement(
            screen.getByRole('link', { name: 'AAPL 보기' })
        );
        expect(row).not.toContainElement(hintLine as HTMLElement);
        expect(screen.getAllByRole('button')).toHaveLength(1);
        expect(
            screen.getByText(/관심 종목은 종목 화면에서 켤 수 있어요\./)
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'AAPL 보기' })).toHaveAttribute(
            'href',
            '#search'
        );
    });

    it('hint가 없으면 카드는 버튼 행 하나뿐이다', () => {
        const { container } = renderCard(<MailAlertCard target={US_KR} />);

        expect(container.firstElementChild?.children).toHaveLength(1);
    });
});

describe('MailAlertCard', () => {
    it('공포 탐욕 화면: 한 줄 문구와 버튼', () => {
        renderCard(<MailAlertCard target={FEAR_GREED} />);

        expect(
            screen.getByText(koMessage('features.mail-alert.cardFearGreed'))
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: '알림 받기' })
        ).toBeInTheDocument();
    });

    it('showMarketInLine이면 공포 탐욕 문구에 시장 이름이 든다', () => {
        renderCard(<MailAlertCard target={FEAR_GREED} showMarketInLine />);

        expect(
            screen.getByText(
                '한국 공포 탐욕 지수가 고른 구간에 들어서면 점수가 확정된 뒤 메일로 알려 드려요'
            )
        ).toBeInTheDocument();
    });

    it('showMarketInLine은 신호 허브 카드의 문구를 바꾸지 않는다', () => {
        render(<MailAlertCard target={HUB} showMarketInLine />);

        expect(
            screen.getByText(
                '새로 잡힌 골든크로스 종목을 장이 끝난 뒤 메일로 받아 보세요'
            )
        ).toBeInTheDocument();
    });

    it('신호별 종목 화면: 신호 이름이 든 문구', () => {
        render(<MailAlertCard target={HUB} />);

        expect(
            screen.getByText(
                '새로 잡힌 골든크로스 종목을 장이 끝난 뒤 메일로 받아 보세요'
            )
        ).toBeInTheDocument();
    });

    it('서버 렌더에는 문구와 버튼 글자가 있고 링크는 없다(버튼은 대화상자를 여는 <button>)', () => {
        const Wrapper = createQueryWrapper();
        const html = renderToString(
            withLocale(
                <Wrapper>
                    <MailAlertCard target={FEAR_GREED} />
                </Wrapper>,
                'ko'
            )
        );

        expect(html).toContain('고른 구간에 들어서면');
        expect(html).toContain('알림 받기');
        expect(html).not.toContain('<a ');
        expect(html).not.toContain('role="dialog"');
    });

    it('버튼을 누르면 그 시장 하나를 다루는 패널이 시장 이름이 든 제목으로 열린다', async () => {
        const user = userEvent.setup();
        renderCard(<MailAlertCard target={FEAR_GREED} />);

        await user.click(screen.getByRole('button', { name: '알림 받기' }));

        expect(
            await screen.findByRole('dialog', {
                name: '한국 공포 탐욕 지수 알림',
            })
        ).toHaveAttribute('data-markets', 'kr');
    });

    it('신호 화면의 대화상자 제목은 신호 이름이다', async () => {
        const user = userEvent.setup();
        render(<MailAlertCard target={HUB} />);

        await user.click(screen.getByRole('button', { name: '알림 받기' }));

        expect(
            await screen.findByRole('dialog', {
                name: '새로 잡힌 골든크로스 종목을 메일로 알려 드려요',
            })
        ).toBeInTheDocument();
    });
});

describe('MailAlertCard 시장 글 화면(아침 메일)', () => {
    it('문구와 채움 버튼 "매일 아침 메일로 받기"를 그린다(공통 "알림 받기"가 아니다)', () => {
        renderCard(<MailAlertCard target={MARKET_WRAP} />);

        expect(
            screen.getByText(koMessage('features.mail-alert.cardMarketWrap'))
        ).toBeInTheDocument();
        const button = screen.getByRole('button', {
            name: koMessage('features.mail-alert.buttonMarketWrap'),
        });
        BUTTON_PRIMARY.split(' ').forEach(token =>
            expect(button).toHaveClass(token)
        );
        expect(
            screen.queryByRole('button', { name: '알림 받기' })
        ).not.toBeInTheDocument();
    });

    it('누르면 market_wrap 항목의 대화상자가 그 항목 제목으로 열린다', async () => {
        const user = userEvent.setup();
        renderCard(<MailAlertCard target={MARKET_WRAP} />);

        await user.click(
            screen.getByRole('button', {
                name: koMessage('features.mail-alert.buttonMarketWrap'),
            })
        );

        expect(
            await screen.findByRole('dialog', {
                name: koMessage('features.mail-alert.titleMarketWrap'),
            })
        ).toBeInTheDocument();
    });
});
