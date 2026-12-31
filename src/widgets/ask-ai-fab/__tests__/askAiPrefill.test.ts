/**
 * `resolveAskAiPrefill` — 프리필 질문 출처(`name`/`question`)별 분기.
 */
import { describe, it, expect, vi } from 'vitest';
import {
    askAiSubject,
    askAiTabOf,
    resolveAskAiPrefill,
} from '../utils/askAiPrefill';

describe('resolveAskAiPrefill', () => {
    it('name을 주면 문구 생성 콜백에 종목명과 티커를 넘긴 결과를 쓴다', () => {
        const format = vi.fn(
            (name: string, ticker: string) => `${name}/${ticker} 지금 어때?`
        );

        expect(
            resolveAskAiPrefill({ name: '애플', ticker: 'AAPL' }, format)
        ).toBe('애플/AAPL 지금 어때?');
        expect(format).toHaveBeenCalledExactlyOnceWith('애플', 'AAPL');
    });

    it('question을 주면 그 문장을 그대로 쓰고 콜백을 부르지 않는다', () => {
        const format = vi.fn((name: string) => name);

        expect(
            resolveAskAiPrefill({ question: '가이드: RSI. 설명해 줘' }, format)
        ).toBe('가이드: RSI. 설명해 줘');
        expect(format).not.toHaveBeenCalled();
    });

    it('빈 question도 질문으로 취급한다 — name 문구로 바꿔치지 않는다', () => {
        const format = vi.fn((name: string) => name);

        expect(resolveAskAiPrefill({ question: '' }, format)).toBe('');
        expect(format).not.toHaveBeenCalled();
    });
});

describe('askAiSubject', () => {
    const format = ({ name, ticker }: { name: string; ticker: string }) =>
        `${name}(${ticker})`;

    it('이름 뒤에 티커를 싣는다', () => {
        expect(askAiSubject('삼성전자', '005930.KS', format)).toBe(
            '삼성전자(005930.KS)'
        );
    });

    it.each([
        ['AAPL', 'AAPL'],
        [' aapl ', 'AAPL'],
        ['BTCUSD', 'btcusd'],
    ])('이름(%s)이 곧 티커(%s)면 티커만 쓴다', (name, ticker) => {
        expect(askAiSubject(name, ticker, format)).toBe(ticker);
    });
});

describe('askAiTabOf', () => {
    it.each([
        ['/AAPL/news', 'news'],
        ['/005930/fear-greed', 'fear-greed'],
        ['/AAPL/options', 'options'],
    ] as const)('%s → %s', (pathname, tab) => {
        expect(askAiTabOf(pathname)).toBe(tab);
    });

    it.each(['/AAPL', '/AAPL/overall', '/AAPL/position', '/', '/guide/rsi'])(
        '질문을 따로 두지 않는 경로(%s)는 null',
        pathname => {
            expect(askAiTabOf(pathname)).toBeNull();
        }
    );
});
