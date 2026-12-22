import { useTranslations } from 'next-intl';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type { Locale } from '@/shared/i18n/locales';
import { CARD_LINK_CLASSES } from '@/shared/lib/cardStyles';
import { cn } from '@/shared/lib/cn';
import { displayTicker } from '@/shared/lib/displayTicker';
import { SENTIMENT_LABEL_KEY } from '@/shared/lib/fearGreedLabels';
import { formatKoreanDate } from '@/shared/lib/legal';
import {
    formatPrice,
    formatSignedPercent,
    signColorClass,
} from '@/shared/lib/priceFormat';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ArrowRightIcon } from '@/shared/ui/StrokeIcons';
import { TrendBadge } from '@/widgets/analysis/ui/TrendBadge';
import {
    homeCardSentence,
    type HomeCardFlow,
    type HomeCardMove,
} from '../_lib/homeCardSentence';
import type { HomeAnalysisCard as HomeAnalysisCardData } from '../_lib/loadHomeAnalysisCards';
import { HomeCardChart } from './HomeCardChart';

const CHANGE_DIGITS = 2;

interface HomeAnalysisCardProps {
    readonly card: HomeAnalysisCardData;
    /** 종목 표시 이름(로케일별). */
    readonly name: string;
    readonly locale: Locale;
}

interface FactProps {
    readonly label: string;
    readonly value: string;
}

function Fact({ label, value }: FactProps) {
    return (
        <div>
            <dt className="text-xs text-secondary-400">{label}</dt>{' '}
            <dd className="text-sm font-medium text-secondary-100">{value}</dd>
        </div>
    );
}

/**
 * 홈에서 넘겨 보는 종목 카드 한 장. 카드 전체가 종목 화면으로 가는 링크다.
 *
 * 모바일 첫 화면(390x664)에 한 장이 다 들어오게 짧게 둔다: 시세와 그래프가 한 줄, 사실은 최대 셋이 나란히다. 긴 언어에서는
 * 사실이 다음 줄로 넘어간다. 이름이 길면 이름만 줄이고 티커는 늘 보인다.
 *
 * 저항선과 지지선 가격은 싣지 않는다 — 누르면 비회원도 하루 한 종목은 볼 수 있어, 홈은 눌러 볼 이유까지만 보인다.
 */
export function HomeAnalysisCard({
    card,
    name,
    locale,
}: HomeAnalysisCardProps) {
    const t = useTranslations('app.home.analysisCards');
    const tLabel = useTranslations('shared.enumLabel');
    const tSkill = useTranslations('shared.skillName');
    const { symbol, facts, analysis, marketProfile } = card;
    const trend = analysis?.trend ?? facts.trend;
    const { flow, move, highlightBars } = homeCardSentence(
        facts,
        trend,
        analysis?.longTrend ?? null
    );
    // 키는 리터럴로 부른다 — 변수로 부르면 추출기가 지운다(I18N.md#I18-18).
    const flowText: Record<HomeCardFlow, string> = {
        goldenCross: t('flow.goldenCross'),
        deathCross: t('flow.deathCross'),
        upBoth: t('flow.upBoth'),
        downBoth: t('flow.downBoth'),
        longUp: t('flow.longUp'),
        longDown: t('flow.longDown'),
        up: t('flow.up'),
        down: t('flow.down'),
        flat: t('flow.flat'),
    };
    const percent = 'percent' in move ? move.percent : 0;
    const moveText: Record<HomeCardMove['kind'], string> = {
        recentUp: t('move.recentUp', { percent }),
        recentDown: t('move.recentDown', { percent }),
        monthUp: t('move.monthUp', { percent }),
        monthDown: t('move.monthDown', { percent }),
        nearHigh: t('move.nearHigh'),
        nearLow: t('move.nearLow'),
        steady: t('move.steady'),
    };
    const pattern = analysis?.pattern ?? null;
    const belowHigh = Math.round(Math.abs(facts.pctFromYearHigh));

    return (
        <Link
            href={`/${symbol}`}
            prefetch={false}
            className={cn(CARD_LINK_CLASSES, 'flex h-full flex-col p-4 sm:p-5')}
        >
            <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-baseline gap-1.5 text-sm font-semibold text-secondary-200">
                    <span className="truncate">{name}</span>{' '}
                    <span
                        translate="no"
                        className="shrink-0 text-xs font-normal text-secondary-400"
                    >
                        {displayTicker(symbol)}
                    </span>
                </span>{' '}
                <TrendBadge trend={trend} asCurrentTrend />
            </span>
            <span className="mt-2 block min-h-14 text-lg leading-7 font-semibold break-keep text-secondary-50">
                <span className="block">{flowText[flow]}</span>{' '}
                <span className="block">{moveText[move.kind]}</span>
            </span>
            <span className="mt-2 flex items-center gap-4">
                <span className="shrink-0 tabular-nums">
                    <span className="block text-xl font-semibold text-secondary-50">
                        {formatPrice(
                            facts.lastClose,
                            getDescriptor(marketProfile).priceFormat
                        )}
                    </span>{' '}
                    <span className="block text-sm text-secondary-400">
                        {t('close')}{' '}
                        <span
                            className={cn(
                                'font-medium',
                                signColorClass(facts.changePercent)
                            )}
                        >
                            {formatSignedPercent(
                                facts.changePercent,
                                CHANGE_DIGITS
                            )}
                        </span>
                    </span>
                </span>{' '}
                <HomeCardChart
                    facts={facts}
                    highlightBars={highlightBars}
                    className="min-w-0 flex-1"
                />
            </span>
            <dl className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-2 border-t border-secondary-700 pt-3">
                {pattern !== null && (
                    <Fact
                        label={t('pattern')}
                        value={tSkill.has(pattern) ? tSkill(pattern) : pattern}
                    />
                )}
                {pattern === null && facts.signal !== null && (
                    <Fact
                        label={t('signal')}
                        value={tLabel(`signalType.${facts.signal}`)}
                    />
                )}
                <Fact
                    label={t('yearHigh')}
                    value={
                        belowHigh === 0
                            ? t('atYearHigh')
                            : t('belowYearHigh', { percent: belowHigh })
                    }
                />
                {facts.fearGreed !== null && (
                    <Fact
                        label={t('fearGreed')}
                        value={`${facts.fearGreed.score} ${tLabel(SENTIMENT_LABEL_KEY[facts.fearGreed.label])}`}
                    />
                )}
            </dl>
            <span className="mt-auto flex items-center justify-between gap-2 pt-3 text-sm">
                <span className="text-xs text-secondary-400">
                    {analysis === null
                        ? t('notAnalyzed')
                        : t('analyzedOn', {
                              date: formatKoreanDate(
                                  new Date(analysis.analyzedAt),
                                  locale
                              ),
                          })}
                </span>{' '}
                <span className="inline-flex shrink-0 items-center gap-1 font-medium text-primary-300">
                    {analysis === null ? t('start') : t('open')}
                    <ArrowRightIcon className="size-4" />
                </span>
            </span>
        </Link>
    );
}
