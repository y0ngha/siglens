import { useTranslations } from 'next-intl';
import type { BacktestStats } from '@/entities/backtest-case/model';
import { cn } from '@/shared/lib/cn';
import { LABEL_KO } from '@/shared/lib/typographyStyles';
import { StatGrid } from './ui/hero/StatGrid';
import { formatPeriodMonth } from './utils/formatPeriodMonth';
import { heroTakeawayCase } from './utils/heroTakeaway';
import { percentText, returnText } from './utils/percentText';
import { periodYears } from './utils/periodYears';

interface BacktestHeroProps {
    stats: BacktestStats;
}

/**
 * 백테스트 머리말. 들어온 사람이 묻는 것은 "믿을 만한가"라서, 제목 바로 아래에 화면의 숫자로 만든 한 줄
 * 요약(계속 보유와 비교한 수익률과 낙폭)을 두고 그 근거인 통계 카드를 잇는다.
 */
export function BacktestHero({ stats }: BacktestHeroProps) {
    const t = useTranslations('widgets.backtesting.hero');
    const { benchmarks } = stats;
    const takeawayArgs = {
        ai: returnText(stats.portfolioReturnPct),
        hold: returnText(benchmarks.holdPortfolio.returnPct),
        aiDrop: percentText(benchmarks.strategyMarkToMarketMaxDrawdownPct),
        holdDrop: percentText(benchmarks.holdPortfolio.maxDrawdownPct),
    };
    // 갈래마다 문장이 통째로 다르다(연결어가 바뀐다). 키마다 `t()`를 그대로 불러야 추출기가 쓰이는 키로 본다.
    const takeaway = {
        higherSmaller: t('takeawayHigherSmaller', takeawayArgs),
        higherLarger: t('takeawayHigherLarger', takeawayArgs),
        lowerSmaller: t('takeawayLowerSmaller', takeawayArgs),
        lowerLarger: t('takeawayLowerLarger', takeawayArgs),
    }[heroTakeawayCase(stats)];
    const period = t('period', {
        v0: formatPeriodMonth(stats.periodStart),
        v1: formatPeriodMonth(stats.periodEnd),
    });

    return (
        <header className="border-b border-secondary-700 py-10 text-center">
            <div className="page-container">
                <p className={cn(LABEL_KO, 'mb-2')}>
                    {t('eyebrow', { period })}
                </p>
                <h1 className="mb-3 text-2xl font-bold text-balance text-secondary-50 sm:text-3xl">
                    {t('title', {
                        v0: periodYears(stats.periodStart, stats.periodEnd),
                    })}
                </h1>
                <p className="mx-auto mb-4 max-w-2xl text-base leading-relaxed font-semibold text-pretty text-secondary-100 sm:text-lg">
                    {takeaway}
                </p>
                <p className="mx-auto mb-8 max-w-2xl text-sm leading-relaxed text-pretty text-secondary-400 sm:text-base">
                    {t('lead', { v0: stats.perTicker.length })}
                    <br />
                    {t('disclaimer')}
                </p>
                <StatGrid stats={stats} />
            </div>
        </header>
    );
}
