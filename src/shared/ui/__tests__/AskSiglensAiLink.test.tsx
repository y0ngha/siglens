import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { BUTTON_OUTLINE, BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import ko from '../../../../messages/ko.json';
import {
    ASK_SIGLENS_AI_MAX_QUESTIONS,
    AskSiglensAiLink,
} from '../AskSiglensAiLink';

const copy = ko.shared.ui.AskSiglensAiLink;

const Q1 = '2026년 12월 9일 미국 증시가 왜 그렇게 움직였는지 알려줘';
const Q2 = '2026년 12월 9일 기술 섹터가 왜 빠졌는지 알려줘';
const Q3 = '다음 FOMC 금리 결정, 시장 확률은 어때?';

describe('AskSiglensAiLink', () => {
    it('질문마다 ai.siglens.io 링크를 새 탭으로 열고, 누를 때만 열리므로 도착하면 바로 보내게 한다(ask=1)', () => {
        renderWithIntl(
            <AskSiglensAiLink questions={[Q1, Q2, Q3]} localePrefix="/" />
        );

        const links = screen.getAllByRole('link');
        expect(links).toHaveLength(3);
        expect(
            links.map(link =>
                new URL(link.getAttribute('href') ?? '').searchParams.get('q')
            )
        ).toEqual([Q1, Q2, Q3]);
        for (const link of links) {
            const href = new URL(link.getAttribute('href') ?? '');
            expect(href.origin).toBe(new URL(AI_SITE_URL).origin);
            expect(href.searchParams.get('ask')).toBe('1');
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'nofollow noopener');
        }
    });

    it('링크 이름은 질문과 "(새 탭)"이고, 그룹 라벨이 위에 보인다', () => {
        renderWithIntl(<AskSiglensAiLink questions={[Q1]} localePrefix="/" />);

        expect(
            screen.getByRole('link', { name: `${Q1} ${copy.newTab}` })
        ).toBeInTheDocument();
        expect(screen.getByText(copy.label)).toBeInTheDocument();
    });

    it(`질문은 ${ASK_SIGLENS_AI_MAX_QUESTIONS}개까지만 그리고 같은 질문은 한 번만 그린다`, () => {
        renderWithIntl(
            <AskSiglensAiLink
                questions={[Q1, Q1, Q2, Q3, '네 번째 질문']}
                localePrefix="/"
            />
        );

        const list = screen.getByRole('list');
        expect(within(list).getAllByRole('link')).toHaveLength(
            ASK_SIGLENS_AI_MAX_QUESTIONS
        );
        expect(screen.queryByText('네 번째 질문')).not.toBeInTheDocument();
    });

    it('질문이 없으면 아무것도 그리지 않는다', () => {
        const { container } = renderWithIntl(
            <AskSiglensAiLink questions={[]} localePrefix="/" />
        );

        expect(container).toBeEmptyDOMElement();
    });

    it('테두리 칩이다: 채움 버튼 클래스가 없다', () => {
        renderWithIntl(<AskSiglensAiLink questions={[Q1]} localePrefix="/" />);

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
