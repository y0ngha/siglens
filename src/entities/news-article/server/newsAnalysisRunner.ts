import 'server-only';
import {
    runNewsAnalysis,
    type EnrichedNewsItem,
    type SubmitNewsAnalysisOptions,
    type RunNewsAnalysisResult,
} from '@y0ngha/siglens-core';
import { getNextEarningsReport } from '@/entities/earnings-report/api';
// 뉴스 분석과 종합 분석의 뉴스 축이 같은 매크로 캘린더를 넘겨야 core의 뉴스 캐시 키가 두 경로에서 일치한다.
import { loadNewsMacroCalendar } from '@/entities/economy/api/loadNewsMacroCalendar';
import { resolveNewsMarketContext } from '@/entities/market-expectations/api/resolveAnalysisMarketContext';
import { newsInstrumentKindFor } from '@/entities/ticker/lib/assetClassification';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import { getDatabaseClient } from '@/shared/db/client';
import type { Locale } from '@/shared/i18n/locales';
import { resolveReasoning } from '@/shared/lib/byokGate';
import {
    resolveCallerKeyOptions,
    type AnalysisCaller,
} from '@/shared/lib/byokOnly';
import { DrizzleNewsRepository } from '../api';
import { buildAnalysisNewsItems } from '../lib/buildAnalysisNewsItems';
import { NEWS_ANALYSIS_LOOKBACK_MS } from '../lib/newsLookback';

/** 뉴스 분석 본문의 입력 — 쿠키 액션과 공개 API가 같은 형상으로 넘긴다. */
export interface ExecuteNewsAnalysisParams {
    /** 누구의 이름으로 어떤 키로 부르는지 — 쿠키 액션도 공개 API도 호출부가 정해 넘긴다. */
    readonly caller: AnalysisCaller;
    readonly symbol: string;
    readonly companyName: string;
    readonly modelId: SubmitNewsAnalysisOptions['modelId'];
    readonly locale: Locale;
    /** 클라이언트 "깊은 생각" 토글 — `resolveReasoning`이 tier로 한 번 더 거른다. */
    readonly reasoning?: boolean;
    readonly signal?: AbortSignal;
    /** 캐시만 읽고 미스면 생성하지 않는다(`miss_no_trigger`). */
    readonly cacheOnly?: boolean;
}

/** 뉴스 분석의 프롬프트를 정하는 core 옵션. 모델·키·캐시·등급은 호출부가 더한다. */
export type NewsPromptOptions = Pick<
    SubmitNewsAnalysisOptions,
    | 'symbol'
    | 'companyName'
    | 'locale'
    | 'news'
    | 'upcomingCalendar'
    | 'macroCalendar'
    | 'assetClass'
    | 'instrumentKind'
    | 'currency'
    | 'marketContext'
>;

/**
 * 뉴스 분석의 입력(저장된 보강 뉴스·실적·매크로 캘린더·시장 기대)을 모은다. 서버가 모델을 부르는 `executeNewsAnalysis`와
 * MCP 클라이언트의 모델이 쓰는 `prepare_analysis`가 같이 써서, 같은 종목이면 두 길이 같은 프롬프트를 받는다.
 */
export async function loadNewsPromptOptions({
    symbol,
    companyName,
    locale,
}: Pick<
    ExecuteNewsAnalysisParams,
    'symbol' | 'companyName' | 'locale'
>): Promise<NewsPromptOptions> {
    // 프로필을 한 번만 resolve해 assetClass와 currency를 모두 거기서 얻는다
    // (runOverallAnalysisAction/prewarmOverall과 같은 방식).
    const marketProfile = await resolveMarketProfile(symbol);
    const descriptor = getDescriptor(marketProfile);
    const { assetClass } = descriptor;
    const { db } = getDatabaseClient();
    const newsRepo = new DrizzleNewsRepository(db);

    const [rows, next, macroCalendar, marketContext] = await Promise.all([
        newsRepo.listBySymbol(symbol, NEWS_ANALYSIS_LOOKBACK_MS),
        getNextEarningsReport(symbol, db),
        loadNewsMacroCalendar(),
        // 기사가 다룰 만한 가까운 일정의 확률. 스위치가 꺼져 있거나 읽기가 실패하면 `undefined`(옵션 생략).
        resolveNewsMarketContext({ assetClass, symbol }),
    ]);

    // buildAnalysisNewsItems가 집계 프롬프트가 보는 기사를 제한한다(priceImpact 상위 25건).
    // submitOverallAnalysisAction이 같은 파이프라인을 공유해 news axis cache가 같은 키로
    // hit한다.
    const enrichedNews: ReadonlyArray<EnrichedNewsItem> =
        buildAnalysisNewsItems(rows);

    return {
        symbol,
        // 화면 로케일을 AI 산출물 언어로 그대로 넘긴다 — core 0.53.0부터
        // 받는다. `ko`는 접미 없는 기존 캐시 키를 그대로 맞힌다.
        locale,
        companyName,
        news: enrichedNews,
        upcomingCalendar: next !== null ? [next] : [],
        // overall 뉴스 축과 같은 헬퍼 — 캐시 키 일치 불변식.
        macroCalendar,
        assetClass,
        // 펀드(ETF·지수)는 매크로 위주 일정 — 네 뉴스 경로가 같은 함수로 내야 같은 캐시 키를 쓴다.
        instrumentKind: newsInstrumentKindFor(symbol, companyName),
        // core는 통화를 심볼에서 추론하지 않는다 — 한국 종목 프레이밍·실적 추정 통화.
        currency: descriptor.priceFormat.currency,
        // 종합 분석의 뉴스 축과 같은 값 — 같은 캐시 키를 쓴다.
        ...(marketContext !== undefined ? { marketContext } : {}),
    };
}

/**
 * 뉴스 분석 본문 — 저장된 보강 뉴스·실적·매크로 캘린더를 모아 core `runNewsAnalysis`.
 *
 * `submitNewsAnalysisAction`(쿠키 세션)과 공개 API의 `run_fresh_analysis`가 공유한다. 세션을 읽지
 * 않고 `caller`만 쓴다. 예외는 삼키지 않고 던진다(호출부가 각자 오류 모양으로 바꾼다).
 */
export async function executeNewsAnalysis({
    caller,
    symbol,
    companyName,
    modelId,
    locale,
    reasoning,
    signal,
    cacheOnly = false,
}: ExecuteNewsAnalysisParams): Promise<RunNewsAnalysisResult> {
    const keyOptions = resolveCallerKeyOptions(caller, cacheOnly);
    return await runNewsAnalysis({
        ...(await loadNewsPromptOptions({ symbol, companyName, locale })),
        modelId,
        tier: caller.tier,
        reasoning: resolveReasoning(caller.tier, reasoning),
        // 2026-09-27: 더 이상 UA로 가르지 않는다 — 봇의 캐시 미스도 사람과
        // 같은 본문을 생성해야 한다(siglens/src/app/api/analysis/stream/route.ts
        // 상단 불변식과 동일 원칙). `cacheOnly`는 UA가 아니라 클라이언트의 AI 자동
        // 실행 게이트(첫 입력 전 조회)에서 온다.
        skipEnqueueIfMiss: cacheOnly,
        signal,
        ...keyOptions,
    });
}
