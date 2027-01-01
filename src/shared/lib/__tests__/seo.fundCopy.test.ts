import { getTranslations } from 'next-intl/server';
import { describe, expect, it } from 'vitest';
import { buildSymbolFundSeoContent } from '../seoSymbol';

const contentFor = async (locale: 'ko' | 'en' | 'ja' | 'zh') =>
    buildSymbolFundSeoContent(
        'soxl',
        await getTranslations({ locale, namespace: 'shared.seo' }),
        {
            displayName: 'SOXL 표시명',
            koreanName: '반도체 3배',
            englishName: 'Semiconductor Bull 3X',
            locale,
        }
    );

describe('buildSymbolFundSeoContent', () => {
    it('한국어 제목은 이름과 티커 뒤에 구성 종목과 보수를 쓴다', async () => {
        const seo = await contentFor('ko');
        expect(seo.title).toBe('반도체 3배(SOXL) 구성 종목과 보수');
        expect(seo.url).toMatch(/\/SOXL\/fundamental$/);
        for (const word of ['SOXL 표시명', '구성 종목', '보수', '순자산'])
            expect(seo.description).toContain(word);
    });

    it('이름이 없으면 티커만 쓴다', async () => {
        const seo = buildSymbolFundSeoContent(
            'spy',
            await getTranslations({ locale: 'ko', namespace: 'shared.seo' })
        );
        expect(seo.title).toBe('SPY 구성 종목과 보수');
        expect(seo.description).toContain('SPY');
        expect(seo.keywords).toEqual([
            'SPY',
            'SPY 구성 종목',
            'SPY 보수',
            'ETF 구성 종목',
            'ETF 보수',
        ]);
    });
});
