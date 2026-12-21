const actions = vi.hoisted(() => ({ create: vi.fn(), options: vi.fn() }));
vi.mock(
    '@/features/mail-alert/actions/listChartPriceAlertOptionsAction',
    () => ({
        listChartPriceAlertOptionsAction: actions.options,
    })
);
vi.mock('@/features/mail-alert/actions/createChartPriceAlertAction', () => ({
    createChartPriceAlertAction: actions.create,
}));
vi.mock('../ui/PriceAlertGuestForm', () => ({
    PriceAlertGuestForm: ({ token }: { token: string }) => (
        <p data-testid="guest-form">{token}</p>
    ),
}));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartAlertLevel } from '@/entities/mail-alert/lib/chartPriceAlert';
import { formatAlertPrice } from '@/entities/mail-alert/lib/formatAlertPrice';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { ChartPriceAlert } from '../ui/ChartPriceAlert';

const LEVELS: readonly ChartAlertLevel[] = [
    { kind: 'resistance', price: 190 },
    { kind: 'support', price: 170 },
    { kind: 'invalidation', price: 160 },
];

function view(
    levels: readonly ChartAlertLevel[] = LEVELS,
    market: 'us' | 'kr' = 'us'
) {
    const client = new QueryClient({
        defaultOptions: { mutations: { retry: false } },
    });
    return renderWithIntl(
        <QueryClientProvider client={client}>
            <ChartPriceAlert symbol="AAPL" market={market} levels={levels} />
        </QueryClientProvider>
    );
}

const SERVER_OPTIONS: readonly ChartAlertLevel[] = [
    { kind: 'resistance', price: 191 },
    { kind: 'support', price: 171 },
    { kind: 'invalidation', price: 161 },
];

/** 서버 액션의 정상 응답 모양. */
const ready = (options: readonly ChartAlertLevel[]) => ({
    status: 'ready',
    options,
});

const cta = () =>
    screen.getByRole('button', {
        name: koMessage('features.mail-alert.chartAlertCta'),
    });

beforeEach(() => {
    vi.clearAllMocks();
    // 서버가 고른 옵션 — 카드가 보인 가격과 일부러 다른 값이라 패널이 어느 쪽을 보이는지 가른다.
    actions.options.mockResolvedValue(ready(SERVER_OPTIONS));
});

