import { render, screen, fireEvent } from '@testing-library/react';
import { IosInstallModal } from '@/features/pwa-install/ui/IosInstallModal';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('IosInstallModal', () => {
    it('3단계 안내가 모두 렌더된다', () => {
        render(<IosInstallModal onClose={vi.fn()} />);
        expect(
            screen.getByText(
                koMessage('features.pwa-install.iosStep.step1Title')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('features.pwa-install.iosStep.step2Title')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('features.pwa-install.iosStep.step3Title')
            )
        ).toBeInTheDocument();
    });

    it('닫기(×) 버튼 클릭 → onClose 호출', () => {
        const onClose = vi.fn();
        render(<IosInstallModal onClose={onClose} />);
        fireEvent.click(screen.getByRole('button', { name: '닫기' }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('backdrop 클릭 → onClose 호출', () => {
        const onClose = vi.fn();
        render(<IosInstallModal onClose={onClose} />);
        fireEvent.click(screen.getByTestId('modal-backdrop'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('모달 콘텐츠 클릭 → onClose 호출 안 됨 (이벤트 버블 차단)', () => {
        const onClose = vi.fn();
        render(<IosInstallModal onClose={onClose} />);
        fireEvent.click(screen.getByRole('dialog'));
        expect(onClose).not.toHaveBeenCalled();
    });

    it('Escape 키 → onClose 호출', () => {
        const onClose = vi.fn();
        render(<IosInstallModal onClose={onClose} />);
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('mount시 모달 내부의 첫 번째 focusable(닫기 버튼)에 포커스가 이동한다', () => {
        const trigger = document.createElement('button');
        trigger.setAttribute('data-testid', 'trigger');
        document.body.appendChild(trigger);
        trigger.focus();
        expect(document.activeElement).toBe(trigger);

        render(<IosInstallModal onClose={vi.fn()} />);
        expect(document.activeElement).toBe(
            screen.getByRole('button', { name: '닫기' })
        );
        document.body.removeChild(trigger);
    });

    it('unmount시 trigger 요소로 포커스가 복원된다', () => {
        const trigger = document.createElement('button');
        document.body.appendChild(trigger);
        trigger.focus();

        const { unmount } = render(<IosInstallModal onClose={vi.fn()} />);
        // Sanity check: focus moved into modal.
        expect(document.activeElement).toBe(
            screen.getByRole('button', { name: '닫기' })
        );
        unmount();
        expect(document.activeElement).toBe(trigger);
        document.body.removeChild(trigger);
    });
});
