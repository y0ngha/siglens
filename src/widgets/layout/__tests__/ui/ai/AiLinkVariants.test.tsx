import { render, screen } from '@testing-library/react';
import {
    AiAskLink,
    AiIconLink,
    AiTextLink,
    AiWordmarkLink,
} from '../../../ui/ai/AiLinkVariants';

const base = {
    href: 'https://ai.example.com/',
    brandLabel: '시그렌즈 AI',
};

describe('AI 진입 링크 변형', () => {
    it('text는 보이는 글자가 이름이고 aria-label이 없다', () => {
        render(<AiTextLink {...base} onAiHost={false} className="x" />);

        const link = screen.getByRole('link', { name: '시그렌즈 AI' });
        expect(link).not.toHaveAttribute('aria-label');
        expect(link).toHaveClass('x');
    });

    it('wordmark의 이름은 로케일 제품명 + Beta이고 보이는 "AI"를 포함한다', () => {
        render(<AiWordmarkLink {...base} onAiHost={false} />);

        const link = screen.getByRole('link', { name: '시그렌즈 AI Beta' });
        expect(link.textContent).toContain('AI');
    });

    /** 모든 화면에 나오는 자리라 채움이 아니라 테두리 버튼이다(UX.md#UX-2). */
    it('ask는 보이는 행동 문구가 이름이고 테두리 버튼 모양이다', () => {
        render(<AiAskLink {...base} label="AI에게 묻기" onAiHost={false} />);

        const link = screen.getByRole('link', { name: 'AI에게 묻기' });
        expect(link).not.toHaveAttribute('aria-label');
        expect(link).not.toHaveAttribute('translate');
        expect(link).toHaveClass('border', 'border-border-control');
        expect(link).not.toHaveClass('bg-primary-600');
    });

    /** 모바일 헤더 줄의 고스트 아이콘 링크: 채움·테두리 없음, 이름은 aria-label. */
    it('icon은 aria-label이 이름이고 채움·테두리 없는 고스트다', () => {
        render(<AiIconLink {...base} label="AI에게 묻기" onAiHost={false} />);

        const link = screen.getByRole('link', { name: 'AI에게 묻기' });
        expect(link).toHaveAttribute('aria-label', 'AI에게 묻기');
        expect(link).toHaveClass('size-10', 'rounded-lg');
        expect(link).not.toHaveClass('border', 'bg-primary-600');
    });

    it.each([
        ['text', AiTextLink],
        ['wordmark', AiWordmarkLink],
        [
            'icon',
            (props: React.ComponentProps<typeof AiTextLink>) => (
                <AiIconLink {...props} label="AI에게 묻기" />
            ),
        ],
        [
            'ask',
            (props: React.ComponentProps<typeof AiTextLink>) => (
                <AiAskLink {...props} label="AI에게 묻기" />
            ),
        ],
    ])('%s는 ai 호스트에서만 aria-current="page"', (_name, Variant) => {
        const { rerender } = render(<Variant {...base} onAiHost />);
        expect(screen.getByRole('link')).toHaveAttribute(
            'aria-current',
            'page'
        );

        rerender(<Variant {...base} onAiHost={false} />);
        expect(screen.getByRole('link')).not.toHaveAttribute('aria-current');
    });
});
