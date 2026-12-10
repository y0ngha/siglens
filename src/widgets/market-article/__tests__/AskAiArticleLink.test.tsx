import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { BUTTON_OUTLINE, BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import ko from '../../../../messages/ko.json';
import { AskAiArticleLink } from '../AskAiArticleLink';

const copy = ko.widgets['market-article'].askAi;

describe('AskAiArticleLink', () => {
    it('질문을 미리 채워 ai.siglens.io로 새 탭에서 연다(자동 전송되지 않는다)', () => {
        renderWithIntl(
            <AskAiArticleLink
                question="2026년 12월 9일 미국 증시가 왜 그렇게 움직였는지 알려줘"
                localePrefix="/"
            />
        );

        const link = screen.getByRole('link', {
            name: `${copy.label} ${copy.newTab}`,
        });
        const href = new URL(link.getAttribute('href') ?? '');
        expect(`${href.origin}`).toBe(new URL(AI_SITE_URL).origin);
        expect(href.searchParams.get('q')).toBe(
            '2026년 12월 9일 미국 증시가 왜 그렇게 움직였는지 알려줘'
        );
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'nofollow noopener');
    });

    it('테두리 버튼이다: 채움 버튼 클래스가 없다', () => {
        renderWithIntl(<AskAiArticleLink question="질문" localePrefix="/" />);

        const link = screen.getByRole('link');
        for (const token of BUTTON_OUTLINE.split(' ').slice(0, 3)) {
            expect(link.className).toContain(token);
        }
        for (const token of BUTTON_PRIMARY.split(' ').filter(t =>
            t.startsWith('bg-')
        )) {
            expect(link.className).not.toContain(token);
        }
    });
});
