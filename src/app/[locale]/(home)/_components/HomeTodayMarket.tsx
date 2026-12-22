import { useTranslations } from 'next-intl';
import { marketDailyPathOf } from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import type { ActiveIssueSummary } from '@/entities/market-issue/lib/issueSummaries';
import type { TodaySignalRow } from '@/entities/sector-signal/lib/selectTodaySignals';
import {
    SIGNAL_HUBS,
    signalHubPath,
} from '@/entities/signal-history/lib/signalHubs';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { displayTicker } from '@/shared/lib/displayTicker';
import { SENTIMENT_LABEL_KEY } from '@/shared/lib/fearGreedLabels';
import { formatKoreanDateTime } from '@/shared/lib/formatKoreanDateTime';
import { formatSessionMonthDay } from '@/shared/lib/formatSessionMonthDay';
import { formatSignedPercent, signColorClass } from '@/shared/lib/priceFormat';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { SURFACE_CARD, SURFACE_NESTED } from '@/shared/lib/surfaceStyles';
import {
    HEADING_SECTION,
    HEADING_SUBSECTION,
    LABEL_KO,
} from '@/shared/lib/typographyStyles';
import { FearGreedScoreBar } from '@/shared/ui/FearGreedScoreBar';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { SignalBadge } from '@/widgets/dashboard/ui/signal/SignalBadge';
import { ActiveIssuesStrip } from '@/widgets/market-issues/ActiveIssuesStrip';
import { SignalHubLinks } from '@/widgets/signal-hubs/SignalHubLinks';
import type {
    FearGreedMarketLabelKey,
    SignalMarketLabelKey,
    TodayMarketView,
} from '../_lib/todayMarketView';

const HEADING_ID = 'home-today-market-heading';
const HUB_HEADING_ID = 'home-signal-hubs-heading';

/**
 * 모바일(`sm` 미만)에서 시장별로 보이는 신호 행 수. 로더는 4행을 주고, 그 뒤 행은 `max-sm:hidden`일
 * 뿐 DOM에 남는다 — 종목 링크는 서버 HTML에 그대로 있다.
 */
const MOBILE_VISIBLE_SIGNAL_ROWS = 3;

function rowLabel(row: TodaySignalRow, locale: Locale): string {
    // 한글 이름은 ko에서만 쓴다 — 다른 로케일에 한글을 섞지 않는다(가이드 라이브 종목과 같은 규칙).
    return row.koreanName !== null && locale === DEFAULT_LOCALE
        ? row.koreanName
        : displayTicker(row.symbol);
}

interface HomeTodayMarketProps {
    readonly locale: Locale;
    /** `toTodayMarketView`의 결과. 그릴 것이 없으면(`null`) 페이지가 이 컴포넌트를 두지 않는다. */
    readonly view: TodayMarketView;
    /**
     * 시장별 가장 새 시황 글. 제목이 그날을 한 문장으로 말하므로("12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승") 카드의
     * 첫 줄이 된다. 제목이 한국어 원문이라 페이지는 한국어 화면에서만 넘긴다. 비면 구역 소개 한 줄을 대신 보인다.
     */
    readonly leadReports?: readonly MarketArticleListItem[];
    /**
     * 지금 시장을 움직이는 주요 이슈(검증된 브리프가 있는 것만, 최대 3건). 비면 구역을 그리지 않고 자리도 잡지 않는다.
     * 서버가 HTML에 담아 오므로 나중에 나타나 아래를 밀지 않는다(`ActiveIssuesStrip`).
     */
    readonly activeIssues?: readonly ActiveIssueSummary[];
}

/**
 * 홈 "오늘의 시장" — 시장이 어떻게 움직였는지 한 문장, 시장별 공포탐욕 지수, 오늘 기술적 신호가 잡힌 종목.
 *
 * 다시 들를 이유가 되도록 날마다 바뀌는 내용을 히어로 바로 아래 둔다. 서버 렌더라 JS 없는
 * 크롤러도 오늘 점수와 종목 링크를 읽는다.
 *
 * 첫 줄에 쓴 글은 아래 접힌 "시황" 줄(`HomeMarketReports`)에서 뺀다 — 한 화면에서 같은 글을 두 번 권하지 않는다.
 *
 * 동기 컴포넌트다(`async` 아님) — 홈의 다른 섹션처럼 페이지 트리에 그대로 들어가고, 번역은
 * 서버 컴포넌트의 `useTranslations`로 읽는다.
 */
