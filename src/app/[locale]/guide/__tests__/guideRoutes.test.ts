vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: vi.fn(),
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForBuildDegrade: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));
vi.mock('@/shared/lib/og', () => ({
    OG_IMAGE_WIDTH: 1200,
    OG_IMAGE_HEIGHT: 630,
}));
vi.mock('../_lib/loadGuideLiveSymbols', () => ({
    loadGuideLiveSymbols: vi.fn(async () => null),
}));
/** 뷰는 `views/guide` 스위트가 검사한다. 여기서는 라우트가 넘기는 props만 본다. */
vi.mock('@/views/guide/GuideHubPage', () => ({ GuideHubPage: () => null }));
vi.mock('@/views/guide/GuideCategoryPage', () => ({
    GuideCategoryPage: () => null,
}));
vi.mock('@/views/guide/GuideEntryPage', () => ({
    GuideEntryPage: () => null,
}));
vi.mock('@/views/guide/GuideUnavailablePage', () => ({
    GuideUnavailablePage: () => null,
}));

import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { CATALOG, guideEntry, RSI } from '@/__tests__/fixtures/guideFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import GuideEntryRoute, {
    generateMetadata as entryMetadata,
    generateStaticParams as entryStaticParams,
} from '@/app/[locale]/guide/[category]/[slug]/page';
import GuideCategoryRoute, {
    generateMetadata as categoryMetadata,
    generateStaticParams as categoryStaticParams,
} from '@/app/[locale]/guide/[category]/page';
import GuideHubRoute, {
    generateMetadata as hubMetadata,
} from '@/app/[locale]/guide/page';
import { loadGuideCatalog } from '@/entities/guide/api';
import type { GuideCatalog } from '@/entities/guide/types';
import { shortenRevalidateForBuildDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { SITE_URL } from '@/shared/lib/seo';
import { JsonLd } from '@/shared/ui/JsonLd';
import { GuideUnavailablePage } from '@/views/guide/GuideUnavailablePage';
import { HOWTO_COUNT_DISPLAY_MIN } from '@/views/guide/lib/guideCopy';
import ko from '../../../../../messages/ko.json';
import { loadGuideLiveSymbols } from '../_lib/loadGuideLiveSymbols';

const mockLoad = vi.mocked(loadGuideCatalog);

function setCatalog(catalog: GuideCatalog | null) {
    mockLoad.mockResolvedValue(catalog);
}

beforeEach(() => {
    vi.clearAllMocks();
    setCatalog(CATALOG);
});

const hubParams = (locale = 'ko') => ({ params: Promise.resolve({ locale }) });
const categoryParams = (category: string, locale = 'ko') => ({
    params: Promise.resolve({ locale, category }),
});
const entryParams = (category: string, slug: string, locale = 'ko') => ({
    params: Promise.resolve({ locale, category, slug }),
});

/** 트리에서 지정한 컴포넌트에 넘긴 props를 찾는다. */
function findProps(
    node: ReactNode,
    type: unknown
): Record<string, unknown> | undefined {
    if (Array.isArray(node)) {
        for (const child of node) {
            const found = findProps(child, type);
            if (found !== undefined) return found;
        }
        return undefined;
    }
    if (!isValidElement(node)) return undefined;
    if (node.type === type) return node.props as Record<string, unknown>;
    return findProps((node.props as { children?: ReactNode }).children, type);
}

/** 트리의 모든 `<JsonLd>`에 넘긴 `data`(비어 있는 것 포함). `collectJsonLdData`는 빈 payload를 건너뛴다. */
function jsonLdPayloads(node: ReactNode): unknown[] {
    if (Array.isArray(node)) return node.flatMap(jsonLdPayloads);
    if (!isValidElement(node)) return [];
    const props = node.props as { data?: unknown; children?: ReactNode };
    const self = node.type === JsonLd ? [props.data] : [];
    return [...self, ...jsonLdPayloads(props.children)];
}

describe('ISR 설정', () => {
    it('동적 세그먼트 라우트는 generateStaticParams가 빈 배열이다(on-demand ISR)', async () => {
        expect(await categoryStaticParams()).toEqual([]);
        expect(await entryStaticParams()).toEqual([]);
    });
});

describe('/guide', () => {
    it('ko는 색인하고 비-ko는 색인하지 않는다', async () => {
        expect((await hubMetadata(hubParams('ko'))).robots).toEqual(
            expect.objectContaining({ index: true })
        );
        expect((await hubMetadata(hubParams('en'))).robots).toEqual(
            expect.objectContaining({ index: false })
        );
    });

    it('제목·설명은 카탈로그 문구이고 설명에 항목 수가 들어간다', async () => {
        const metadata = await hubMetadata(hubParams());
        expect(metadata.title).toBe(ko.views.guide.hubSeoTitle);
        expect(metadata.description).toContain(String(CATALOG.entries.length));
    });

    const withHowtoEntries = (count: number) =>
        setCatalog({
            entries: [
                ...CATALOG.entries,
                ...Array.from({ length: count }, (_, i) =>
                    guideEntry({
                        slug: `howto-${i}`,
                        category: 'howto',
                        title: `실전 ${i}`,
                    })
                ),
            ],
        });

    it('실전 가이드가 기준 편수 이상이면 설명에 용어 수와 가이드 수를 따로 적는다', async () => {
        withHowtoEntries(HOWTO_COUNT_DISPLAY_MIN);
        const metadata = await hubMetadata(hubParams());
        expect(metadata.description).toBe(
            ko.views.guide.hubSeoDescriptionWithHowto
                .replace('{terms}', String(CATALOG.entries.length))
                .replace('{howto}', String(HOWTO_COUNT_DISPLAY_MIN))
        );
        const nodes = collectJsonLdData(await GuideHubRoute(hubParams()));
        const collection = nodes.find(n => n['@type'] === 'CollectionPage');
        expect(collection?.description).toBe(metadata.description);
    });

    it('실전 가이드가 기준 편수 미만이면 설명에 가이드 수를 적지 않는다', async () => {
        withHowtoEntries(HOWTO_COUNT_DISPLAY_MIN - 1);
        const metadata = await hubMetadata(hubParams());
        expect(metadata.description).toBe(
            ko.views.guide.hubSeoDescriptionWithHowtoNoCount.replace(
                '{terms}',
                String(CATALOG.entries.length)
            )
        );
    });

    it('색인 대상이 아닌 항목은 허브 설명의 수와 ItemList에서 뺀다', async () => {
        const baseline = await hubMetadata(hubParams());
        setCatalog({
            entries: [
                ...CATALOG.entries,
                guideEntry({ slug: 'thin', indexable: false }),
            ],
        });
        expect((await hubMetadata(hubParams())).description).toBe(
            baseline.description
        );
        const nodes = collectJsonLdData(await GuideHubRoute(hubParams()));
        const collection = nodes.find(n => n['@type'] === 'CollectionPage');
        const list = collection?.mainEntity as {
            numberOfItems: number;
            itemListElement: { url: string }[];
        };
        expect(list.numberOfItems).toBe(CATALOG.entries.length);
        expect(
            list.itemListElement.some(item => item.url.endsWith('/thin'))
        ).toBe(false);
    });

    it('canonical은 자기 자신이다', async () => {
        const metadata = await hubMetadata(hubParams());
        expect(metadata.alternates?.canonical).toBe(`${SITE_URL}/guide`);
    });

    it('CollectionPage + ItemList + BreadcrumbList를 싣는다', async () => {
        const nodes = collectJsonLdData(await GuideHubRoute(hubParams()));
        const collection = nodes.find(n => n['@type'] === 'CollectionPage');
        const list = collection?.mainEntity as {
            numberOfItems: number;
            itemListElement: { url: string }[];
        };
        expect(list.numberOfItems).toBe(CATALOG.entries.length);
        expect(list.itemListElement[1]?.url).toBe(
            `${SITE_URL}/guide/indicators/rsi`
        );
        expect(nodes.some(n => n['@type'] === 'BreadcrumbList')).toBe(true);
    });

    it('비-ko의 항목 URL은 로케일 접두사를 따른다', async () => {
        const nodes = collectJsonLdData(await GuideHubRoute(hubParams('en')));
        const collection = nodes.find(n => n['@type'] === 'CollectionPage');
        const list = collection?.mainEntity as {
            itemListElement: { url: string }[];
        };
        expect(list.itemListElement[0]?.url).toBe(
            `${SITE_URL}/en/guide/candlesticks/doji`
        );
    });

    describe('카탈로그를 못 읽으면', () => {
        beforeEach(() => setCatalog(null));

        it('500도 404도 아닌 안내 화면을 내고 revalidate를 낮춘다', async () => {
            const tree = await GuideHubRoute(hubParams());
            expect(isValidElement(tree) && tree.type).toBe(
                GuideUnavailablePage
            );
            expect(shortenRevalidateForBuildDegrade).toHaveBeenCalledTimes(1);
        });

        it('메타데이터는 noindex이고 자기 자신을 canonical로 둔다', async () => {
            const metadata = await hubMetadata(hubParams());
            expect(metadata.robots).toEqual({ index: false, follow: true });
            expect(metadata.alternates?.canonical).toBe(`${SITE_URL}/guide`);
            expect(metadata.alternates?.languages).toBeUndefined();
        });
    });
});

describe('/guide/[category]', () => {
    it('모르는 분류는 404다', async () => {
        await expect(
            GuideCategoryRoute(categoryParams('nope'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(categoryMetadata(categoryParams('nope'))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
    });

    it('항목이 없는 분류는 404다(메타데이터·본문 모두) — 카탈로그를 못 읽은 경우와 다르다', async () => {
        await expect(
            GuideCategoryRoute(categoryParams('howto'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(categoryMetadata(categoryParams('howto'))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        setCatalog(null);
        await expect(
            categoryMetadata(categoryParams('howto'))
        ).resolves.toBeDefined();
    });

    it('분류마다 설명이 다르다', async () => {
        setCatalog({
            entries: [
                ...CATALOG.entries,
                guideEntry({
                    slug: 'breakout',
                    category: 'strategies',
                    title: '브레이크아웃',
                }),
                guideEntry({
                    slug: 'double-bottom',
                    category: 'chart-patterns',
                    title: '이중바닥',
                }),
            ],
        });
        const descriptions = await Promise.all(
            ['candlesticks', 'chart-patterns', 'indicators', 'strategies'].map(
                async category =>
                    (await categoryMetadata(categoryParams(category)))
                        .description
            )
        );
        expect(new Set(descriptions).size).toBe(4);
    });

    it('시장 용어 해설 허브만 자기 공유 이미지를 가리키고 다른 분류는 공용 이미지다', async () => {
        setCatalog({
            entries: [
                ...CATALOG.entries,
                guideEntry({ slug: 'macro-0', category: 'macro' }),
            ],
        });

        expect(
            (await categoryMetadata(categoryParams('macro'))).twitter?.images
        ).toEqual([`${SITE_URL}/ko/guide/macro/opengraph-image`]);
        expect(
            (await categoryMetadata(categoryParams('indicators'))).twitter
                ?.images
        ).toEqual(['/og-image.png']);
    });

    it('분류 제목·설명과 canonical을 낸다', async () => {
        const metadata = await categoryMetadata(categoryParams('indicators'));
        expect(metadata.title).toBe(ko.views.guide.categorySeoTitleIndicators);
        expect(metadata.description).toContain(
            ko.views.guide.categoryIndicators
        );
        expect(metadata.alternates?.canonical).toBe(
            `${SITE_URL}/guide/indicators`
        );
    });

    it('ItemList에는 그 분류의 항목만 싣는다', async () => {
        const nodes = collectJsonLdData(
            await GuideCategoryRoute(categoryParams('indicators'))
        );
        const collection = nodes.find(n => n['@type'] === 'CollectionPage');
        const list = collection?.mainEntity as { numberOfItems: number };
        expect(list.numberOfItems).toBe(2);
    });

    it('브레드크럼은 허브 › 분류 순서다', async () => {
        const nodes = collectJsonLdData(
            await GuideCategoryRoute(categoryParams('indicators'))
        );
        const crumbs = nodes.find(n => n['@type'] === 'BreadcrumbList')
            ?.itemListElement as { name: string }[];
        expect(crumbs.map(c => c.name)).toEqual([
            '시그렌즈',
            ko.views.guide.hubTitle,
            ko.views.guide.categoryIndicators,
        ]);
    });

    describe('시장 용어 해설 허브(감사를 통과한 글이 3편 이상일 때만 색인)', () => {
        const macroEntries = (count: number) =>
            Array.from({ length: count }, (_, index) =>
                guideEntry({ slug: `macro-${index}`, category: 'macro' })
            );

        it('SEO 점검에 걸려 noindex인 글은 허브 문턱에 세지 않는다', async () => {
            setCatalog({
                entries: [
                    ...CATALOG.entries,
                    ...macroEntries(2),
                    guideEntry({
                        slug: 'macro-thin',
                        category: 'macro',
                        indexable: false,
                    }),
                ],
            });

            expect(
                (await categoryMetadata(categoryParams('macro'))).robots
            ).toEqual({ index: false, follow: true });
        });

        it('2편이면 noindex이고 3편이면 색인한다', async () => {
            setCatalog({ entries: [...CATALOG.entries, ...macroEntries(2)] });
            expect(
                (await categoryMetadata(categoryParams('macro'))).robots
            ).toEqual({ index: false, follow: true });

            setCatalog({ entries: [...CATALOG.entries, ...macroEntries(3)] });
            expect(
                (await categoryMetadata(categoryParams('macro'))).robots
            ).toEqual(expect.objectContaining({ index: true }));
        });

        it('noindex인 허브(2편)는 CollectionPage를 내지 않고 색인 허브(3편)는 낸다', async () => {
            const types = async () =>
                collectJsonLdData(
                    await GuideCategoryRoute(categoryParams('macro'))
                ).map(n => n['@type']);

            setCatalog({ entries: [...CATALOG.entries, ...macroEntries(2)] });
            expect(await types()).not.toContain('CollectionPage');

            setCatalog({ entries: [...CATALOG.entries, ...macroEntries(3)] });
            expect(await types()).toContain('CollectionPage');
        });

        it('브레드크럼은 차트 가이드 마디 없이 홈 › 분류다', async () => {
            setCatalog({ entries: [...CATALOG.entries, ...macroEntries(3)] });
            const nodes = collectJsonLdData(
                await GuideCategoryRoute(categoryParams('macro'))
            );
            const crumbs = nodes.find(n => n['@type'] === 'BreadcrumbList')
                ?.itemListElement as { name: string }[];
            expect(crumbs.map(c => c.name)).toEqual([
                '시그렌즈',
                ko.views.guide.categoryMacro,
            ]);
        });
    });

    it('카탈로그를 못 읽으면 안내 화면 + noindex다', async () => {
        setCatalog(null);
        const tree = await GuideCategoryRoute(categoryParams('indicators'));
        expect(isValidElement(tree) && tree.type).toBe(GuideUnavailablePage);
        expect(
            (await categoryMetadata(categoryParams('indicators'))).robots
        ).toEqual({ index: false, follow: true });
    });
});

describe('/guide/[category]/[slug]', () => {
    it('없는 slug와 분류가 어긋난 slug는 404다', async () => {
        await expect(
            GuideEntryRoute(entryParams('indicators', 'ghost'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(
            GuideEntryRoute(entryParams('candlesticks', 'rsi'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(
            entryMetadata(entryParams('candlesticks', 'rsi'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('메타데이터는 DB의 seoTitle·seoDescription이다', async () => {
        const metadata = await entryMetadata(entryParams('indicators', 'rsi'));
        expect(metadata.title).toBe(RSI.seoTitle);
        expect(metadata.description).toBe(RSI.seoDescription);
        expect(metadata.alternates?.canonical).toBe(
            `${SITE_URL}/guide/indicators/rsi`
        );
        expect(metadata.robots).toEqual(
            expect.objectContaining({ index: true })
        );
    });

    describe('생성 해설(감사를 통과해 카탈로그에 든 것만 공개)', () => {
        it('감사를 통과한 생성 해설(카탈로그에 있음)은 ko에서 색인한다', async () => {
            const audited = guideEntry({ slug: 'fomc', category: 'macro' });
            setCatalog({ entries: [...CATALOG.entries, audited] });

            const metadata = await entryMetadata(entryParams('macro', 'fomc'));

            expect(metadata.robots).toEqual(
                expect.objectContaining({ index: true })
            );
        });

        it('감사는 통과했지만 SEO 점검에 걸린 해설은 열려 있되 noindex이고 글 JSON-LD(TechArticle)는 내지 않는다', async () => {
            const thin = guideEntry({
                slug: 'thin',
                category: 'macro',
                indexable: false,
            });
            setCatalog({ entries: [...CATALOG.entries, thin] });

            const metadata = await entryMetadata(entryParams('macro', 'thin'));
            const nodes = collectJsonLdData(
                await GuideEntryRoute(entryParams('macro', 'thin'))
            );

            expect(metadata.robots).toEqual(
                expect.objectContaining({ index: false, follow: true })
            );
            expect(nodes.some(n => n['@type'] === 'TechArticle')).toBe(false);
            expect(nodes.some(n => n['@type'] === 'BreadcrumbList')).toBe(true);
        });

        it('글 JSON-LD를 내지 않는 항목은 빈 JsonLd 스크립트(`null`)도 그리지 않는다', async () => {
            const thin = guideEntry({
                slug: 'thin',
                category: 'macro',
                indexable: false,
            });
            setCatalog({ entries: [...CATALOG.entries, thin] });

            const payloads = jsonLdPayloads(
                await GuideEntryRoute(entryParams('macro', 'thin'))
            );

            expect(payloads.filter(data => data == null)).toEqual([]);
        });

        it('카탈로그에 없는 해설(감사 전·감사 실패·내린 글)은 404다', async () => {
            await expect(
                entryMetadata(entryParams('macro', 'cpi'))
            ).rejects.toThrow('NEXT_NOT_FOUND');
            await expect(
                GuideEntryRoute(entryParams('macro', 'cpi'))
            ).rejects.toThrow('NEXT_NOT_FOUND');
        });
    });

    it('비-ko 로케일은 noindex이고 canonical에 접두사가 붙는다', async () => {
        const metadata = await entryMetadata(
            entryParams('indicators', 'rsi', 'en')
        );
        expect(metadata.robots).toEqual(
            expect.objectContaining({ index: false })
        );
        expect(metadata.alternates?.canonical).toBe(
            `${SITE_URL}/en/guide/indicators/rsi`
        );
    });

    it('항목 소셜 카드는 og:type이 article이다', async () => {
        const metadata = await entryMetadata(entryParams('indicators', 'rsi'));
        expect(metadata.openGraph).toMatchObject({ type: 'article' });
    });

    it('분류 허브 소셜 카드는 og:type이 website다', async () => {
        const metadata = await categoryMetadata(categoryParams('indicators'));
        expect(metadata.openGraph).toMatchObject({ type: 'website' });
    });

    it('소셜 카드 제목에는 브랜드를 붙인다', async () => {
        const metadata = await entryMetadata(entryParams('indicators', 'rsi'));
        expect(metadata.openGraph?.title).toBe(`${RSI.seoTitle} | 시그렌즈`);
    });

    describe('JSON-LD', () => {
        it('TechArticle의 dateModified는 항목의 updatedAt이다', async () => {
            const nodes = collectJsonLdData(
                await GuideEntryRoute(entryParams('indicators', 'rsi'))
            );
            const article = nodes.find(n => n['@type'] === 'TechArticle');
            expect(article?.dateModified).toBe(RSI.updatedAt);
            expect(article?.headline).toBe('RSI');
            expect(article?.url).toBe(`${SITE_URL}/guide/indicators/rsi`);
            expect(article?.inLanguage).toBe('ko');
            expect(article).not.toHaveProperty('datePublished');
            expect(article?.image).toBe(`${SITE_URL}/og-image.png`);
            expect(article?.author).toMatchObject({
                '@type': 'Person',
                name: expect.any(String),
                url: `${SITE_URL}/about`,
            });
        });

        it('번역이 없어 ko 본문을 보여 주면 inLanguage는 ko다', async () => {
            setCatalog({
                entries: [guideEntry({ slug: 'rsi', isFallback: true })],
            });
            const nodes = collectJsonLdData(
                await GuideEntryRoute(entryParams('indicators', 'rsi', 'en'))
            );
            expect(
                nodes.find(n => n['@type'] === 'TechArticle')?.inLanguage
            ).toBe('ko');
        });

        it('FAQPage는 화면에 보이는 FAQ와 같은 질문·답변을 싣는다', async () => {
            const nodes = collectJsonLdData(
                await GuideEntryRoute(entryParams('indicators', 'rsi'))
            );
            const faq = nodes.find(n => n['@type'] === 'FAQPage');
            const entities = faq?.mainEntity as {
                name: string;
                acceptedAnswer: { text: string };
            }[];
            expect(entities.map(e => [e.name, e.acceptedAnswer.text])).toEqual(
                RSI.faq.map(item => [item.q, item.a])
            );
        });

        it('FAQ가 없으면 FAQPage를 내지 않는다', async () => {
            const nodes = collectJsonLdData(
                await GuideEntryRoute(entryParams('indicators', 'macd'))
            );
            expect(nodes.some(n => n['@type'] === 'FAQPage')).toBe(false);
        });

        it('브레드크럼은 허브 › 분류 › 항목이고 화면 브레드크럼과 이름이 같다', async () => {
            const nodes = collectJsonLdData(
                await GuideEntryRoute(entryParams('indicators', 'rsi'))
            );
            const crumbs = nodes.find(n => n['@type'] === 'BreadcrumbList')
                ?.itemListElement as { name: string; item: string }[];
            expect(crumbs.map(c => c.name)).toEqual([
                '시그렌즈',
                ko.views.guide.hubTitle,
                ko.views.guide.categoryIndicators,
                'RSI',
            ]);
            expect(crumbs[3]?.item).toBe(`${SITE_URL}/guide/indicators/rsi`);
        });
    });

    it('뷰에 해당 항목과 같은 로케일의 카탈로그를 넘긴다', async () => {
        const { GuideEntryPage } = await import('@/views/guide/GuideEntryPage');
        const props = findProps(
            await GuideEntryRoute(entryParams('indicators', 'rsi')),
            GuideEntryPage
        );
        expect(props?.entry).toBe(RSI);
        expect(props?.catalog).toBe(CATALOG.entries);
        expect(mockLoad).toHaveBeenCalledWith('ko');
    });

    it('라이브 종목 로더 결과를 뷰에 그대로 넘긴다', async () => {
        const groups = [{ market: 'us' as const, rows: [] }];
        vi.mocked(loadGuideLiveSymbols).mockResolvedValueOnce(groups);
        const { GuideEntryPage } = await import('@/views/guide/GuideEntryPage');
        const props = findProps(
            await GuideEntryRoute(entryParams('indicators', 'rsi')),
            GuideEntryPage
        );
        expect(loadGuideLiveSymbols).toHaveBeenCalledWith(RSI, CATALOG.entries);
        expect(props?.liveSymbols).toBe(groups);
    });

    it('로더가 null(오프라인·실패)이면 liveSymbols는 null이다', async () => {
        const { GuideEntryPage } = await import('@/views/guide/GuideEntryPage');
        const props = findProps(
            await GuideEntryRoute(entryParams('indicators', 'rsi')),
            GuideEntryPage
        );
        expect(props?.liveSymbols).toBeNull();
    });

    it('신호 페이지가 설명 문서로 삼는 항목에는 그 신호마다 과거 기록 표를 넘긴다', async () => {
        const { GuideEntryPage } = await import('@/views/guide/GuideEntryPage');
        const props = findProps(
            await GuideEntryRoute(entryParams('indicators', 'rsi', 'en')),
            GuideEntryPage
        );
        const records = props?.signalRecords as ReactElement<{
            signalType: string;
            locale: string;
        }>[];
        expect(records.map(node => node.props.signalType)).toEqual([
            'rsi_oversold',
            'rsi_overbought',
        ]);
        expect(records.map(node => node.props.locale)).toEqual(['en', 'en']);
    });

    it('신호 페이지가 가리키지 않는 항목에는 과거 기록 표가 없다', async () => {
        const { GuideEntryPage } = await import('@/views/guide/GuideEntryPage');
        const props = findProps(
            await GuideEntryRoute(entryParams('candlesticks', 'doji')),
            GuideEntryPage
        );
        expect(props?.signalRecords).toEqual([]);
    });

    describe('카탈로그를 못 읽으면', () => {
        beforeEach(() => setCatalog(null));

        it('404가 아니라 안내 화면이다', async () => {
            const tree = await GuideEntryRoute(
                entryParams('indicators', 'rsi')
            );
            expect(isValidElement(tree) && tree.type).toBe(
                GuideUnavailablePage
            );
            expect(shortenRevalidateForBuildDegrade).toHaveBeenCalledTimes(1);
        });

        it('메타데이터는 noindex이고 이 URL을 canonical로 둔다', async () => {
            const metadata = await entryMetadata(
                entryParams('indicators', 'rsi')
            );
            expect(metadata.robots).toEqual({ index: false, follow: true });
            expect(metadata.alternates?.canonical).toBe(
                `${SITE_URL}/guide/indicators/rsi`
            );
        });
    });
});
