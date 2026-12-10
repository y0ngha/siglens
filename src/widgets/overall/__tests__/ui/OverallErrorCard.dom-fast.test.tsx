vi.mock('next/navigation', () => ({
    usePathname: () => '/AAPL/overall',
}));

import { fireEvent, render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OverallErrorCard } from '@/widgets/overall/ui/state-cards/OverallErrorCard';

describe('OverallErrorCard', () => {
    it('분석 실패는 이유를 알리고 채움 버튼 "다시 시도" 하나를 낸다', () => {
        const onRetry = vi.fn();
        render(
            <OverallErrorCard
                message="분석하는 중에 문제가 생겼어요."
                reason={{ kind: 'failed' }}
                onRetry={onRetry}
            />
        );

        expect(screen.getByRole('alert')).toHaveTextContent(
            '분석하는 중에 문제가 생겼어요.'
        );
        const retry = screen.getByRole('button', { name: '다시 시도' });
        expect(retry.className).toContain('bg-primary-600');
        fireEvent.click(retry);
        expect(onRetry).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('비회원이 하루 몫을 쓰면 다시 시도 대신 가입 링크를 낸다', () => {
        render(
            <OverallErrorCard
                message="새 분석 요청 한도에 도달했어요."
                reason={{ kind: 'rateLimited', offerSignup: true }}
                onRetry={vi.fn()}
            />
        );

        const signup = screen.getByRole('link', {
            name: koMessage('widgets.overall.errorCard.signup'),
        });
        expect(signup.getAttribute('href')).toContain('/signup');
        expect(signup.className).toContain('bg-primary-600');
        expect(
            screen.queryByRole('button', { name: '다시 시도' })
        ).not.toBeInTheDocument();
    });

    it('회원 한도·저장소 장애는 문구만 보이고 버튼을 내지 않는다', () => {
        render(
            <OverallErrorCard
                message="지금은 새 분석을 시작할 수 없어요. 잠시 후 다시 시도해 주세요."
                reason={{ kind: 'rateLimited', offerSignup: false }}
                onRetry={vi.fn()}
            />
        );

        expect(screen.getByRole('alert')).toHaveTextContent(
            '지금은 새 분석을 시작할 수 없어요.'
        );
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
        expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });
});
