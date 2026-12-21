import { useTranslations } from 'next-intl';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { formatAnalyzedAt } from '@/shared/lib/formatAnalyzedAt';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { TrendHeadline } from '@/widgets/analysis/sections/AnalysisConclusionCard';
import { resolveTrendDisplay } from '@/widgets/analysis/utils/trendUtils';
import type { HomeAnalysisSample as HomeAnalysisSampleData } from '../_lib/loadHomeAnalysisSample';

const HEADING_ID = 'home-analysis-sample-heading';

interface HomeAnalysisSampleProps {
    readonly sample: HomeAnalysisSampleData;
    /** 종목 표시 이름(로케일별). 제목과 링크 글자에 들어간다. */
    readonly name: string;
}

/**
 * 홈 히어로 아래의 실제 분석 한 건 — 처음 온 사람에게 종목을 넣으면 무엇이 나오는지 누르기 전에 보여 준다.
 *
 * 판정 한 줄은 종목 화면의 "한눈에 보기"와 같은 `TrendHeadline`이다. 무료 등급 캐시는 가격을 가리므로 가격 행은
 * 그리지 않고, "회원 전용"도 쓰지 않는다. 판정, 요약 첫 문장, 분석 시각, 그리고 그 종목 화면으로 가는 링크뿐이다.
 * 서버 HTML에 그대로 들어가 나중에 끼어들며 아래를 밀지 않는다.
 *
 * 동기 서버 컴포넌트다(`HomeTodayMarket`과 같다) — 번역은 서버 컴포넌트의 `useTranslations`로 읽는다.
 */
export function HomeAnalysisSample({ sample, name }: HomeAnalysisSampleProps) {
    const t = useTranslations('app.home.analysisSample');
    // 분석 시각의 음성 이름표는 종목 화면 카드와 같은 키다.
    const tConclusion = useTranslations('widgets.analysis.conclusion');
    const tLabel = useTranslations('shared.enumLabel');
    const trendLabel =
        resolveTrendDisplay(sample.model.trend, tLabel)?.label ?? null;

    return (
        <section
            aria-labelledby={HEADING_ID}
            className={cn(SURFACE_CARD, 'p-5 sm:p-6')}
        >
            <div className="flex items-baseline justify-between gap-3">
                <h2 id={HEADING_ID} className={cn(HEADING_SECTION, 'min-w-0')}>
                    {t('heading', { v0: name })}
                </h2>
                {sample.analyzedAt !== null && (
                    <time
                        dateTime={sample.analyzedAt}
                        className="shrink-0 text-xs whitespace-nowrap text-secondary-400"
                    >
                        <span className="sr-only">
                            {tConclusion('analyzedAt')}{' '}
                        </span>
                        {formatAnalyzedAt(sample.analyzedAt)}
                    </time>
                )}
            </div>
            <p className="mt-2 flex h-7 items-center text-lg font-semibold">
                <TrendHeadline model={sample.model} trendLabel={trendLabel} />
            </p>
            {sample.summary !== null && (
                <p className="mt-2 text-sm leading-relaxed text-secondary-300">
                    {sample.summary}
                </p>
            )}
            <Link
                href={`/${sample.symbol}`}
                prefetch={false}
                className={cn(LINK_ACTION, 'mt-2')}
            >
                {t('link', { v0: name })}
                <span aria-hidden="true">→</span>
            </Link>
        </section>
    );
}
