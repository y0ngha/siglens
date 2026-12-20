import { getTranslations } from 'next-intl/server';
import {
    findSignalHub,
    signalHubPath,
} from '@/entities/signal-history/lib/signalHubs';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { displayTicker } from '@/shared/lib/displayTicker';
import { formatKoreanDateTime } from '@/shared/lib/formatKoreanDateTime';
import { formatKoreanDate } from '@/shared/lib/legal';
import { formatSignedPercent, signColorClass } from '@/shared/lib/priceFormat';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION, LABEL_KO } from '@/shared/lib/typographyStyles';
import { FunnelPathArea } from '@/shared/ui/FunnelPathArea';
import { LocaleLink } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { SignalBadge } from '@/widgets/dashboard/ui/signal/SignalBadge';
import type {
    LiveMatch,
    LiveSymbolGroup,
    LiveSymbolRow,
} from '../lib/liveSymbols';

const LIVE_HEADING_ID = 'guide-live-heading';

interface GuideLiveSymbolsProps {
    readonly locale: Locale;
    readonly groups: readonly LiveSymbolGroup[];
    /** 가이드 경로 → 제목. 스냅샷 행이 어떤 패턴에 맞았는지 적는 데 쓴다. */
    readonly patternTitles: Readonly<Record<string, string>>;
    /**
     * 이 항목이 설명하는 신호의 신호 페이지 슬러그(`hubSlugsFor`). 있으면 모듈 끝에 "종목 모두 보기" 링크를
     * 단다 — 가이드 → 신호 페이지 내부 링크가 서버 HTML에 생긴다.
     */
    readonly hubSlugs?: readonly string[];
}

interface MatchLabelProps {
    readonly match: LiveMatch | null;
    readonly patternTitles: Readonly<Record<string, string>>;
    readonly expectedTag: string;
}

/** 이 행이 무엇에 맞아 뽑혔는지 — 신호는 대시보드 배지와 같은 라벨을, 패턴은 가이드 제목을 쓴다. */
function MatchLabel({ match, patternTitles, expectedTag }: MatchLabelProps) {
    if (match === null) return null;
    if (match.kind === 'pattern') {
        const title = patternTitles[match.guidePath];
        return title === undefined ? null : (
            <span className="mt-0.5 block text-xs text-secondary-300">
                {title}
            </span>
        );
    }
    return (
        <span className="mt-0.5 block text-xs text-secondary-300">
            <SignalBadge type={match.signalType} />
            {match.expected ? (
                <span className="ml-1 text-secondary-500">{expectedTag}</span>
            ) : null}
        </span>
    );
}

function latest(
    rows: readonly LiveSymbolRow[],
    basis: LiveSymbolRow['basis']
): string | null {
    const times = rows
        .filter(row => row.basis === basis)
        .map(row => row.detectedOn);
    // ISO 문자열은 오프셋 표기(`Z`/`+09:00`)가 섞이면 사전순이 시간순이 아니다 — 시각으로 비교한다.
    return times.length === 0
        ? null
        : (times.toSorted((a, b) => Date.parse(a) - Date.parse(b)).at(-1) ??
              null);
}

/** 링크 문구에 쓸 종목 표기. ko는 한국어 이름만(코드는 병기하지 않는다), 이름이 없으면 표시용 코드다. */
function rowLabel(row: LiveSymbolRow, locale: Locale): string {
    return row.name !== null && locale === DEFAULT_LOCALE
        ? row.name
        : displayTicker(row.symbol);
}

/**
 * "지금 이 신호가 나온 종목" — 서버 렌더. 클라이언트 JS는 종목 링크 클릭을 세는 래퍼(`FunnelPathArea`, `guide_symbol`)
 * 하나뿐이다. 데이터는 라우트 로더가 넘긴다.
 * 그룹이 비면 아무것도 그리지 않는다(빈 상태 문구를 170페이지에 반복하지 않는다).
 * 기준 시각을 항상 적는다: 스캐너는 1시간, 스냅샷은 전 거래일이라 "지금"이 최대 하루 전이다.
 * 종목 이름은 한국어 이름뿐이라(config에 번역이 없다) ko에서만 쓰고, 다른 로케일은 코드로 표기한다.
 */
