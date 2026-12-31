import { screen, within } from '@testing-library/react';
/**
 * `AskAiQuestionChips` 렌더 계약 — 세 칩의 질문·링크 대상(바로 보내기)·새 탭 속성과 로케일별 문구.
 */
import { describe, expect, it } from 'vitest';
import { aiAskUrl } from '@/shared/config/aiHost';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { AskAiQuestionChips } from '../ui/AskAiQuestionChips';

const CHIP_KEYS = ['chipSupportBreak', 'chipNews', 'chipPeers'] as const;

describe('AskAiQuestionChips', () => {
    it('질문 칩 세 개를 링크로 그린다', () => {
        renderWithIntl(
            <AskAiQuestionChips name="애플" ticker="AAPL" localePrefix="/" />
        );

        expect(screen.getAllByRole('link')).toHaveLength(3);
    });

    it('각 칩은 종목명이 들어간 질문을 바로 보내는 시그렌즈 AI 주소(ask=1)를 새 탭으로 연다', () => {
        renderWithIntl(
            <AskAiQuestionChips name="애플" ticker="AAPL" localePrefix="/" />
        );
        const t = catalogTranslator('widgets.ask-ai-fab', 'ko');

        CHIP_KEYS.forEach((key, index) => {
            const link = screen.getAllByRole('link')[index];
            const question = t(key, { name: '애플(AAPL)' });
            expect(link).toHaveAttribute(
                'href',
                aiAskUrl('/', question, { sendOnArrival: true })
            );
            expect(link?.getAttribute('href')).toContain('&ask=1');
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute('rel', 'nofollow noopener');
            expect(link).toHaveTextContent(question);
        });
    });

    it('질문에 사고팔기를 묻는 말이 없다(UW-11)', () => {
        renderWithIntl(
            <AskAiQuestionChips name="애플" ticker="AAPL" localePrefix="/" />
        );

        for (const link of screen.getAllByRole('link'))
            expect(link.textContent).not.toMatch(
                /사야|살까|팔아|팔까|매수|매도/
            );
    });

    it('비기본 로케일에서는 접두 경로와 그 로케일의 질문이 href에 실린다', () => {
        renderWithIntl(
            <AskAiQuestionChips
                name="Apple"
                ticker="AAPL"
                localePrefix="/en"
            />,
            {
                locale: 'en',
            }
        );
        const t = catalogTranslator('widgets.ask-ai-fab', 'en');

        expect(screen.getAllByRole('link')[0]).toHaveAttribute(
            'href',
            aiAskUrl('/en', t('chipSupportBreak', { name: 'Apple (AAPL)' }), {
                sendOnArrival: true,
            })
        );
    });

    it.each([
        ['ko', '삼성전자(005930.KS)'],
        ['en', '삼성전자 (005930.KS)'],
        ['ja', '삼성전자（005930.KS）'],
        ['zh', '삼성전자（005930.KS）'],
    ] as const)(
        '%s: 세 질문 모두 이름 뒤 괄호에 티커를 싣는다(%s)',
        (locale, subject) => {
            renderWithIntl(
                <AskAiQuestionChips
                    name="삼성전자"
                    ticker="005930.KS"
                    localePrefix="/"
                />,
                { locale }
            );

            const links = screen.getAllByRole('link');
            expect(links).toHaveLength(3);
            for (const link of links)
                expect(link.textContent).toContain(subject);
        }
    );

    it('이름을 모르는 종목은 티커를 한 번만 쓴다', () => {
        renderWithIntl(
            <AskAiQuestionChips name="aapl" ticker="AAPL" localePrefix="/" />
        );

        for (const link of screen.getAllByRole('link'))
            expect(link.textContent?.match(/AAPL/gi)).toEqual(['AAPL']);
    });

    it('묶음에 이름이 있고 새 탭 안내를 숨긴 글로 단다', () => {
        renderWithIntl(
            <AskAiQuestionChips name="애플" ticker="AAPL" localePrefix="/" />
        );
        const t = catalogTranslator('widgets.ask-ai-fab', 'ko');
        const group = screen.getByRole('group', { name: t('chipGroupLabel') });

        expect(
            within(group).getAllByText(t('newTab'), { exact: false })
        ).toHaveLength(3);
    });
});