export function HomeTodayMarket({
    locale,
    view,
    leadReports = [],
    activeIssues = [],
}: HomeTodayMarketProps) {
    const t = useTranslations('app.home.todayMarket');
    const tLabel = useTranslations('shared.enumLabel');
    const tHub = useTranslations('app.market.signalHub');
    const { tiles, signalGroups } = view;
    // 키를 리터럴로 부른다 — `t(labelKey)`처럼 변수로 부르면 i18n 추출기가 키를 못 보고
    // 카탈로그에서 지운다(`yarn i18n:extract --write`).
    const marketLabel: Record<FearGreedMarketLabelKey, string> = {
        marketUs: t('marketUs'),
        marketKr: t('marketKr'),
        marketCrypto: t('marketCrypto'),
    };
    const signalMarketLabel: Record<SignalMarketLabelKey, string> = {
        signalsUs: t('signalsUs'),
        signalsKr: t('signalsKr'),
    };

    return (
        <section
            aria-labelledby={HEADING_ID}
            className={cn(SURFACE_CARD, 'p-5 sm:p-6')}
        >
            <h2 id={HEADING_ID} className={HEADING_SECTION}>
                {t('heading')}
            </h2>
            {leadReports.length === 0 ? (
                <p className="mt-1 text-sm text-secondary-400">{t('intro')}</p>
            ) : (
                <ul className="mt-1">
                    {leadReports.map(report => (
                        <li
                            key={report.market}
                            className="border-t border-secondary-700 first:border-t-0"
                        >
                            <Link
                                href={marketDailyPathOf(report)}
                                prefetch={false}
                                className={ROW_LINK_CLASSES}
                            >
                                <span
                                    lang="ko"
                                    className="min-w-0 flex-1 text-base font-semibold break-keep text-secondary-50"
                                >
                                    {report.title}
                                </span>
                                <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            {tiles.length > 0 && (
                // 칸 수가 데이터에 따라 달라도(웜업 중인 시장은 빠진다) 남은 칸이 폭을 고르게 나눠 갖는다.
                <ul className="mt-4 grid auto-cols-fr grid-flow-col gap-2 sm:gap-3">
                    {tiles.map(
                        ({ id, href, labelKey, date, score, sentiment }) => {
                            const label = tLabel(
                                SENTIMENT_LABEL_KEY[sentiment]
                            );
                            return (
                                <li key={id}>
                                    <Link
                                        href={href}
                                        prefetch={false}
                                        className={cn(
                                            SURFACE_NESTED,
                                            // 모바일도 세 시장이 한 줄에 나란히 서서 한눈에 견줘 보인다. 칸이 좁으므로 단계는
                                            // 점수 아래로, 날짜는 맨 아래로 내린다. `sm`부터는 날짜가 이름 줄 오른쪽 끝이다.
                                            'flex h-full flex-col px-3 py-3 transition-colors hover:bg-secondary-700/70 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-2 sm:px-4'
                                        )}
                                    >
                                        <span className="text-sm font-medium text-secondary-200">
                                            {marketLabel[labelKey]}
                                        </span>
                                        <span className="text-xs text-secondary-500 max-sm:order-last max-sm:mt-auto max-sm:pt-2">
                                            {t('asOf', {
                                                date: formatSessionMonthDay(
                                                    date,
                                                    locale
                                                ),
                                            })}
                                        </span>
                                        <span className="mt-1 flex gap-x-2 max-sm:flex-col sm:col-span-2 sm:items-baseline">
                                            <span className="font-mono text-2xl font-semibold text-secondary-50">
                                                {score}
                                            </span>
                                            <span className="text-sm text-secondary-300">
                                                {label}
                                            </span>
                                        </span>
                                        {/* 막대는 장식이다 — 점수와 단계는 바로 위 글자가 이미 말하고, 링크 이름에
                                            진행 막대의 aria-label까지 섞이면 같은 값을 두 번 읽는다. */}
                                        <span
                                            aria-hidden="true"
                                            className="mt-2 block sm:col-span-2"
                                        >
                                            <FearGreedScoreBar
                                                value={score}
                                                label={t('scoreBarLabel', {
                                                    market: marketLabel[
                                                        labelKey
                                                    ],
                                                    score,
                                                    label,
                                                })}
                                            />
                                        </span>
                                    </Link>
                                </li>
                            );
                        }
                    )}
                </ul>
            )}

            {activeIssues.length > 0 && (
                <div className="mt-4">
                    <ActiveIssuesStrip
                        issues={activeIssues}
                        variant="embedded"
                        headingLevel="h3"
                        headingId="home-active-issues-heading"
                    />
                </div>
            )}

            {signalGroups.length > 0 && (
                <div className="mt-6">
                    <h3 className={HEADING_SUBSECTION}>
                        {t('signalsHeading')}
                    </h3>
                    <div className="mt-3 grid grid-cols-1 gap-6 sm:grid-cols-2">
                        {signalGroups.map(
                            ({ id, href, labelKey, rows, computedAt }) => (
                                <div key={id}>
                                    <div className="flex items-center justify-between gap-2">
                                        <h4 className={LABEL_KO}>
                                            {signalMarketLabel[labelKey]}
                                        </h4>
                                        <Link
                                            href={href}
                                            prefetch={false}
                                            className={cn(
                                                LINK_ACTION,
                                                'shrink-0 text-xs'
                                            )}
                                        >
                                            {t('viewAll', {
                                                market: signalMarketLabel[
                                                    labelKey
                                                ],
                                            })}{' '}
                                            <span aria-hidden="true">→</span>
                                        </Link>
                                    </div>
                                    <ul className="mt-2">
                                        {rows.map((row, index) => (
                                            <li
                                                key={row.symbol}
                                                className={cn(
                                                    // 구분선은 위쪽 테두리로 둔다 — `divide-y`는 숨은 4번째 행 때문에
                                                    // 3번째 행 아래에 선만 남긴다.
                                                    'border-t border-secondary-700 first:border-t-0',
                                                    index >=
                                                        MOBILE_VISIBLE_SIGNAL_ROWS &&
                                                        'max-sm:hidden'
                                                )}
                                            >
                                                {/* 행 전체가 종목 링크다. 이름 글자만 링크였을 때는 누를 자리가 20px 남짓이었고
                                                    행이 링크라는 표시도 없었다. 오른쪽 꺾쇠가 "들어간다"를 알리고 높이는 44px 이상이다. */}
                                                <Link
                                                    href={`/${row.symbol}`}
                                                    prefetch={false}
                                                    className={ROW_LINK_CLASSES}
                                                >
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-sm font-medium text-secondary-100">
                                                            {rowLabel(
                                                                row,
                                                                locale
                                                            )}
                                                        </span>
                                                        <span className="mt-0.5 block text-xs text-secondary-300">
                                                            <SignalBadge
                                                                type={
                                                                    row.signalType
                                                                }
                                                            />
                                                            {row.expected && (
                                                                <span className="ml-1 text-secondary-500">
                                                                    {t(
                                                                        'expectedTag'
                                                                    )}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'shrink-0 font-mono text-xs',
                                                            signColorClass(
                                                                row.changePercent
                                                            )
                                                        )}
                                                    >
                                                        {formatSignedPercent(
                                                            row.changePercent
                                                        )}
                                                    </span>
                                                    <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                    {computedAt !== null && (
                                        <p className="mt-1 text-xs text-secondary-500">
                                            {t('signalsBasis', {
                                                time: formatKoreanDateTime(
                                                    computedAt,
                                                    locale
                                                ),
                                            })}
                                        </p>
                                    )}
                                </div>
                            )
                        )}
                    </div>
                </div>
            )}

            {/* 신호별 종목 허브 입구 — 8개 허브 링크가 홈에서도 서버 HTML에 있다. 카드 안이라 제목은 h3다. */}
            <SignalHubLinks
                heading={tHub('marketLinksHeading')}
                headingId={HUB_HEADING_ID}
                headingLevel="h3"
                className="mt-6"
                links={SIGNAL_HUBS.map(hub => ({
                    href: signalHubPath(hub.slug),
                    label: tHub('signalStocks', {
                        // 신호 이름은 시장 페이지 배지와 같은 `shared.enumLabel`(추출기 보존 목록).
                        signal: tLabel(`signalType.${hub.signalType}`),
                    }),
                }))}
            />
        </section>
    );
}
