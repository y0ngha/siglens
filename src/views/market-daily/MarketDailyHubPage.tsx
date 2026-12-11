import { getTranslations } from 'next-intl/server';
import { marketDailyPathOf } from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { MarketWrapMailCard } from '@/features/mail-alert/ui/MarketWrapMailCard';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { formatKoreanDate } from '@/shared/lib/legal';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { LatestMarketArticleCard } from '@/widgets/market-article/LatestMarketArticleCard';

interface MarketDailyHubPageProps {
    readonly locale: Locale;
    /** 미국·한국의 장 마감 글과 장 시작 전 글, 최신순. 비면 빈 화면이다. */
    readonly items: readonly MarketArticleListItem[];
}

function itemDate(item: Pick<MarketArticleListItem, 'sessionDate'>): string {
    return formatKoreanDate(new Date(item.sessionDate), DEFAULT_LOCALE);
}

type HubTranslator = Awaited<ReturnType<typeof getHubTranslator>>;

function getHubTranslator() {
    return getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
}

/**
 * 목록 한 줄의 보조 문구. 장 마감 글은 날짜(표만 있으면 그 안내), 장 시작 전 글은 "개장 전"을 붙여 같은 날짜의 두 글을
 * 가른다. 번역 키는 리터럴로 부른다(`i18n:extract`가 변수로 건넨 키를 못 본다, `I18N.md#I18-18`).
 */
function itemCaption(item: MarketArticleListItem, t: HubTranslator): string {
    const date = itemDate(item);
    const dataOnly = item.status === 'data_only';
    if (item.kind === 'preopen')
        return dataOnly
            ? t('hubItemPreopenDataOnly', { date })
            : t('hubItemPreopen', { date });
    return dataOnly ? t('hubItemDataOnly', { date }) : date;
}

/**
 * `/market/daily` — 최신 글(미국·한국, 장 마감 또는 장 시작 전)과 지난 글 목록. 시장은 글 제목이 말한다(`미국 증시 마감`, `코스피 마감`).
 *
 * 화면의 한 가지는 "가장 최근 시황 읽기"라 최신 글을 카드로 앞에 두고 나머지는 날짜순 목록이다. 이 페이지에는 광고가
 * 없다(목록 화면이고 첫 화면 위에 두지 않기로 했다). 글이 하나도 없으면 한 문장과 `/market` 링크로 끝난다(`UX.md#UX-4`) —
 * 이때 라우트가 noindex를 건다.
 *
 * 최신 글 카드 아래, 지난 글 목록 위에 아침 메일 카드(`MarketWrapMailCard`)가 있다. 한국어 화면에서만 나오고 이 화면의 유일한 채움 버튼이다. 카드는 열릴 때 늦게 나타나므로 첫 화면 밖에 둬 레이아웃이 밀리지 않게 한다(`DS-5`). 글이 없는 화면에는 두지 않는다.
 *
 * 글 제목과 목록 문구는 한국어 원문이라 `lang="ko"` 영역에 둔다(문구는 화면 로케일이 아니라 기본 로케일로 읽는다). 최신 글 카드의
 * 라벨만 화면 로케일을 따르므로 그 영역 밖에 둔다.
 */
export async function MarketDailyHubPage({
    locale,
    items,
}: MarketDailyHubPageProps) {
    const t = await getHubTranslator();
    // 카드는 두 종류를 합친 가장 최신 글이다. 마감 글이 아직 없어도 장 시작 전 글이 있으면 그 글이 카드가 된다.
    const [latest, ...earlier] = items;

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[{ label: t('hubTitle') }]}
            />
            <div className={READING_COLUMN_CLASSES}>
                <div lang="ko">
                    <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                        {t('hubTitle')}
                    </h1>
                    <p className="mt-2 text-sm text-secondary-300">
                        {t('hubIntro')}
                    </p>
                </div>

                {latest === undefined ? (
                    <div lang="ko" className="mt-8">
                        <p className="text-sm text-secondary-300">
                            {t('hubEmpty')}
                        </p>
                        <Link
                            href="/market"
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('hubEmptyLink')}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* 카드 라벨은 화면 로케일을 따르므로 `lang="ko"` 영역 밖에 둔다(카드가 제목·요약에만 `lang="ko"`를 단다). */}
                        <div className="mt-8">
                            <LatestMarketArticleCard
                                article={latest}
                                variant="card"
                            />
                        </div>
                        {/*
                         * 이 화면의 유일한 채움 버튼. 카드는 하이드레이션 뒤에 열릴 때만 나타나므로 첫 화면 아래(최신 글 카드 뒤)에 둔다 —
                         * 위에 두면 열릴 때 아래 내용이 밀린다(`DESIGN.md#DS-5`). 한국어 화면에서만 둔다.
                         */}
                        {locale === DEFAULT_LOCALE && (
                            <div className="mt-8">
                                <MarketWrapMailCard />
                            </div>
                        )}
                        {earlier.length > 0 && (
                            <section
                                lang="ko"
                                aria-labelledby="market-daily-list-heading"
                                className="mt-10"
                            >
                                <h2
                                    id="market-daily-list-heading"
                                    className={HEADING_SECTION}
                                >
                                    {t('hubListHeading')}
                                </h2>
                                <ul className="mt-3">
                                    {earlier.map(item => (
                                        <li
                                            key={`${item.market}:${item.kind}:${item.slug}`}
                                            className="border-t border-secondary-700 first:border-t-0"
                                        >
                                            <Link
                                                href={marketDailyPathOf(item)}
                                                prefetch={false}
                                                className={ROW_LINK_CLASSES}
                                            >
                                                <span className="min-w-0 flex-1">
                                                    <span className="block text-sm font-medium text-secondary-100">
                                                        {item.title}
                                                    </span>
                                                    <span className="mt-0.5 block text-xs text-secondary-400">
                                                        {itemCaption(item, t)}
                                                    </span>
                                                </span>
                                                <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
