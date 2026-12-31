import { render, screen } from '@testing-library/react';
/**
 * `AskAiInlineLink` 렌더 계약 — 링크 대상(href)·새 탭 속성·식별 속성·접근성 이름.
 */
import { describe, it, expect } from 'vitest';
import { aiAskUrl } from '@/shared/config/aiHost';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { AskAiInlineLink } from '../ui/AskAiInlineLink';

/** 누를 때만 열리는 링크라 도착한 AI 화면이 질문을 바로 보낸다(`ask=1`). */
const SEND = { sendOnArrival: true } as const;

describe('AskAiInlineLink', () => {
    it('href가 aiAskUrl(localePrefix, question)과 같다 — 질문에 종목명과 티커가 들어간다', () => {
        render(<AskAiInlineLink name="애플" ticker="AAPL" localePrefix="/" />);

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            aiAskUrl(
                '/',
                '애플(AAPL) 지금 어떤 상황인지 종합적으로 알려줘',
                SEND
            )
        );
    });

    it('비기본 로케일에서는 접두 경로와 영어 질문이 href에 실린다', () => {
        renderWithIntl(
            <AskAiInlineLink name="Apple" ticker="AAPL" localePrefix="/en" />,
            {
                locale: 'en',
            }
        );

        const question = catalogTranslator('widgets.ask-ai-fab', 'en')(
            'question',
            { name: 'Apple (AAPL)' }
        );
        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            aiAskUrl('/en', question, SEND)
        );
    });

    it('봉 주기 라벨을 주면 그 차트의 추세와 지지선, 저항선을 묻는다', () => {
        render(
            <AskAiInlineLink
                name="애플"
                ticker="AAPL"
                localePrefix="/"
                timeframeLabel="1시간"
            />
        );

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            aiAskUrl(
                '/',
                '애플(AAPL) 1시간 차트에서 지금 추세와 지지선, 저항선 알려줘',
                SEND
            )
        );
    });

    it('새 탭으로 열리고 nofollow noopener이며 인라인 표식을 단다', () => {
        render(<AskAiInlineLink name="애플" ticker="AAPL" localePrefix="/" />);

        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'nofollow noopener');
        expect(link).toHaveAttribute('data-ask-ai-inline');
        // 떠 있는 버튼의 표식은 달지 않는다 — 달면 CSS가 자기 자신을 숨기고 배너도 막는다.
        expect(link).not.toHaveAttribute('data-ask-ai-fab');
    });

    it('접근성 이름에 보이는 라벨과 새 탭 안내가 들어가고 aria-label로 덮지 않는다', () => {
        render(<AskAiInlineLink name="애플" ticker="AAPL" localePrefix="/" />);

        const link = screen.getByRole('link');
        expect(link).not.toHaveAttribute('aria-label');
        expect(link).toHaveAccessibleName(/^AI에게 묻기 \(새 탭\)$/);
        expect(
            screen.getByText(koMessage('widgets.ask-ai-fab.newTab'))
        ).toHaveClass('sr-only');
    });

    it('고정 높이(min-h-11)와 포커스 링을 가진다', () => {
        render(<AskAiInlineLink name="애플" ticker="AAPL" localePrefix="/" />);

        expect(screen.getByRole('link')).toHaveClass(
            'min-h-11',
            'focus-visible:ring-2',
            'focus-visible:ring-primary-500'
        );
    });
});
