import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Timeframe } from '@y0ngha/siglens-core';
import { TIMEFRAMES } from '@/shared/config/market';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { TimeframeSelector } from '@/widgets/chart/TimeframeSelector';

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

const track = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: track,
}));

describe('TimeframeSelector', () => {
    it('renders a button for each timeframe', () => {
        render(<TimeframeSelector value="1Day" onChange={vi.fn()} />);

        const buttons = screen.getAllByRole('button');
        expect(buttons).toHaveLength(TIMEFRAMES.length);
    });

    describe('시장 프로필별 버튼 목록', () => {
        const labelsFor = (
            profile: Parameters<typeof getDescriptor>[0]
        ): (string | null)[] => {
            render(
                <TimeframeSelector
                    value="1Day"
                    onChange={vi.fn()}
                    timeframes={getDescriptor(profile).allowedTimeframes}
                />
            );
            return screen.getAllByRole('button').map(b => b.textContent);
        };

        it('미국 주식은 7개 프레임을 모두 보여 준다(4시간·1주 포함)', () => {
            expect(labelsFor('us-equity')).toEqual([
                '5분',
                '15분',
                '30분',
                '1시간',
                '4시간',
                '1일',
                '1주',
            ]);
        });

        it('한국 주식은 4시간 없이 6개다(yahoo에 4시간이 없어 빈 차트가 된다)', () => {
            const labels = labelsFor('kr-equity');
            expect(labels).toEqual([
                '5분',
                '15분',
                '30분',
                '1시간',
                '1일',
                '1주',
            ]);
            expect(labels).not.toContain('4시간');
        });

        it('크립토는 프로필이 허용하는 4개만 보여 준다', () => {
            expect(labelsFor('crypto')).toEqual(['5분', '1시간', '1일', '1주']);
        });

        it('free 등급은 1주도 잠긴다(1일만 열려 있다)', () => {
            render(
                <TimeframeSelector
                    value="1Day"
                    onChange={vi.fn()}
                    isFreeTier
                    timeframes={getDescriptor('us-equity').allowedTimeframes}
                />
            );
            expect(
                screen.getByRole('button', { name: '1주, 회원 전용' })
            ).toHaveAttribute('aria-disabled', 'true');
        });

        it('timeframes를 생략하면 전체 TIMEFRAMES를 그린다', () => {
            render(<TimeframeSelector value="1Day" onChange={vi.fn()} />);
            expect(screen.getAllByRole('button')).toHaveLength(
                TIMEFRAMES.length
            );
            expect(TIMEFRAMES).toContain('1Week');
        });
    });

    // 차트 툴바 안의 칩이라 고스트 단계다(DESIGN.md#DS-20): 경계 없음, 고른 칩은 틴트 면 + 굵기 + aria-pressed.
    it('봉 주기 칩은 경계 없는 고스트 칩이고 고른 칩은 틴트 면과 굵기로 구분한다', () => {
        render(<TimeframeSelector value="1Day" onChange={vi.fn()} />);

        const selected = screen.getByRole('button', { name: '1일' });
        const idle = screen.getByRole('button', { name: '1시간' });
        expect(selected).toHaveAttribute('aria-pressed', 'true');
        expect(selected).toHaveClass('bg-primary-500/15', 'font-semibold');
        expect(idle).toHaveAttribute('aria-pressed', 'false');
        expect(idle).toHaveClass('hover:bg-secondary-700/50', 'font-medium');
        for (const chip of [selected, idle]) {
            expect(chip).not.toHaveClass('border');
            expect(chip).not.toHaveClass('border-border-control');
        }
    });

    it('renders Korean labels for timeframes', () => {
        render(<TimeframeSelector value="1Day" onChange={vi.fn()} />);

        expect(screen.getByText('5분')).toBeInTheDocument();
        expect(screen.getByText('15분')).toBeInTheDocument();
        expect(screen.getByText('30분')).toBeInTheDocument();
        expect(screen.getByText('1시간')).toBeInTheDocument();
        expect(screen.getByText('4시간')).toBeInTheDocument();
        expect(screen.getByText('1일')).toBeInTheDocument();
    });

    it('calls onChange with the clicked timeframe', async () => {
        const user = userEvent.setup();
        const onChange = vi.fn();
        render(<TimeframeSelector value="1Day" onChange={onChange} />);

        await user.click(screen.getByText('5분'));

        expect(onChange).toHaveBeenCalledWith('5Min' satisfies Timeframe);
    });

    it('calls onChange when a different timeframe is selected', async () => {
        const user = userEvent.setup();
        const onChange = vi.fn();
        render(<TimeframeSelector value="1Day" onChange={onChange} />);

        await user.click(screen.getByText('4시간'));

        expect(onChange).toHaveBeenCalledWith('4Hour' satisfies Timeframe);
    });

    it('free 등급의 1Day 외 버튼은 aria-disabled이고 1Day는 열려 있다', () => {
        render(
            <TimeframeSelector value="1Day" onChange={vi.fn()} isFreeTier />
        );
        const locked = screen.getByRole('button', { name: '5분, 회원 전용' });
        expect(locked).toHaveAttribute('aria-disabled', 'true');
        // 네이티브 disabled가 아니다 — 클릭을 받아야 게이트 클릭을 셀 수 있다.
        expect(locked).toBeEnabled();
        expect(screen.getByRole('button', { name: '1일' })).not.toHaveAttribute(
            'aria-disabled'
        );
    });

    // 흐린 글자만으로는 잠김이 "고를 수 있는 칩"과 구분되지 않는다 — 자물쇠와 이름으로도 알린다.
    it('잠긴 칩은 자물쇠를 얹고 이름에 "회원 전용"을 붙이며, 열린 칩은 그대로다', () => {
        render(
            <TimeframeSelector value="1Day" onChange={vi.fn()} isFreeTier />
        );
        const locked = screen.getByRole('button', { name: '5분, 회원 전용' });
        expect(locked).toHaveTextContent('5분');
        expect(locked.querySelector('svg')).not.toBeNull();
        const open = screen.getByRole('button', { name: '1일' });
        expect(open).not.toHaveAttribute('aria-label');
        expect(open.querySelector('svg')).toBeNull();
    });

    it('잠긴 프레임 클릭은 onChange 대신 gate_clicked{timeframe}를 보낸다', async () => {
        track.mockReset();
        const user = userEvent.setup();
        const onChange = vi.fn();
        render(
            <TimeframeSelector value="1Day" onChange={onChange} isFreeTier />
        );
        await user.click(
            screen.getByRole('button', { name: '4시간, 회원 전용' })
        );
        expect(onChange).not.toHaveBeenCalled();
        expect(track).toHaveBeenCalledWith('gate_clicked', {
            gate: 'timeframe',
        });
    });

    it('잠긴 프레임 클릭은 onLockedClick을 불러 가입 안내를 열게 한다', async () => {
        const user = userEvent.setup();
        const onChange = vi.fn();
        const onLockedClick = vi.fn();
        render(
            <TimeframeSelector
                value="1Day"
                onChange={onChange}
                isFreeTier
                onLockedClick={onLockedClick}
            />
        );
        await user.click(
            screen.getByRole('button', { name: '4시간, 회원 전용' })
        );
        expect(onLockedClick).toHaveBeenCalledTimes(1);
        expect(onChange).not.toHaveBeenCalled();
    });

    it('열린 프레임 클릭은 onLockedClick을 부르지 않는다', async () => {
        const user = userEvent.setup();
        const onLockedClick = vi.fn();
        render(
            <TimeframeSelector
                value="1Day"
                onChange={vi.fn()}
                onLockedClick={onLockedClick}
            />
        );
        await user.click(screen.getByRole('button', { name: '4시간' }));
        expect(onLockedClick).not.toHaveBeenCalled();
    });

    it('티어 미확정 동안은 네이티브 disabled라 클릭도 기록도 없다', async () => {
        track.mockReset();
        const user = userEvent.setup();
        const onChange = vi.fn();
        render(
            <TimeframeSelector
                value="1Day"
                onChange={onChange}
                isTierHydrated={false}
            />
        );
        const button = screen.getByRole('button', { name: '5분' });
        expect(button).toBeDisabled();
        await user.click(button);
        expect(onChange).not.toHaveBeenCalled();
        expect(track).not.toHaveBeenCalled();
    });
});