describe('ChartPriceAlert', () => {
    it('보이는 가격대가 없으면 버튼도 없다', () => {
        view([]);

        expect(screen.queryByRole('button')).toBeNull();
    });

    it('버튼은 테두리 모양이고 처음엔 접혀 있다', () => {
        view();

        expect(cta()).toHaveAttribute('aria-expanded', 'false');
        expect(cta().className).not.toContain('bg-primary-600');
        expect(cta().className).toContain('min-h-11');
        expect(document.querySelector('[data-chart-price-alert]')).toBeNull();
    });

    it('누르면 서버가 고른 옵션을 서버의 가격으로 보인다(카드 가격이 아니라)', async () => {
        actions.options.mockResolvedValue(
            ready([
                { kind: 'support', price: 171 },
                { kind: 'invalidation', price: 161 },
            ])
        );
        view();
        await userEvent.click(cta());

        expect(
            await screen.findByRole('button', {
                name: koMessage(
                    'features.mail-alert.chartAlertSupport'
                ).replace('{price}', formatAlertPrice(171, 'us')),
            })
        ).toBeInTheDocument();
        expect(actions.options).toHaveBeenCalledWith('AAPL');
        const panel = document.querySelector('[data-chart-price-alert]');
        // 서버가 거른 저항선은 카드에 보여도 약속하지 않는다.
        expect(panel?.querySelectorAll('ul button')).toHaveLength(2);
        expect(screen.queryByText(formatAlertPrice(170, 'us'))).toBeNull();
    });

    it('옵션을 읽는 동안 카드가 보인 개수만큼 같은 높이의 자리표시를 둔다', async () => {
        actions.options.mockReturnValue(new Promise(() => {}));
        view();
        await userEvent.click(cta());

        const loading = document.querySelector(
            '[data-chart-price-alert-loading]'
        );
        expect(loading?.querySelectorAll('li')).toHaveLength(LEVELS.length);
        expect(loading?.querySelector('li')?.className).toContain('h-11');
        expect(
            document.querySelectorAll('[data-chart-price-alert] ul button')
        ).toHaveLength(0);
    });

    it('서버가 줄 옵션이 없으면 기존 "지금은 신청할 수 없어요" 안내를 보인다', async () => {
        actions.options.mockResolvedValue(ready([]));
        view();
        await userEvent.click(cta());

        expect(
            await screen.findByText(
                koMessage('features.mail-alert.priceAlertUnavailable')
            )
        ).toBeInTheDocument();
        expect(
            document.querySelector('[data-chart-price-alert-loading]')
        ).toBeNull();
    });

    it('패널을 열기 전에는 옵션을 읽지 않는다', () => {
        view();

        expect(actions.options).not.toHaveBeenCalled();
    });

    it('항목을 고르면 종목·종류·보인 가격을 서버로 보낸다', async () => {
        actions.create.mockResolvedValue({
            result: { status: 'unavailable' },
            token: null,
            accountEmail: null,
        });
        view();
        await userEvent.click(cta());
        await userEvent.click(
            await screen.findByRole('button', {
                name: new RegExp(
                    formatAlertPrice(161, 'us').replace('$', '\\$')
                ),
            })
        );

        await waitFor(() =>
            expect(actions.create).toHaveBeenCalledWith(
                'AAPL',
                'invalidation',
                161
            )
        );
        expect(
            await screen.findByText(
                koMessage('features.mail-alert.priceAlertUnavailable')
            )
        ).toBeInTheDocument();
    });

    it('코드 확인이 필요하면 항목 대신 이메일·코드 폼이 이어받는다', async () => {
        actions.create.mockResolvedValue({
            result: { status: 'needs_code' },
            token: 'tok.sig',
            accountEmail: null,
        });
        view();
        await userEvent.click(cta());
        await userEvent.click(
            await screen.findByRole('button', {
                name: new RegExp(
                    formatAlertPrice(191, 'us').replace('$', '\\$')
                ),
            })
        );

        expect(await screen.findByTestId('guest-form')).toHaveTextContent(
            'tok.sig'
        );
        expect(
            document
                .querySelector('[data-chart-price-alert]')
                ?.querySelectorAll('ul button')
        ).toHaveLength(0);
    });

    it('만들었으면 받는 주소와 관리 링크를 보인다(회원)', async () => {
        actions.create.mockResolvedValue({
            result: {
                status: 'created',
                maskedEmail: 'm***@example.com',
                owner: 'member',
                stored: {
                    condition: { kind: 'close_below', level: 170 },
                    expiresOn: '2026-12-28',
                },
            },
            token: null,
            accountEmail: null,
        });
        view();
        await userEvent.click(cta());
        await userEvent.click(
            await screen.findByRole('button', {
                name: new RegExp(
                    formatAlertPrice(171, 'us').replace('$', '\\$')
                ),
            })
        );

        expect(
            await screen.findByRole('link', {
                name: koMessage('features.mail-alert.manage'),
            })
        ).toBeInTheDocument();
        expect(screen.getByText(/m\*\*\*@example\.com/)).toBeInTheDocument();
    });

    it('요청이 많으면 잠시 뒤 다시 시도하라고 안내한다', async () => {
        actions.create.mockResolvedValue({
            result: { status: 'rate_limited' },
            token: null,
            accountEmail: null,
        });
        view();
        await userEvent.click(cta());
        await userEvent.click(
            (
                await screen.findAllByRole('button', { name: /\$/ })
            )[0] as HTMLElement
        );

        expect(
            await screen.findByText(
                koMessage('features.mail-alert.errRateLimited')
            )
        ).toBeInTheDocument();
    });

    it('만료(보인 가격과 서버 가격이 달라짐)면 문장을 남기고 옵션을 다시 읽어 다시 고르게 한다', async () => {
        actions.create.mockResolvedValue({
            result: { status: 'proposal_expired' },
            token: null,
            accountEmail: null,
        });
        // 첫 읽기는 기본 옵션, 만료 뒤 다시 읽을 때는 서버의 새 가격.
        actions.options
            .mockResolvedValueOnce(ready(SERVER_OPTIONS))
            .mockResolvedValue(ready([{ kind: 'invalidation', price: 158 }]));
        view();
        await userEvent.click(cta());
        await userEvent.click(
            await screen.findByRole('button', {
                name: new RegExp(
                    formatAlertPrice(161, 'us').replace('$', '\\$')
                ),
            })
        );

        expect(
            await screen.findByText(
                koMessage('features.mail-alert.priceAlertExpired')
            )
        ).toBeInTheDocument();
        // 다시 읽은 옵션(서버의 새 가격)이 다시 보인다.
        expect(
            await screen.findByRole('button', {
                name: new RegExp(
                    formatAlertPrice(158, 'us').replace('$', '\\$')
                ),
            })
        ).toBeInTheDocument();
        expect(actions.options).toHaveBeenCalledTimes(2);
    });

    it('끝난 결과(만들었음)에서는 옵션을 다시 내놓지 않는다', async () => {
        actions.create.mockResolvedValue({
            result: {
                status: 'created',
                maskedEmail: 'm***@example.com',
                owner: 'member',
                stored: {
                    condition: { kind: 'close_below', level: 171 },
                    expiresOn: '2026-12-28',
                },
            },
            token: null,
            accountEmail: null,
        });
        view();
        await userEvent.click(cta());
        await userEvent.click(
            (
                await screen.findAllByRole('button', { name: /\$/ })
            )[0] as HTMLElement
        );

        await screen.findByText(/m\*\*\*@example\.com/);
        expect(
            document.querySelectorAll('[data-chart-price-alert] ul button')
        ).toHaveLength(0);
    });

    it('닫았다 다시 열면 이전 결과는 비워지고 옵션은 짧은 캐시로 다시 쓴다(읽기 한도를 또 쓰지 않는다)', async () => {
        actions.create.mockResolvedValue({
            result: { status: 'unavailable' },
            token: null,
            accountEmail: null,
        });
        view();
        await userEvent.click(cta());
        await userEvent.click(
            (
                await screen.findAllByRole('button', { name: /\$/ })
            )[0] as HTMLElement
        );
        await screen.findByText(
            koMessage('features.mail-alert.priceAlertUnavailable')
        );
        const readsAfterOutcome = actions.options.mock.calls.length;

        await userEvent.click(cta());
        expect(document.querySelector('[data-chart-price-alert]')).toBeNull();
        await userEvent.click(cta());

        // 만들기 결과 문장은 사라지고, 옵션은 캐시에서 바로 나온다.
        expect(
            await screen.findAllByRole('button', { name: /\$/ })
        ).toHaveLength(SERVER_OPTIONS.length);
        expect(
            screen.queryByText(
                koMessage('features.mail-alert.priceAlertUnavailable')
            )
        ).toBeNull();
        expect(actions.options).toHaveBeenCalledTimes(readsAfterOutcome);
    });

    it('읽기 한도에 걸리면 "신청할 수 없어요"가 아니라 잠시 뒤 다시 시도하라고 안내한다', async () => {
        actions.options.mockResolvedValue({ status: 'rate_limited' });
        view();
        await userEvent.click(cta());

        expect(
            await screen.findByText(
                koMessage('features.mail-alert.errRateLimited')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('features.mail-alert.priceAlertUnavailable')
            )
        ).toBeNull();
        expect(
            document.querySelectorAll('[data-chart-price-alert] ul button')
        ).toHaveLength(0);
    });
});
