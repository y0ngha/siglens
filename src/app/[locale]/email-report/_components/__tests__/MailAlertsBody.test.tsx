vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: vi.fn(),
}));
vi.mock('@/features/mail-alert/ui/MailAlertManage', () => ({
    MailAlertManage: ({
        topics,
        priceAlerts,
        firedPriceAlerts,
    }: {
        topics: { label: string }[];
        priceAlerts: { label: string }[];
        firedPriceAlerts: { text: string }[];
    }) => (
        <ul>
            {topics.map(t => (
                <li key={t.label} data-kind="topic">
                    {t.label}
                </li>
            ))}
            {priceAlerts.map(a => (
                <li key={a.label} data-kind="alert">
                    {a.label}
                </li>
            ))}
            {firedPriceAlerts.map(a => (
                <li key={a.text} data-kind="fired">
                    {a.text}
                </li>
            ))}
        </ul>
    ),
}));

import { render, screen } from '@testing-library/react';
import type { MockInstance } from 'vitest';
import type {
    MailAlertManageView,
    PriceAlertView,
} from '@/entities/mail-alert/model';
import { getAssetInfoStatic } from '@/entities/ticker/server/getAssetInfoStatic';
import type { Locale } from '@/shared/i18n/locales';
import type { AssetInfo } from '@/shared/lib/types';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MailAlertsBody } from '../MailAlertsBody';

function alert(id: string, symbol: string, fired = false): PriceAlertView {
    return {
        id,
        symbol,
        market: 'us',
        condition: { kind: 'close_above', level: 100 },
        basis: 'price_level',
        analysisAt: null,
        referenceClose: 90,
        createdAt: new Date('2026-11-01T00:00:00Z'),
        expiresOn: '2026-12-01',
        status: fired ? 'fired' : 'active',
        firedSession: fired ? '2026-11-20' : null,
        firedClose: fired ? 101 : null,
        firedAt: null,
    };
}

const view: MailAlertManageView = {
    maskedEmail: 'a***@example.com',
    topics: [{ kind: 'symbol', symbol: 'NVDA' }],
    includePortfolio: null,
    priceAlerts: [alert('a1', 'NVDA')],
    firedPriceAlerts: [alert('f1', 'NVDA', true)],
    hasSubscriber: true,
};

async function renderBody(locale: Locale, v = view) {
    render(
        await MailAlertsBody({
            load: { status: 'ready', view: v },
            link: undefined,
            locale,
            surface: 'alerts',
        })
    );
}

function asset(symbol: string, name: string, koreanName: string): AssetInfo {
    return { symbol, name, koreanName };
}

const NVIDIA = asset('NVDA', 'NVIDIA Corporation', '엔비디아');