export async function GuideLiveSymbols({
    locale,
    groups,
    patternTitles,
    hubSlugs = [],
}: GuideLiveSymbolsProps) {
    if (groups.length === 0) return null;
    const [t, tLabel] = await Promise.all([
        getTranslations({ locale, namespace: 'views.guide' }),
        // 신호 이름은 시장 페이지 배지와 같은 `shared.enumLabel`(추출기 보존 목록 — 변수 키 조회가 안전하다).
        getTranslations({ locale, namespace: 'shared.enumLabel' }),
    ]);
    const allRows = groups.flatMap(group => group.rows);
    const scannerAt = latest(allRows, 'scanner');
    const snapshotAt = latest(allRows, 'snapshot');
    const detectedDate = (row: LiveSymbolRow) =>
        formatKoreanDate(new Date(row.detectedOn), locale);
    const hasHistory = allRows.some(row => row.basis === 'history');
    const hubLinks = hubSlugs.flatMap(slug => {
        const hub = findSignalHub(slug);
        return hub === null
            ? []
            : [
                  {
                      href: signalHubPath(hub.slug),
                      label: t('liveHubLink', {
                          signal: tLabel(`signalType.${hub.signalType}`),
                      }),
                  },
              ];
    });

    return (
        <section
            aria-labelledby={LIVE_HEADING_ID}
            className={cn(SURFACE_CARD, 'mt-10 p-5 sm:p-6')}
        >
            <h2 id={LIVE_HEADING_ID} className={HEADING_SECTION}>
                {t('liveHeading')}
            </h2>
            <p className="mt-1 space-x-2 text-xs text-secondary-500">
                {scannerAt === null ? null : (
                    <span>
                        {t('liveBasisScanner', {
                            time: formatKoreanDateTime(scannerAt, locale),
                        })}
                    </span>
                )}
                {hasHistory ? <span>{t('liveBasisHistory')}</span> : null}
                {snapshotAt === null ? null : (
                    <span>
                        {t('liveBasisSnapshot', {
                            date: formatKoreanDate(
                                new Date(snapshotAt),
                                locale
                            ),
                        })}
                    </span>
                )}
            </p>
            {/* 종목 링크만 가이드에서 종목 화면으로 넘어간 이동으로 센다. 아래 신호 페이지 링크는 묶음 밖이다. */}
            <FunnelPathArea path="guide_symbol">
                <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2">
                    {groups.map(group => (
                        <div key={group.market}>
                            <h3 className={LABEL_KO}>
                                {group.market === 'us'
                                    ? t('liveMarketUs')
                                    : t('liveMarketKr')}
                            </h3>
                            <ul className="mt-2 divide-y divide-secondary-700">
                                {group.rows.map(row => (
                                    <li key={row.symbol}>
                                        {/* 행 전체가 종목 링크다(44px 이상, 끝의 꺾쇠). 포착일은 오른쪽 칸이 아니라 이름
                                        아래 줄에 둔다 — 390px에서 긴 이름과 "처음 잡힌 날 …"이 한 줄을 다투다 겹쳤다. */}
                                        <LocaleLink
                                            href={`/${row.symbol}`}
                                            prefetch={false}
                                            className={ROW_LINK_CLASSES}
                                        >
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-medium text-secondary-100">
                                                    {t('liveRowLink', {
                                                        label: rowLabel(
                                                            row,
                                                            locale
                                                        ),
                                                    })}
                                                </span>
                                                <MatchLabel
                                                    match={row.match}
                                                    patternTitles={
                                                        patternTitles
                                                    }
                                                    expectedTag={t(
                                                        'liveExpectedTag'
                                                    )}
                                                />
                                                {row.changePercent === null ? (
                                                    <span className="mt-0.5 block text-xs text-secondary-500">
                                                        {row.basis === 'history'
                                                            ? t(
                                                                  'liveFirstSeen',
                                                                  {
                                                                      date: detectedDate(
                                                                          row
                                                                      ),
                                                                  }
                                                              )
                                                            : t(
                                                                  'liveDetectedOn',
                                                                  {
                                                                      date: detectedDate(
                                                                          row
                                                                      ),
                                                                  }
                                                              )}
                                                    </span>
                                                ) : null}
                                            </span>
                                            {row.changePercent ===
                                            null ? null : (
                                                <span
                                                    className={cn(
                                                        'shrink-0 text-xs tabular-nums',
                                                        signColorClass(
                                                            row.changePercent
                                                        )
                                                    )}
                                                >
                                                    {formatSignedPercent(
                                                        row.changePercent
                                                    )}
                                                </span>
                                            )}
                                            <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                                        </LocaleLink>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </FunnelPathArea>
            {hubLinks.length === 0 ? null : (
                <ul className="mt-5 flex flex-wrap gap-x-5 border-t border-secondary-700 pt-3">
                    {hubLinks.map(link => (
                        <li key={link.href}>
                            <LocaleLink
                                href={link.href}
                                prefetch={false}
                                className={LINK_ACTION}
                            >
                                {link.label} <span aria-hidden="true">→</span>
                            </LocaleLink>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
