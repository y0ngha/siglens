import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildDisplayName } from '@/entities/ticker/lib/ticker';
import type { Locale } from '@/shared/i18n/locales';
import type { AssetInfo } from '@/shared/lib/types';
import { symbolHeadingName } from '../ui/SymbolHeadingName';
import { SymbolPageHeading } from '../ui/SymbolPageHeading';

const NFLX: AssetInfo = {
    symbol: 'NFLX',
    name: 'Netflix Inc.',
    koreanName: '넷플릭스',
};
const SAMSUNG: AssetInfo = {
    symbol: '005930.KS',
    name: '005930.KS',
    koreanName: '삼성전자',
};

function renderHeading(
    assetInfo: AssetInfo | null,
    ticker: string,
    locale: Locale,
    sentence: (name: string) => string
) {
    const text = buildDisplayName(assetInfo, ticker, locale);
    render(
        <SymbolPageHeading
            name={symbolHeadingName(text, ticker, assetInfo?.koreanName)}
        >
            {sentence(text)}
        </SymbolPageHeading>
    );
    return { text, h1: screen.getByRole('heading', { level: 1 }) };
}

/** 모바일(sm 미만)에서 숨는 조각의 글자. */
function smOnlyText(h1: HTMLElement): string[] {
    return Array.from(h1.querySelectorAll('.max-sm\\:sr-only')).map(
        el => el.textContent ?? ''
    );
}

describe('SymbolPageHeading의 종목명', () => {
    const cases: [string, AssetInfo | null, string, Locale][] = [
        ['한국어명과 영문명', NFLX, 'NFLX', 'ko'],
        ['한국어명만', SAMSUNG, '005930.KS', 'ko'],
        ['영문 로케일', NFLX, 'NFLX', 'en'],
        ['일본어 로케일', NFLX, 'NFLX', 'ja'],
        ['자산 정보 없음', null, 'ZZZZ', 'ko'],
    ];

    it.each(cases)(
        '%s: DOM 글자는 buildDisplayName 문장 그대로다(SEO·스크린리더)',
        (_label, assetInfo, ticker, locale) => {
            const { text, h1 } = renderHeading(
                assetInfo,
                ticker,
                locale,
                n => `${n} 최신 뉴스와 어닝 일정`
            );
            expect(h1.textContent).toBe(`${text} 최신 뉴스와 어닝 일정`);
        }
    );

    it('한국어명이 있으면 영문명과 티커는 sm 이상에서만 보인다', () => {
        const { h1 } = renderHeading(
            NFLX,
            'NFLX',
            'ko',
            n => `${n} 최신 뉴스와 어닝 일정`
        );
        expect(smOnlyText(h1)).toEqual([', Netflix Inc.', ' (NFLX)']);
        // display:none(`hidden`)이면 스크린리더도 영문명·티커를 못 읽는다. 눈에만 숨기는 sr-only여야 한다.
        expect(h1.querySelector('.hidden')).toBeNull();
    });

    it('영문 로케일은 영문명을 남기고 티커만 접는다. 이름이 문장 뒤에 와도 그 자리만 바꾼다', () => {
        const { h1 } = renderHeading(
            NFLX,
            'NFLX',
            'en',
            n => `Latest news for ${n}`
        );
        expect(h1.textContent).toBe('Latest news for Netflix Inc. (NFLX)');
        expect(smOnlyText(h1)).toEqual([' (NFLX)']);
    });

    it('이름을 모르면 티커가 곧 이름이라 숨기지 않는다', () => {
        const { h1 } = renderHeading(null, 'ZZZZ', 'ko', n => `${n} 재무제표`);
        expect(smOnlyText(h1)).toEqual([]);
        expect(h1.textContent).toBe('ZZZZ 재무제표');
    });

    it('문장이 이름을 담지 않으면 문장을 그대로 그린다', () => {
        render(
            <SymbolPageHeading
                name={symbolHeadingName(
                    '넷플릭스, Netflix Inc. (NFLX)',
                    'NFLX',
                    '넷플릭스'
                )}
            >
                다른 제목
            </SymbolPageHeading>
        );
        const h1 = screen.getByRole('heading', { level: 1 });
        expect(h1.textContent).toBe('다른 제목');
        expect(smOnlyText(h1)).toEqual([]);
    });
});