describe('MailAlertsBody 종목 표기', () => {
    let warn: MockInstance<typeof console.warn>;

    beforeEach(() => {
        vi.clearAllMocks();
        warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('이름을 찾았을 때', () => {
        it('주제, 진행 중 알림, 알린 알림 모두 한글명과 코드로 보이고 종목은 한 번만 조회한다', async () => {
            vi.mocked(getAssetInfoStatic).mockResolvedValue(NVIDIA);

            await renderBody('ko');

            expect(
                screen.getByText(/^엔비디아 \(NVDA\) 추세와 신호$/)
            ).toBeVisible();
            expect(
                screen.getByText(/^엔비디아 \(NVDA\) 종가가 \$100/)
            ).toBeVisible();
            expect(
                screen.getByText(/^엔비디아 \(NVDA\) 종가가 11월 20일/)
            ).toBeVisible();
            expect(getAssetInfoStatic).toHaveBeenCalledTimes(1);
            expect(getAssetInfoStatic).toHaveBeenCalledWith('NVDA');
        });
    });

    describe('로케일', () => {
        it('en은 영문 법인명을 쓴다', async () => {
            vi.mocked(getAssetInfoStatic).mockResolvedValue(NVIDIA);

            await renderBody('en');

            expect(
                screen.getByText(/^NVIDIA Corporation \(NVDA\) 추세와 신호$/)
            ).toBeVisible();
            expect(screen.queryByText(/엔비디아/)).toBeNull();
        });
    });

    describe('조회가 실패했을 때', () => {
        it('결과가 없으면 코드만 보인다', async () => {
            vi.mocked(getAssetInfoStatic).mockResolvedValue(null);

            await renderBody('ko');

            expect(screen.getByText(/^NVDA 추세와 신호$/)).toBeVisible();
            expect(screen.getByText(/^NVDA 종가가 \$100/)).toBeVisible();
            expect(warn).not.toHaveBeenCalled();
        });

        it('던지면 코드만 보이고, 종목을 담아 한 번 경고하되 원본 에러는 로그에 싣지 않는다', async () => {
            // 평범한 에러는 그대로 로그에 가고, DB 에러(바인딩 값을 든 쪽)만 redact된다.
            const original = Object.assign(new Error('db down'), {
                name: 'PostgresError',
                query: 'select * from users where email = $1',
                parameters: ['secret@example.com'],
            });
            vi.mocked(getAssetInfoStatic).mockRejectedValue(original);

            await renderBody('ko');

            expect(screen.getByText(/^NVDA 추세와 신호$/)).toBeVisible();
            expect(screen.getByText(/^NVDA 종가가 \$100/)).toBeVisible();
            expect(warn).toHaveBeenCalledTimes(1);
            const [message, detail] = warn.mock.calls.flat();
            expect(message).toContain('NVDA');
            expect(detail).not.toBe(original);
            expect(JSON.stringify(detail)).not.toContain('secret@example.com');
        });

        it('끝나지 않는 조회는 시간 상한 뒤 코드로 떨어지고 끝난 종목의 이름은 지킨다', async () => {
            vi.useFakeTimers();
            vi.mocked(getAssetInfoStatic).mockImplementation((s: string) =>
                s === 'NVDA'
                    ? new Promise(() => undefined)
                    : Promise.resolve(asset('005930', 'Samsung', '삼성전자'))
            );

            const rendering = renderBody('ko', {
                ...view,
                topics: [
                    { kind: 'symbol', symbol: 'NVDA' },
                    { kind: 'symbol', symbol: '005930' },
                ],
                priceAlerts: [],
                firedPriceAlerts: [],
            });
            await vi.advanceTimersByTimeAsync(2000);
            await rendering;

            expect(screen.getByText(/^NVDA 추세와 신호$/)).toBeVisible();
            expect(screen.getByText(/^삼성전자 \(005930\) 추세/)).toBeVisible();
        });
    });

    describe('종목이 여러 개일 때', () => {
        it('각각 한 번씩 조회하고 이름을 섞지 않는다', async () => {
            vi.mocked(getAssetInfoStatic).mockImplementation((s: string) =>
                Promise.resolve(
                    s === 'NVDA'
                        ? asset('NVDA', 'NVIDIA', '엔비디아')
                        : asset('005930', 'Samsung', '삼성전자')
                )
            );

            await renderBody('ko', {
                ...view,
                topics: [
                    { kind: 'symbol', symbol: 'NVDA' },
                    { kind: 'symbol', symbol: '005930' },
                ],
                priceAlerts: [alert('a1', '005930')],
                firedPriceAlerts: [],
            });

            expect(getAssetInfoStatic).toHaveBeenCalledTimes(2);
            expect(
                screen.getByText(/^삼성전자 \(005930\) 종가가/)
            ).toBeVisible();
            expect(screen.getByText(/^엔비디아 \(NVDA\) 추세/)).toBeVisible();
        });
    });

    describe('종목 공포 탐욕 항목', () => {
        it('종목 이름으로 따로 한 줄을 만들고, 같은 종목의 추세·신호 항목과 조회를 나눠 쓴다', async () => {
            vi.mocked(getAssetInfoStatic).mockResolvedValue(NVIDIA);

            await renderBody('ko', {
                ...view,
                topics: [
                    { kind: 'symbol', symbol: 'NVDA' },
                    { kind: 'symbol_fear_greed', symbol: 'NVDA' },
                ],
                priceAlerts: [],
                firedPriceAlerts: [],
            });

            expect(screen.getByText('엔비디아 (NVDA) 공포 탐욕')).toBeVisible();
            expect(
                screen.getByText('엔비디아 (NVDA) 추세와 신호')
            ).toBeVisible();
            expect(getAssetInfoStatic).toHaveBeenCalledTimes(1);
        });

        it('공포 탐욕 항목만 있는 종목도 이름을 조회한다', async () => {
            vi.mocked(getAssetInfoStatic).mockResolvedValue(NVIDIA);

            await renderBody('ko', {
                ...view,
                topics: [{ kind: 'symbol_fear_greed', symbol: 'NVDA' }],
                priceAlerts: [],
                firedPriceAlerts: [],
            });

            expect(getAssetInfoStatic).toHaveBeenCalledWith('NVDA');
            expect(screen.getByText('엔비디아 (NVDA) 공포 탐욕')).toBeVisible();
        });
    });
});

describe('MailAlertsBody 목록이 아닌 상태', () => {
    async function renderState(
        status: 'unidentified' | 'unavailable',
        surface: 'settings' | 'alerts'
    ) {
        render(
            await MailAlertsBody({
                load: { status },
                link: undefined,
                locale: 'ko',
                surface,
            })
        );
    }

    it('메일 속 링크로 여는 화면에서 소유자를 모르면 링크로 열어 달라고 안내하고 로그인 링크를 둔다', async () => {
        await renderState('unidentified', 'alerts');

        expect(
            screen.getByText(
                koMessage('app.email-report.alerts.unidentifiedTitle')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage('app.email-report.alerts.login'),
            })
        ).toHaveAttribute('href', '/login?next=%2Femail-report%2Falerts');
    });

    it('회원 메일 설정에서는 그 안내 대신 이메일을 확인하면 관리할 수 있다고 알린다(이미 로그인해 있다)', async () => {
        await renderState('unidentified', 'settings');

        expect(
            screen.getByText(
                koMessage('app.email-report.alerts.unverifiedMember')
            )
        ).toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('app.email-report.alerts.unidentifiedTitle')
            )
        ).not.toBeInTheDocument();
    });

    it.each(['settings', 'alerts'] as const)(
        '%s: 불러오지 못하면 그 사실만 알린다',
        async surface => {
            await renderState('unavailable', surface);

            expect(
                screen.getByText(/지금은 설정을 불러올 수 없어요/)
            ).toBeInTheDocument();
        }
    );
});
