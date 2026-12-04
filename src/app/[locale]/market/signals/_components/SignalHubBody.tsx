import {
    CROSS_LOOKBACK_BARS,
    GOLDEN_CROSS_FAST_PERIOD,
    GOLDEN_CROSS_SLOW_PERIOD,
    SHORT_MA_CROSS_FAST_PERIOD,
    SHORT_MA_CROSS_SLOW_PERIOD,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import type { ReactElement } from 'react';
import { loadGuideCatalog } from '@/entities/guide/api';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { SIGNAL_HUB_MARKET_ORDER } from '@/entities/signal-history/lib/signalHubRows';
import {
    SIGNAL_HUBS,
    signalHubPath,
    type SignalHub,
} from '@/entities/signal-history/lib/signalHubs';
import type {
    SignalEpisodeRow,
    SignalHistoryMarket,
} from '@/entities/signal-history/types';
import { MailAlertCard } from '@/features/mail-alert/ui/MailAlertCard';
import { SIGNAL_SCAN_UNIVERSE_SIZE } from '@/shared/config/signalScanUniverse/signalScanUniverse';
import type { Locale } from '@/shared/i18n/locales';
import { brandTitle } from '@/shared/lib/brandName';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { guideEntryPath } from '@/shared/lib/guidePaths';
import { formatKoreanDate } from '@/shared/lib/legal';
import {
    buildBreadcrumbJsonLd,
    buildWebPageJsonLd,
    SITE_URL,
} from '@/shared/lib/seo';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { JsonLd } from '@/shared/ui/JsonLd';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { SignalBaseRateTable } from '@/views/signal-record/SignalBaseRateTable';
import { SignalHubLinks } from '@/widgets/signal-hubs/SignalHubLinks';
import { isSignalHubDataIndexable } from '../_lib/isSignalHubDataIndexable';
import { loadSignalHub } from '../_lib/loadSignalHub';
import { signalHubCopy } from '../_lib/signalHubCopy';
import { buildSignalHubItemListJsonLd } from '../_lib/signalHubItemListJsonLd';
import { SignalHubRowItem } from './SignalHubRowItem';

const MARKET_PATH = '/market';

/** 골든·데드크로스 정의 문구의 숫자 — 판정에 쓰는 core 상수 그대로(50/200, 최근 3봉, 단기 교차 20/50). */
const DEFINITION_VALUES = {
    bars: CROSS_LOOKBACK_BARS,
    fast: GOLDEN_CROSS_FAST_PERIOD,
    slow: GOLDEN_CROSS_SLOW_PERIOD,
    shortFast: SHORT_MA_CROSS_FAST_PERIOD,
    shortSlow: SHORT_MA_CROSS_SLOW_PERIOD,
} as const;

/** 처음 포착 세션별로 묶는다(이미 최신순으로 온다). */
function groupBySession(
    rows: readonly SignalEpisodeRow[]
): { readonly sessionDate: string; readonly rows: SignalEpisodeRow[] }[] {
    const dates = [...new Set(rows.map(row => row.sessionDate))];
    return dates.map(sessionDate => ({
        sessionDate,
        rows: rows.filter(row => row.sessionDate === sessionDate),
    }));
}

function formatSessionDate(isoDate: string, locale: Locale): string {
    // 세션 날짜는 `YYYY-MM-DD`(시각 없음)라 UTC 자정으로 읽고 KST로 찍어도 날짜가 바뀌지 않는다.
    return formatKoreanDate(new Date(isoDate), locale);
}

interface SignalHubBodyProps {
    readonly hub: SignalHub;
    readonly locale: Locale;
}

/**
 * `/market/signals/[signal]` 본문 — 최근 30일 동안 이 신호가 처음 포착된 미국·한국 종목.
 *
 * 이 페이지에 온 사람이 기대하는 건 "이 신호가 난 종목"이다. 그래서 H1과 한 줄 정의 바로 뒤에 종목 목록이 오고,
 * 수집 범위 안내·메일 카드·가이드·과거 기록은 그 뒤에 둔다. 순서만 바꿨을 뿐 모든 문장은 서버 HTML에 있다.
 *
 * 전부 서버 렌더다(Suspense 없음) — JS 없는 크롤러도 목록과 종목 링크를 읽는다. 구조화데이터는
 * 메타데이터가 색인을 허용할 때만 낸다(같은 함수 `isSignalHubDataIndexable`) — noindex 렌더에 "정식 목록"
 * 마크업을 붙이면 색인 지시와 어긋난다.
 */
export async function SignalHubBody({
    hub,
    locale,
}: SignalHubBodyProps): Promise<ReactElement> {
    const [t, tLabel, copy, data, catalog] = await Promise.all([
        getTranslations('app.market.signalHub'),
        getTranslations('shared.enumLabel'),
        signalHubCopy(hub),
        loadSignalHub(hub.signalType),
        loadGuideCatalog(locale),
    ]);
    const indexable = isSignalHubDataIndexable(data);
    const url = `${SITE_URL}${copy.path}`;
    const guideEntry =
        catalog?.entries.find(
            entry =>
                entry.category === hub.guide.category &&
                entry.slug === hub.guide.slug
        ) ?? null;
    const marketLabel: Record<SignalHistoryMarket, string> = {
        us: t('marketUs'),
        kr: t('marketKr'),
    };

    return (
        <>
            {indexable && (
                <>
                    <JsonLd
                        data={buildWebPageJsonLd({
                            url,
                            name: brandTitle(copy.title, locale),
                            description: copy.description,
                            locale,
                        })}
                    />
                    <JsonLd
                        data={buildBreadcrumbJsonLd(
                            [
                                {
                                    name: t('breadcrumbMarket'),
                                    url: `${SITE_URL}${MARKET_PATH}`,
                                },
                                { name: copy.heading, url },
                            ],
                            locale
                        )}
                    />
                    <JsonLd
                        data={buildSignalHubItemListJsonLd(
                            copy.itemListName,
                            data.rows,
                            locale
                        )}
                    />
                </>
            )}
            <main className="flex-1">
                <div className="page-container pt-6 pb-16">
                    {/* 가시 브레드크럼 — 텍스트가 BreadcrumbList의 `name`과 같아야 한다. */}
                    <Breadcrumb
                        trail={[
                            { label: t('breadcrumbMarket'), href: MARKET_PATH },
                            { label: copy.heading },
                        ]}
                    />
                    {/* H1은 신호 이름("골든크로스 종목")만, 기간과 시장은 아래 한 줄. 검색 제목(`copy.title`)은
                        `<title>`과 WebPage JSON-LD에만 쓴다 — 긴 제목을 H1에 쓰면 모바일에서 구절 중간에 꺾인다. */}
                    <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                        {copy.heading}
                    </h1>
                    <p className="mt-1 text-sm text-secondary-400">
                        {t('headingScope')}
                    </p>
                    {hub.definitionKey !== undefined && (
                        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-secondary-300">
                            {/* 키를 리터럴로 적어야 추출기가 두 키를 모두 읽는다. 숫자는 core 상수라 판정과 문구가 어긋나지 않는다. */}
                            {hub.definitionKey === 'definitionGoldenCross'
                                ? t('definitionGoldenCross', DEFINITION_VALUES)
                                : t('definitionDeathCross', DEFINITION_VALUES)}
                        </p>
                    )}

                    {data.degraded && (
                        <p className="mt-6 text-sm text-secondary-400">
                            {t('degraded')}
                        </p>
                    )}
                    {/* 두 시장이 모두 비면 같은 빈 문장을 두 번 쌓지 않고 한 번만 말한 뒤, 지금 신호가 잡힌 종목이
                        있는 시장 분석으로 보낸다. */}
                    {!data.degraded && data.rows.length === 0 && (
                        <div className="mt-6">
                            <p className="text-sm text-secondary-400">
                                {t('emptyAll')}
                            </p>
                            <Link
                                href={MARKET_PATH}
                                prefetch={false}
                                className={LINK_ACTION}
                            >
                                {t('emptyAllLink')}
                                <span aria-hidden="true">→</span>
                            </Link>
                        </div>
                    )}
                    {!data.degraded && data.rows.length > 0 && (
                        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-2">
                            {SIGNAL_HUB_MARKET_ORDER.map(market => {
                                const rows = data.rows.filter(
                                    row => row.market === market
                                );
                                const headingId = `signal-hub-${market}-heading`;
                                return (
                                    <section
                                        key={market}
                                        aria-labelledby={headingId}
                                    >
                                        <h2
                                            id={headingId}
                                            className={HEADING_SECTION}
                                        >
                                            {marketLabel[market]}
                                        </h2>
                                        {data.counts[market] > rows.length && (
                                            <p className="mt-1 text-xs text-secondary-400">
                                                {t('truncated', {
                                                    total: data.counts[market],
                                                    shown: rows.length,
                                                })}
                                            </p>
                                        )}
                                        {rows.length === 0 ? (
                                            <p className="mt-3 text-sm text-secondary-400">
                                                {t('empty')}
                                            </p>
                                        ) : (
                                            groupBySession(rows).map(group => (
                                                <div
                                                    key={group.sessionDate}
                                                    className="mt-4"
                                                >
                                                    <h3 className="text-xs font-semibold text-secondary-400">
                                                        {t('firstSeen', {
                                                            date: formatSessionDate(
                                                                group.sessionDate,
                                                                locale
                                                            ),
                                                        })}
                                                    </h3>
                                                    <ul className="mt-1 divide-y divide-secondary-700">
                                                        {group.rows.map(row => (
                                                            <SignalHubRowItem
                                                                key={row.symbol}
                                                                row={row}
                                                                locale={locale}
                                                                lastSeenLabel={
                                                                    row.lastSeenSession ===
                                                                    row.sessionDate
                                                                        ? null
                                                                        : t(
                                                                              'lastSeen',
                                                                              {
                                                                                  date: formatSessionDate(
                                                                                      row.lastSeenSession,
                                                                                      locale
                                                                                  ),
                                                                              }
                                                                          )
                                                                }
                                                            />
                                                        ))}
                                                    </ul>
                                                </div>
                                            ))
                                        )}
                                    </section>
                                );
                            })}
                        </div>
                    )}

                    {/* 수집 범위·포착일 안내. 목록을 먼저 보여 주려고 목록 뒤로 옮겼다 — 문장은 서버 HTML에 그대로 있다. */}
                    <p className="mt-8 max-w-3xl text-sm leading-relaxed text-secondary-300">
                        {t('intro', {
                            signal: copy.signalLabel,
                            usCount: SIGNAL_SCAN_UNIVERSE_SIZE.us,
                            krCount: SIGNAL_SCAN_UNIVERSE_SIZE.kr,
                        })}
                    </p>
                    {/* 목록·범위 안내 뒤, 가이드 앞. 공개 전에는 그리지 않는다. */}
                    {isMailAlertLaunched() && (
                        <div className="mt-6">
                            <MailAlertCard
                                target={{
                                    kind: 'signal',
                                    signalType: hub.signalType,
                                    hubName: copy.signalLabel,
                                }}
                            />
                        </div>
                    )}

                    {guideEntry !== null && (
                        <section
                            aria-labelledby="signal-hub-guide-heading"
                            className={cn(SURFACE_CARD, 'mt-6 p-5')}
                        >
                            <h2
                                id="signal-hub-guide-heading"
                                className={HEADING_SECTION}
                            >
                                {t('guideHeading', {
                                    signal: copy.signalLabel,
                                })}
                            </h2>
                            <p className="mt-2 text-sm leading-relaxed text-secondary-300">
                                {guideEntry.summary}
                            </p>
                            <Link
                                href={guideEntryPath(
                                    guideEntry.category,
                                    guideEntry.slug
                                )}
                                prefetch={false}
                                // 누를 높이 44px(DESIGN.md#DS-23).
                                className={cn(LINK_ACTION, 'mt-1')}
                            >
                                {t('guideLink', { title: guideEntry.title })}
                                <span aria-hidden="true">→</span>
                            </Link>
                        </section>
                    )}

                    {/* 합산 기록이라 데이터 소스(신호 기록)가 비어도 그린다. 네 기간이 다 없으면 null이다. */}
                    <SignalBaseRateTable
                        signalType={hub.signalType}
                        locale={locale}
                        className="mt-6"
                    />

                    <SignalHubLinks
                        heading={t('otherSignals')}
                        headingId="signal-hub-others-heading"
                        className="mt-12"
                        links={SIGNAL_HUBS.filter(
                            other => other.slug !== hub.slug
                        ).map(other => ({
                            href: signalHubPath(other.slug),
                            label: t('signalStocks', {
                                signal: tLabel(
                                    `signalType.${other.signalType}`
                                ),
                            }),
                        }))}
                    />

                    {/* 투자 고지는 전 페이지 푸터(`FooterDisclaimer`)가 싣는다 — 본문에 또 두면 같은 문장이 두 번 보인다. */}
                </div>
            </main>
        </>
    );
}
