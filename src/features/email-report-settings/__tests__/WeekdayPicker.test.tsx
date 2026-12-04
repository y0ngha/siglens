import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WeekdayOption } from '@/features/email-report-settings/hooks/useEmailReportSettingsForm';
import { WeekdayPicker } from '@/features/email-report-settings/ui/WeekdayPicker';

const HINT = '최소 하루는 골라야 해요.';

function options(checkedDays: number[]): WeekdayOption[] {
    return [1, 2, 3].map(day => {
        const checked = checkedDays.includes(day);
        return {
            day,
            label: ['', '월', '화', '수'][day],
            checked,
            isOnlyDay: checked && checkedDays.length === 1,
        } as WeekdayOption;
    });
}

function hintLine(): HTMLElement {
    return within(screen.getByRole('group')).getByRole('status');
}

describe('WeekdayPicker', () => {
    it('안내 줄은 비어 있어도 한 줄 높이를 잡아 둔다(나타날 때 아래가 밀리지 않는다)', () => {
        render(
            <WeekdayPicker
                options={options([1])}
                disabled={false}
                onToggle={vi.fn()}
            />
        );

        expect(hintLine()).toBeEmptyDOMElement();
        expect(hintLine()).toHaveClass('min-h-4');
    });

    it('마지막 남은 칸에는 숨은 설명이 늘 연결되고, 다른 칸에는 없다', () => {
        render(
            <WeekdayPicker
                options={options([1])}
                disabled={false}
                onToggle={vi.fn()}
            />
        );

        expect(
            screen.getByRole('checkbox', { name: '월' })
        ).toHaveAccessibleDescription(HINT);
        expect(
            screen.getByRole('checkbox', { name: '화' })
        ).not.toHaveAttribute('aria-describedby');
    });

    it('마지막 칸을 누르면 값은 그대로 두고 안내를 보이며, 포커스가 묶음을 떠나면 지운다', async () => {
        const onToggle = vi.fn();
        render(
            <>
                <WeekdayPicker
                    options={options([1])}
                    disabled={false}
                    onToggle={onToggle}
                />
                <button type="button">밖</button>
            </>
        );

        await userEvent.click(screen.getByRole('checkbox', { name: '월' }));
        expect(onToggle).not.toHaveBeenCalled();
        expect(hintLine()).toHaveTextContent(HINT);

        await userEvent.click(screen.getByRole('button', { name: '밖' }));
        expect(hintLine()).toBeEmptyDOMElement();
    });

    it('고른 요일이 바뀌거나 수신이 꺼지면 안내가 사라진다', async () => {
        const { rerender } = render(
            <WeekdayPicker
                options={options([1])}
                disabled={false}
                onToggle={vi.fn()}
            />
        );
        await userEvent.click(screen.getByRole('checkbox', { name: '월' }));
        expect(hintLine()).toHaveTextContent(HINT);

        rerender(
            <WeekdayPicker options={options([1])} disabled onToggle={vi.fn()} />
        );
        expect(hintLine()).toBeEmptyDOMElement();

        rerender(
            <WeekdayPicker
                options={options([1])}
                disabled={false}
                onToggle={vi.fn()}
            />
        );
        // 다시 켜도 누르기 전에는 안내가 없다.
        expect(hintLine()).toBeEmptyDOMElement();
        await userEvent.click(screen.getByRole('checkbox', { name: '월' }));
        expect(hintLine()).toHaveTextContent(HINT);

        rerender(
            <WeekdayPicker
                options={options([2])}
                disabled={false}
                onToggle={vi.fn()}
            />
        );
        expect(hintLine()).toBeEmptyDOMElement();
    });
});
