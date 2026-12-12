import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Switch } from '../Switch';

describe('Switch', () => {
    it('role="switch"와 aria-checked로 상태를 알린다', () => {
        render(
            <Switch checked ariaLabel="상세 분석" onCheckedChange={vi.fn()} />
        );
        expect(
            screen.getByRole('switch', { name: '상세 분석' })
        ).toHaveAttribute('aria-checked', 'true');
    });

    it('꺼진 스위치는 aria-checked가 false다', () => {
        render(
            <Switch
                checked={false}
                ariaLabel="상세 분석"
                onCheckedChange={vi.fn()}
            />
        );
        expect(screen.getByRole('switch')).toHaveAttribute(
            'aria-checked',
            'false'
        );
    });

    it('describedBy가 가리키는 문장을 접근 가능한 설명으로 읽는다', () => {
        render(
            <>
                <span id="hint">골든크로스, 52주 신고가</span>
                <Switch
                    checked={false}
                    ariaLabel="매수 신호"
                    describedBy="hint"
                    onCheckedChange={vi.fn()}
                />
            </>
        );
        expect(screen.getByRole('switch')).toHaveAccessibleDescription(
            '골든크로스, 52주 신고가'
        );
    });

    it('describedBy가 없으면 aria-describedby를 달지 않는다', () => {
        render(
            <Switch checked ariaLabel="상세 분석" onCheckedChange={vi.fn()} />
        );
        expect(screen.getByRole('switch')).not.toHaveAttribute(
            'aria-describedby'
        );
    });

    it('보이는 라벨 요소를 aria-labelledby로 이름 삼는다', () => {
        render(
            <>
                <span id="report-label">정기 리포트</span>
                <Switch
                    checked={false}
                    labelledBy="report-label"
                    onCheckedChange={vi.fn()}
                />
            </>
        );
        expect(
            screen.getByRole('switch', { name: '정기 리포트' })
        ).toBeInTheDocument();
    });

    it('클릭하면 뒤집힌 값으로 onCheckedChange를 부른다', async () => {
        const onCheckedChange = vi.fn();
        render(
            <Switch
                checked={false}
                ariaLabel="알림"
                onCheckedChange={onCheckedChange}
            />
        );
        await userEvent.click(screen.getByRole('switch'));
        expect(onCheckedChange).toHaveBeenCalledWith(true);
    });

    it('Space와 Enter로도 토글한다', async () => {
        const onCheckedChange = vi.fn();
        render(
            <Switch
                checked
                ariaLabel="알림"
                onCheckedChange={onCheckedChange}
            />
        );
        screen.getByRole('switch').focus();
        await userEvent.keyboard(' ');
        await userEvent.keyboard('{Enter}');
        expect(onCheckedChange).toHaveBeenCalledTimes(2);
        expect(onCheckedChange).toHaveBeenLastCalledWith(false);
    });

    it('저장 중(pending)에는 눌러도 부르지 않고 aria-busy·aria-disabled를 단다', async () => {
        const onCheckedChange = vi.fn();
        render(
            <Switch
                checked={false}
                pending
                ariaLabel="알림"
                onCheckedChange={onCheckedChange}
            />
        );
        const toggle = screen.getByRole('switch');
        await userEvent.click(toggle);
        expect(onCheckedChange).not.toHaveBeenCalled();
        expect(toggle).toHaveAttribute('aria-busy', 'true');
        expect(toggle).toHaveAttribute('aria-disabled', 'true');
        // 네이티브 disabled가 아니라 포커스를 지킨다.
        expect(toggle).not.toBeDisabled();
    });

    it('disabled면 네이티브 비활성이라 누를 수 없다', async () => {
        const onCheckedChange = vi.fn();
        render(
            <Switch
                checked={false}
                disabled
                ariaLabel="알림"
                onCheckedChange={onCheckedChange}
            />
        );
        await userEvent.click(screen.getByRole('switch'));
        expect(onCheckedChange).not.toHaveBeenCalled();
        expect(screen.getByRole('switch')).toBeDisabled();
    });

    it('locked는 모양만 바꾸고 누름은 그대로 onCheckedChange로 보낸다', async () => {
        const onCheckedChange = vi.fn();
        render(
            <Switch
                checked={false}
                locked
                ariaLabel="가입하면 사용"
                onCheckedChange={onCheckedChange}
            />
        );
        const toggle = screen.getByRole('switch');
        expect(toggle).toHaveClass('bg-secondary-800');
        await userEvent.click(toggle);
        expect(onCheckedChange).toHaveBeenCalledWith(true);
    });

    it('누를 높이를 44px로 넓히는 ::before를 트랙에 둔다', () => {
        render(
            <Switch
                checked={false}
                ariaLabel="알림"
                onCheckedChange={vi.fn()}
            />
        );
        // h-6(24px) 트랙 + 위아래 10px = 44px.
        expect(screen.getByRole('switch')).toHaveClass(
            'h-6',
            'before:-inset-y-2.5'
        );
    });
});
