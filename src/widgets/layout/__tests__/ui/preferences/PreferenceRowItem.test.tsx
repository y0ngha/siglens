import { fireEvent, render, screen } from '@testing-library/react';
import { PreferenceRowItem } from '../../../ui/preferences/PreferenceRowItem';

function renderRow(isOpen: boolean, onToggle = vi.fn()) {
    return render(
        <PreferenceRowItem
            icon={<svg aria-hidden="true" />}
            label="테마"
            value="시스템 설정"
            isOpen={isOpen}
            onToggle={onToggle}
            rowId="row"
            panelId="panel"
        >
            <p>선택지</p>
        </PreferenceRowItem>
    );
}

describe('PreferenceRowItem', () => {
    it('접힌 동안 aria-expanded=false이고 패널도 aria-controls도 없다', () => {
        renderRow(false);

        const row = screen.getByRole('button');
        expect(row).toHaveAttribute('aria-expanded', 'false');
        // 없는 요소를 가리키는 참조는 잘못된 ARIA다(REACT.md#AX-7).
        expect(row).not.toHaveAttribute('aria-controls');
        expect(screen.queryByText('선택지')).not.toBeInTheDocument();
    });

    it('펼치면 패널을 그리고 aria-controls가 그 패널을 가리킨다', () => {
        renderRow(true);

        const row = screen.getByRole('button');
        expect(row).toHaveAttribute('aria-expanded', 'true');
        expect(row).toHaveAttribute('aria-controls', 'panel');
        expect(screen.getByText('선택지').closest('#panel')).not.toBeNull();
    });

    it('줄을 누르면 onToggle을 부른다', () => {
        const onToggle = vi.fn();
        renderRow(false, onToggle);

        fireEvent.click(screen.getByRole('button'));

        expect(onToggle).toHaveBeenCalledTimes(1);
    });

    it('이름과 현재 값 사이에 실제 공백이 있다', () => {
        // REACT.md#AX-4 — jsdom의 접근 이름 계산은 공백을 스스로 넣으므로 textContent로 본다.
        renderRow(false);

        expect(screen.getByRole('button').textContent).toBe('테마 시스템 설정');
    });
});
