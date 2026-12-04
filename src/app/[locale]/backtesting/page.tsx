import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
    BACKTEST_RUN,
    BACKTEST_STATS,
    BACKTEST_TICKERS,
    BACKTEST_TRADE_ROWS,
} from '@/app/[locale]/backtesting/_lib/backtestingData';
import { buildBacktestingJsonLd } from '@/app/[locale]/backtesting/_lib/backtestingJsonLd';
import { buildBacktestingMetadata } from '@/app/[locale]/backtesting/_lib/backtestingMetadata';
import { enterLocale } from '@/shared/lib/enterLocale';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { JsonLd } from '@/shared/ui/JsonLd';
import { BacktestComparison } from '@/widgets/backtesting/BacktestComparison';
import { BacktestHero } from '@/widgets/backtesting/BacktestHero';
import { BacktestMeasuredRecord } from '@/widgets/backtesting/BacktestMeasuredRecord';
import { BacktestNextSteps } from '@/widgets/backtesting/BacktestNextSteps';
import { BacktestStrategy } from '@/widgets/backtesting/BacktestStrategy';
import { BacktestTabs } from '@/widgets/backtesting/BacktestTabs';
import { BacktestTimingCheck } from '@/widgets/backtesting/BacktestTimingCheck';
import { BacktestTradeList } from '@/widgets/backtesting/BacktestTradeList';
import { BacktestTrendRecognition } from '@/widgets/backtesting/BacktestTrendRecognition';

export async function generateMetadata({
    params,
}: {
    readonly params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    return buildBacktestingMetadata(params);
}

export default async function BacktestingPage({
    params,
}: {
    readonly params: Promise<{ locale: string }>;
}) {
    const { locale: rawLocale } = await params;
    const locale = enterLocale(rawLocale);
    const [t, tSeo, tSeoPage] = await Promise.all([
        getTranslations('app.backtesting'),
        getTranslations('shared.seo'),
        getTranslations('app.backtesting.seo'),
    ]);
    // 브레드크럼 마디는 `<title>`용 긴 제목(`AI 백테스팅 — …`)이 아니라 짧은 이름이다.
    // 화면에 보이는 마디와 `BreadcrumbList`의 `name`이 같아야 구글이 마크업을 무시하지 않는다.
    const breadcrumbLabel = t('breadcrumb');
    const { webPageJsonLd, breadcrumbJsonLd, datasetJsonLd } =
        buildBacktestingJsonLd(tSeo, tSeoPage, breadcrumbLabel, locale);
    return (
        <>
            <JsonLd data={webPageJsonLd} />
            <JsonLd data={breadcrumbJsonLd} />
            <JsonLd data={datasetJsonLd} />
            {/* main이 백테스트 컨텐츠 전체(hero h1 포함)를 감싸야 의미론적
                landmark가 페이지 주제와 일치한다. */}
            <main className="min-h-screen bg-secondary-900">
                <div className="px-6 pt-6">
                    {/* 가시 브레드크럼 — 텍스트가 BreadcrumbList JSON-LD의 `name`과
                        같아야 구글이 마크업을 무시하지 않는다. */}
                    <Breadcrumb trail={[{ label: breadcrumbLabel }]} />
                </div>
                <BacktestHero stats={BACKTEST_STATS} />
                <BacktestComparison stats={BACKTEST_STATS} />
                <BacktestTimingCheck stats={BACKTEST_STATS} />
                <BacktestTrendRecognition stats={BACKTEST_STATS} />
                <BacktestStrategy
                    run={BACKTEST_RUN.run}
                    stats={BACKTEST_STATS}
                />
                {/* 매매 목록은 서버 컴포넌트로 렌더해 탭(클라이언트)에 children으로
                    넘긴다 — 매매 데이터가 RSC 페이로드로 넘어가 행 트리가 하이드레이션되지
                    않는다. 탭은 보이는 범위만 고른다(BacktestTabs JSDoc). BacktestTabs는
                    useSearchParams()를 렌더 중 호출하지 않으므로(useBacktestFilter 참고)
                    Suspense 경계가 필요 없다. */}
                <BacktestTabs tickers={BACKTEST_TICKERS}>
                    <BacktestTradeList
                        runId={BACKTEST_RUN.run.runId}
                        rows={BACKTEST_TRADE_ROWS}
                    />
                </BacktestTabs>
                {/* 매매 목록 뒤의 측정 기록 구역. 패턴·캔들·가격대 숫자의 출처이며 분석 패널 링크가 #record로 온다. */}
                <BacktestMeasuredRecord />
                {/* 다 읽은 뒤의 다음 행동. 종목 검색이 주 버튼이고 분석 방법은 글자 링크다. */}
                <BacktestNextSteps />
                <div
                    role="note"
                    aria-label={t('page.693b62')}
                    className="border-t border-secondary-700 px-6 py-4"
                >
                    <p className="text-center text-sm text-secondary-400">
                        {t('page.8e0330')}
                    </p>
                </div>
            </main>
        </>
    );
}
