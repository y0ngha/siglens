import { render, screen } from '@testing-library/react';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { LOCALES } from '@/shared/i18n/locales';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import {
    MaxPainTooltip,
    PutCallRatioTooltip,
    AtmIvTooltip,
    ImpliedMoveTooltip,
    CallVolumeTooltip,
    PutVolumeTooltip,
} from '@/widgets/options/utils/optionsTooltips';

vi.mock('@/shared/lib/eastern', () => ({
    EDT_OFFSET_HOURS: -4,
    getEasternOffsetHours: () => -4,
}));

vi.mock('@/shared/lib/options/marketHoursDisplay', () => ({
    ET_MARKET_HOURS_DISPLAY: '9:30~16:00 ET',
    KST_EDT_HOURS_DISPLAY: '22:30~05:00',
    KST_EST_HOURS_DISPLAY: '23:30~06:00',
}));

vi.mock('@/shared/hooks/useHydrated', () => ({ useHydrated: vi.fn() }));

const mockUseHydrated = vi.mocked(useHydrated);

describe('optionsTooltips', () => {
    describe('MaxPainTooltip', () => {
        it('정의와 예측이 아니라는 말만 한다', () => {
            render(<>{MaxPainTooltip}</>);
            const text = document.body.textContent ?? '';
            expect(text).toContain('예측이 아니에요');
            expect(text).not.toMatch(/끌리|자석|경향/);
        });
    });

    describe('PutCallRatioTooltip', () => {
        it('거래량이 아니라 미결제약정의 비율이라고 설명한다', () => {
            render(<>{PutCallRatioTooltip}</>);
            expect(document.body.textContent).toContain('미결제약정');
            expect(document.body.textContent).not.toContain('거래량');
        });
    });

    describe('AtmIvTooltip', () => {
        it('renders ATM IV explanation unconditional text', () => {
            mockUseHydrated.mockReturnValue(true);
            render(<AtmIvTooltip />);
            expect(
                screen.getByText(/현재 주가에 가장 가까운 옵션/)
            ).toBeInTheDocument();
            expect(screen.getByText(/22:30~05:00/)).toBeInTheDocument();
        });

        describe('useHydrated=false (SSR / first render)', () => {
            it('지금은 DST 문장은 없지만 정적 kstWindow fallback은 렌더된다', () => {
                mockUseHydrated.mockReturnValue(false);
                render(<AtmIvTooltip />);
                const text = document.body.textContent ?? '';
                // now-derived 레이블은 부재
                expect(text).not.toContain('지금은');
                // 정적 fallback 윈도우(KST_EDT_HOURS_DISPLAY)는 SSR 출력 안정성을 위해 존재해야 한다.
                // 이 positive 단언이 없으면 비-hydrated 경로에서 kstWindow 문단이 통째로
                // 사라지는 회귀를 못 잡는다.
                expect(text).toContain('22:30~05:00');
            });
        });

        describe('useHydrated=true (after mount)', () => {
            it('지금은 ... 기간이에요 DST 문장이 렌더된다', () => {
                mockUseHydrated.mockReturnValue(true);
                render(<AtmIvTooltip />);
                // getEasternOffsetHours 반환값 -4 === EDT_OFFSET_HOURS(-4) → 서머타임(EDT)
                expect(document.body.textContent).toContain(
                    '지금은 서머타임(EDT) 기간이에요.'
                );
            });
        });
    });

    describe('ImpliedMoveTooltip', () => {
        it('renders implied move explanation unconditional text', () => {
            mockUseHydrated.mockReturnValue(true);
            render(<ImpliedMoveTooltip />);
            expect(screen.getByText(/옵션 시장이/)).toBeInTheDocument();
        });

        it('예상 변동폭을 그만큼 움직일 가능성이 높다는 말로 풀지 않는다', () => {
            mockUseHydrated.mockReturnValue(true);
            render(<ImpliedMoveTooltip />);
            expect(
                screen.getByText(/움직일 수 있다는 예상이 담겨 있어요/)
            ).toBeInTheDocument();
            expect(document.body.textContent).not.toContain('가능성이 높다');
        });

        describe('useHydrated=false (SSR / first render)', () => {
            it('지금은 DST 문장은 없지만 정적 kstWindow fallback은 렌더된다', () => {
                mockUseHydrated.mockReturnValue(false);
                render(<ImpliedMoveTooltip />);
                const text = document.body.textContent ?? '';
                // now-derived 레이블은 부재
                expect(text).not.toContain('지금은');
                // 정적 fallback 윈도우(KST_EDT_HOURS_DISPLAY)는 SSR 출력 안정성을 위해 존재해야 한다.
                expect(text).toContain('22:30~05:00');
            });
        });

        describe('useHydrated=true (after mount)', () => {
            it('지금은 ... 기간이에요 DST 문장이 렌더된다', () => {
                mockUseHydrated.mockReturnValue(true);
                render(<ImpliedMoveTooltip />);
                expect(document.body.textContent).toContain(
                    '지금은 서머타임(EDT) 기간이에요.'
                );
            });
        });
    });

    describe('Call/Put volume tooltips', () => {
        it('콜 거래량만으로 강세 기대를 말하지 않는다', () => {
            render(<>{CallVolumeTooltip}</>);
            expect(screen.getByText(/오늘 거래된 콜/)).toBeInTheDocument();
            expect(
                screen.getByText(/강세 기대가 늘었다고 볼 수 없어요/)
            ).toBeInTheDocument();
        });

        it('풋 거래량만으로 하락 대비를 말하지 않는다', () => {
            render(<>{PutVolumeTooltip}</>);
            expect(screen.getByText(/오늘 거래된 풋/)).toBeInTheDocument();
            expect(
                screen.getByText(/하락 대비가 늘었다고 볼 수 없어요/)
            ).toBeInTheDocument();
        });
    });

    // 화면이 미결제약정의 전일 대비 변화를 보여 주지 않으므로, 둘을 함께 읽는 셋째 문단을 두지 않는다.
    describe.each(LOCALES)('%s 미결제약정과 거래량 도움말', locale => {
        const { tooltip } = MESSAGE_CATALOGS[locale].widgets.options;

        it.each([
            'callOpenInterest',
            'putOpenInterest',
            'openInterest',
            'callVolume',
            'putVolume',
        ] as const)('%s는 두 문단이고 화살표나 +로 잇지 않는다', key => {
            expect(tooltip[key]).toHaveLength(2);
            expect(tooltip[key].join(' ')).not.toMatch(/[↑↓+＋]/);
        });
    });
});
