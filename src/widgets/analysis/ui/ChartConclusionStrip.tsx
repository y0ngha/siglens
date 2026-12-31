'use client';

import type { InstrumentKind, Trend } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import type { ChartConclusionPeek } from '@/entities/analysis/lib/chartConclusionPeek';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { formatAnalysisPrice } from '@/shared/lib/analysisPriceFormat';
import { LINK_ACTION, TOUCH_TARGET_44 } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { trackPathClick } from '@/shared/lib/funnel/usageEvents';
import { PLACEHOLDER_ON_CARD, SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { useChartConclusionPeek } from '../hooks/useChartConclusionPeek';
import { TrendHeadline } from '../sections/TrendHeadline';
import type { ConclusionModel } from '../utils/conclusionModel';
import { resolveTrendDisplay } from '../utils/trendUtils';

interface ChartConclusionStripProps {
    /** 대문자 티커. 링크 목적지(차트 탭 `/{symbol}`)와 가격 표기의 통화 판정에 쓴다. */
    symbol: string;
    /**
     * 페이지가 이미 푼 시장 프로필. 엿보기가 차트 탭 시드와 같은 캐시 키(비교 지수·시장 기대 맥락)를 맞추는 데 쓴다 —
     * 서버가 공개 입력으로 프로필을 다시 찾지 않게 페이지가 넘긴다(`peekChartConclusionForCaller`).
     */
    marketProfile: MarketProfileId;
    /** 페이지가 자산 정보로 정한 상품 종류(`resolveInstrumentProfile`). 캐시 키(`:inst=`)를 맞춘다. 모르면 `undefined`. */
    instrumentKind: InstrumentKind | undefined;
}

const SKELETON = cn(
    PLACEHOLDER_ON_CARD,
    'animate-pulse rounded motion-reduce:animate-none'
);

/**
 * 가격 표기의 KRX 호가표. 띠는 종목이 주식인지 ETF인지 모른다(서버 조회가 필요하다). 가장 촘촘한 ETF 표('etp')는
 * 주식 호가에 맞춘 값도, ETF 호가에 맞춘 값도 바꾸지 않는다(모든 가격대에서 주식 호가 단위가 ETF 호가 단위의
 * 배수다) — core가 이미 호가에 맞춰 캐시한 키 레벨을 그대로 보인다. 주식 표로 깎으면 ETF 값(`40,125`)이 `40,150`이 된다.
 * shortcut: core가 호가로 반올림하기 전에 캐시된 옛 한국 주식 결과는 주식 호가가 아닌 5원 단위로 보일 수 있다,
 * 띠가 종목의 호가표를 받게 되면 그 값으로 바꾼다.
 */
const STRIP_KRX_TICK_TABLE = 'etp';

/** 저항·지지 값 색. 한눈에 보기 카드(`AnalysisConclusionCard`)와 같다. */
const LEVEL_COLOR = {
    support: 'text-ui-success-text',
    resistance: 'text-ui-danger-text',
} as const;

type LevelKind = keyof typeof LEVEL_COLOR;

/** 띠에 그릴 수 있는 가격만 남긴다 — 서버가 가렸거나 분석에 없는 값(`null`)은 칸째 뺀다. */
function visibleLevels(
    peek: ChartConclusionPeek
): { kind: LevelKind; price: number }[] {
    return (['support', 'resistance'] as const).flatMap(kind => {
        const price = peek[kind];
        return price === null ? [] : [{ kind, price }];
    });
}

/** `TrendHeadline`은 모델의 추세만 읽는다. 엿보기 결과의 추세만 실어 넘긴다. */
function headlineModel(trend: Trend | null): ConclusionModel {
    return {
        trend,
        support: { kind: 'none' },
        resistance: { kind: 'none' },
        invalidation: null,
        isPlanVoid: false,
    };
}

/**
 * 탭 화면(뉴스·공포 탐욕·펀더멘털·재무제표·수급·옵션·의회 거래) 제목 아래의 결론 띠 — 같은 종목의 차트 분석 판정
 * 한 줄과, 보이는 가격이 있으면 지지선·저항선, 그리고 차트 탭으로 가는 링크.
 *
 * 데이터는 읽기 전용 엿보기(`useChartConclusionPeek`)다 — 분석을 만들지 않고, 비회원 하루 무료 공개 미터도 쓰지 않는다.
 * 비회원은 가격이 가려져 판정만 보인다. 가려진 값에 "회원 전용"을 쓰지 않는다 — 띠는 차트로 가는 길이고 잠금
 * 안내는 차트 탭의 카드가 맡는다. 캐시가 없으면 없다고 말하고 같은 링크를 둔다. 차트 탭에는 두지 않는다.
 *
 * 가격이 보이면 두 줄(`h-6` + `h-5`), 가격이 없으면 한 줄이다. 빈 둘째 줄은 두지 않는다. 링크는 1행에 보이는 높이 `h-6`으로
 * 서고 누를 높이만 44px로 넓힌다(`TOUCH_TARGET_44`, DESIGN.md#DS-23) — 가격 줄이 링크 아래 전폭을 써서 360px에서도 원화
 * 가격 두 개가 잘리지 않는다.
 */
export function ChartConclusionStrip({
    symbol,
    marketProfile,
    instrumentKind,
}: ChartConclusionStripProps) {
    const t = useTranslations('widgets.analysis.conclusionStrip');
    const tConclusion = useTranslations('widgets.analysis.conclusion');
    const tLabel = useTranslations('shared.enumLabel');
    const locale = useResolvedLocale();
    const state = useChartConclusionPeek(symbol, marketProfile, instrumentKind);

    const levelLabel: Record<LevelKind, string> = {
        support: tConclusion('support'),
        resistance: tConclusion('resistance'),
    };

    // 보일 가격이 없으면(비회원, 분석 없음) 아래 줄은 빈 칸이다. 대기 중에는 회원 값이 올 수 있어 자리를 둔다.
    const isSingleRow =
        state.status === 'none' ||
        (state.status === 'ready' && visibleLevels(state.peek).length === 0);

    return (
        <div
            data-chart-conclusion-strip={state.status}
            aria-busy={state.status === 'pending'}
            className={cn(
                SURFACE_CARD,
                'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2',
                !isSingleRow && 'grid-rows-[1.5rem_1.25rem]'
            )}
        >
            {state.status === 'pending' && (
                <>
                    <span aria-hidden className={cn(SKELETON, 'h-4 w-32')} />
                    <span
                        aria-hidden
                        className={cn(
                            SKELETON,
                            'col-span-2 row-start-2 h-3 w-48'
                        )}
                    />
                </>
            )}
            {state.status === 'none' && (
                <p className="line-clamp-2 text-sm leading-5 text-secondary-300">
                    {t('none')}
                </p>
            )}
            {state.status === 'ready' && (
                <>
                    <p className="flex min-w-0 items-center text-base font-semibold">
                        <TrendHeadline
                            model={headlineModel(state.peek.trend)}
                            trendLabel={
                                resolveTrendDisplay(state.peek.trend, tLabel)
                                    ?.label ?? null
                            }
                        />
                    </p>
                    {!isSingleRow && (
                        <dl className="col-span-2 row-start-2 flex min-w-0 items-center gap-x-3 text-xs whitespace-nowrap">
                            {visibleLevels(state.peek).map(
                                ({ kind, price }) => (
                                    <div
                                        key={kind}
                                        className="flex items-center gap-1"
                                    >
                                        <dt className="text-secondary-400">
                                            {levelLabel[kind]}
                                        </dt>
                                        <dd
                                            className={cn(
                                                'font-medium tabular-nums',
                                                LEVEL_COLOR[kind]
                                            )}
                                        >
                                            {formatAnalysisPrice(
                                                price,
                                                symbol,
                                                locale,
                                                {
                                                    krxTickTable:
                                                        STRIP_KRX_TICK_TABLE,
                                                }
                                            )}
                                        </dd>
                                    </div>
                                )
                            )}
                        </dl>
                    )}
                </>
            )}
            {/* 탭에서 차트 분석으로 넘어간 이동(`path_clicked`의 `strip_chart`)은 이 링크 한 곳에서 센다. */}
            <Link
                href={`/${symbol}`}
                prefetch={false}
                onClick={event => trackPathClick('strip_chart', event)}
                className={cn(
                    LINK_ACTION,
                    TOUCH_TARGET_44,
                    'col-start-2 row-start-1 h-6 min-h-0 shrink-0 whitespace-nowrap'
                )}
            >
                {t('link')} <span aria-hidden="true">→</span>
            </Link>
        </div>
    );
}
