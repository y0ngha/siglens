import type { Metadata } from 'next';
import { SITE_NAME, SITE_NAME_KO } from '@/shared/config/brand';
import type { Locale } from '@/shared/i18n/locales';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';
import {
    buildHubMetadata,
    localeAlternatesFrom,
    localeCanonical,
    localeOpenGraph,
    localePageRobots,
} from '@/shared/lib/seoAlternates';

/**
 * 헬퍼 도입 전 허브 라우트(economy·market·fear-greed)가 손으로 만들던 모양 그대로.
 * 이 기대값과 **완전히 같아야** 메타데이터·OG 출력이 바뀌지 않는다.
 *
 * 단 degraded의 canonical만은 의도적으로 바꿨다 — `null`이 아니라 self-canonical(hreflang 없음).
 */
async function legacyHubMetadata(
    locale: Locale,
    path: string,
    title: string,
    description: string,
    keywords: string[],
    degraded: boolean
): Promise<Metadata> {
    // 브랜드는 로케일 표기다(ko 시그렌즈, 그 외 SIGLENS) — 헬퍼를 거치지 않고 직접 적는다.
    const brand = locale === 'ko' ? SITE_NAME_KO : SITE_NAME;
    const fullTitle = `${title} | ${brand}`;
    return {
        title,
        description,
        keywords,
        alternates: degraded
            ? { canonical: localeCanonical(locale, path) }
            : await localeAlternatesFrom(Promise.resolve({ locale }), path),
        robots: degraded
            ? { index: false, follow: true }
            : localePageRobots(locale),
        openGraph: {
            title: fullTitle,
            description,
            url: localeCanonical(locale, path),
            siteName: brand,
            ...localeOpenGraph(locale),
            type: 'website',
            images: [
                {
                    url: '/og-image.png',
                    width: OG_IMAGE_WIDTH,
                    height: OG_IMAGE_HEIGHT,
                    alt: fullTitle,
                },
            ],
        },
        twitter: {
            card: 'summary_large_image',
            site: '@siglens_io',
            title: fullTitle,
            description,
            images: ['/og-image.png'],
        },
    };
}

describe('buildHubMetadata', () => {
    const cases: ReadonlyArray<[Locale, boolean]> = [
        ['ko', false],
        ['ko', true],
        ['en', false],
        ['en', true],
        ['ja', false],
        ['zh', true],
    ];

    it.each(cases)(
        '%s / degraded=%s: 헬퍼 도입 전 손으로 만든 메타데이터와 같다',
        async (locale, degraded) => {
            const keywords = ['시장 신호', 'market'];
            const actual = await buildHubMetadata({
                params: Promise.resolve({ locale }),
                locale,
                path: '/market/kr',
                title: '한국 시장 신호',
                description: '설명',
                keywords,
                degraded,
            });
            expect(actual).toEqual(
                await legacyHubMetadata(
                    locale,
                    '/market/kr',
                    '한국 시장 신호',
                    '설명',
                    keywords,
                    degraded
                )
            );
        }
    );

    it('degraded면 noindex·follow + self-canonical만 — hreflang·발견 링크는 싣지 않는다', async () => {
        const actual = await buildHubMetadata({
            params: Promise.resolve({ locale: 'ko' }),
            locale: 'ko',
            path: '/economy',
            title: 't',
            description: 'd',
            keywords: [],
            degraded: true,
            alternateTypes: {
                'application/rss+xml': 'https://siglens.io/rss.xml',
            },
        });
        expect(actual.alternates).toEqual({
            canonical: 'https://siglens.io/economy',
        });
        expect(actual.robots).toEqual({ index: false, follow: true });
    });

    it('image를 넘기면 og와 twitter 카드가 그 주소를 쓰고, 안 넘기면 공용 이미지다', async () => {
        const base = {
            params: Promise.resolve({ locale: 'ko' }),
            locale: 'ko',
            path: '/guide/macro',
            title: 't',
            description: 'd',
            keywords: [],
            degraded: false,
        } as const;
        const image = 'https://siglens.io/ko/guide/macro/opengraph-image';

        const withImage = await buildHubMetadata({ ...base, image });
        const without = await buildHubMetadata(base);

        expect(withImage.openGraph?.images).toEqual([
            expect.objectContaining({ url: image }),
        ]);
        expect(withImage.twitter?.images).toEqual([image]);
        expect(without.twitter?.images).toEqual(['/og-image.png']);
    });

    it('alternateTypes를 넘기면 발견 링크로 싣고, 안 넘기면 키 자체가 없다', async () => {
        const base = {
            params: Promise.resolve({ locale: 'ko' }),
            locale: 'ko',
            path: '/market',
            title: 't',
            description: 'd',
            keywords: [],
            degraded: false,
        } as const;
        const withTypes = await buildHubMetadata({
            ...base,
            alternateTypes: {
                'application/rss+xml': 'https://siglens.io/rss.xml',
            },
        });
        const without = await buildHubMetadata(base);

        expect(withTypes.alternates?.types).toEqual({
            'application/rss+xml': 'https://siglens.io/rss.xml',
        });
        expect(without.alternates).not.toHaveProperty('types');
    });

    it('absoluteTitle이면 <title>에 템플릿을 붙이지 않고, 소셜 카드 제목은 브랜드를 붙인다', async () => {
        const base = {
            params: Promise.resolve({ locale: 'ko' }),
            locale: 'ko',
            path: '/fear-greed',
            title: '미국 공포탐욕지수 24점(극심한 공포) 11월 6일 기준',
            description: 'd',
            keywords: [],
            degraded: false,
        } as const;
        const absolute = await buildHubMetadata({
            ...base,
            absoluteTitle: true,
        });
        const templated = await buildHubMetadata(base);

        expect(absolute.title).toEqual({ absolute: base.title });
        // 기본값(false)은 문자열이라 레이아웃 템플릿이 브랜드를 붙인다.
        expect(templated.title).toBe(base.title);
        const brandedTitle = `${base.title} | ${SITE_NAME_KO}`;
        expect((absolute.openGraph as { title?: string }).title).toBe(
            brandedTitle
        );
        expect((absolute.twitter as { title?: string }).title).toBe(
            brandedTitle
        );
    });
});
