import { getTranslations } from 'next-intl/server';
import { describe, expect, it } from 'vitest';
import { buildSymbolFundSeoContent } from '../seoSymbol';

const contentFor = async (
    locale: 'ko' | 'en' | 'ja' | 'zh',
    hasFundData: boolean
) =>
    buildSymbolFundSeoContent(
        'soxl',
        await getTranslations({ locale, namespace: 'shared.seo' }),
        {
            displayName: 'SOXL 표시명',
            koreanName: '반도체 3배',
            englishName: 'Semiconductor Bull 3X',
            locale,
            hasFundData,
        }
    );

describe('buildSymbolFundSeoContent', () => {
    it('한국어 제목은 이름과 티커 뒤에 구성 종목과 보수를 쓴다', async () => {
        const seo = await contentFor('ko', true);
        expect(seo.title).toBe('반도체 3배(SOXL) 구성 종목과 보수');
        expect(seo.url).toMatch(/\/SOXL\/fundamental$/);
        for (const word of ['SOXL 표시명', '구성 종목', '보수', '순자산'])
            expect(seo.description).toContain(word);
    });

    it('이름이 없으면 티커만 쓴다', async () => {
        const seo = buildSymbolFundSeoContent(
            'spy',
            await getTranslations({ locale: 'ko', namespace: 'shared.seo' }),
            { hasFundData: true }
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

    it('데이터가 없는 상장이면 제목과 키워드가 구성 종목과 보수를 약속하지 않는다', async () => {
        const seo = await contentFor('ko', false);
        expect(seo.title).toBe('반도체 3배(SOXL) 펀드 정보');
        expect(seo.description).toContain('SOXL 표시명');
        expect(seo.description).toContain('아직 제공하지 않습니다');
        expect(seo.keywords).toEqual(['SOXL']);
    });

    it.each(['en', 'ja', 'zh'] as const)(
        '%s에서도 데이터가 없는 상장의 제목과 설명이 따로 있다',
        async locale => {
            const [without, withData] = await Promise.all([
                contentFor(locale, false),
                contentFor(locale, true),
            ]);
            expect(without.title).not.toBe(withData.title);
            expect(without.description).not.toBe(withData.description);
            expect(without.description).toContain('SOXL');
        }
    );
});
