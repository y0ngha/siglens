import 'server-only';
import type {
    AnalysisInstrument,
    KrxTickTable,
    MarketSessionSpec,
    PriorAnalysis,
    Timeframe,
} from '@y0ngha/siglens-core';
import { listEarningsDates } from '@/entities/earnings-report/api';
import { cacheKeyedMarketEventsInput } from '@/entities/news-article/lib/marketEventsLookback';
import {
    findPromptMarketEvents,
    type PromptMarketEvents,
} from '@/entities/news-article/marketEventsRepository';
import { loadInstrumentProfile } from '@/entities/ticker/server/loadInstrumentProfile';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { SiglensDatabase } from '@/shared/db/types';
import { DrizzleAnalysisHistoryRepository } from '../analysisHistoryRepository';
import { companyEarningsDates } from '../lib/companyEarningsDates';

/** core 기술적 분석의 프롬프트 입력. 필드 이름이 core 옵션과 같아 그대로 펼쳐 넘긴다. */
export interface TechnicalPromptInputs extends PromptMarketEvents {
    priorAnalyses: readonly PriorAnalysis[];
    /** 이 회사의 실적 발표일. `undefined`는 캘린더 모름(안전 쪽)이다. 회사가 아닌 상품도 `undefined`다. */
    earningsDates: readonly string[] | undefined;
    /** 상품 종류. 모르면 `undefined`(옵션 생략). `kind`가 캐시 키에 접힌다. */
    instrument: AnalysisInstrument | undefined;
}

export interface LoadTechnicalPromptInputsParams {
    symbol: string;
    timeframe: Timeframe;
    /** core에 넘기는 것과 **같은 값**이어야 한다. 이력 경계와 이벤트 창이 core 캐시 키·만료 경계와 맞는다. */
    session: MarketSessionSpec;
    /** core에 넘기는 것과 같은 호가표(`resolveKrxTickTable`). 국내 상장 종목이 펀드인지를 이것으로 정한다. */
    krxTickTable: KrxTickTable | undefined;
    /** 실적일을 읽는 법. 기본은 DB만 읽는다. 프리웜만 읽기 전에 갱신하는 `resolveEarningsDates`를 넘긴다. */
    readEarningsDates?: typeof listEarningsDates;
}

/**
 * 읽기가 실패했을 때: `'absent'`는 로그를 남기고 없는 것으로 둔다, `'reject'`는 그대로 던진다. 단독 기술적 분석은 `'absent'`,
 * 종합 분석은 `'reject'`다.
 */
type OnReadFailure = 'absent' | 'reject';

/** 한 입력의 읽기. 실패하면 `onFailure`를 따른다. */
async function readOr<T>(
    part: string,
    absent: T,
    read: (db: SiglensDatabase) => Promise<T>,
    onFailure: OnReadFailure = 'absent'
): Promise<T> {
    try {
        return await read(getDatabaseClient().db);
    } catch (error) {
        if (onFailure === 'reject') throw error;
        console.error(
            `[analysisPromptInputs] ${part} read failed:`,
            redactDbErrorForLog(error)
        );
        return absent;
    }
}

/** 이력과 이벤트를 읽는 창과 실패 처리. `session`은 core에 넘기는 것과 같은 값이어야 한다. */
interface PromptReadParams extends Pick<
    LoadTechnicalPromptInputsParams,
    'symbol' | 'timeframe' | 'session'
> {
    onFailure?: OnReadFailure;
}

/**
 * 프롬프트에 실을 이전 분석. 언제나 technical 이력을 읽는다: 종합 결과에는 `PriorAnalysis`가 요구하는 trend·riskLevel이 없어
 * `toPriorAnalysis`가 버리므로 `tab: 'overall'`로는 비어 있다. 종합 자신의 이력은 `axis: 'overall'`로 그 recency 윈도우에서 읽는다.
 */
export function readPriorAnalyses({
    symbol,
    timeframe,
    session,
    axis,
    onFailure,
}: PromptReadParams & { axis?: 'overall' }): Promise<readonly PriorAnalysis[]> {
    return readOr<readonly PriorAnalysis[]>(
        'history',
        [],
        db =>
            new DrizzleAnalysisHistoryRepository(db).findRecentForPrompt({
                symbol,
                timeframe,
                tab: 'technical',
                ...(axis !== undefined && { axis }),
                session,
            }),
        onFailure
    );
}

/** 프롬프트에 실을 시장 이벤트: 캐시 키에 접히는 묶음과 그 컷 뒤의 최신 묶음. */
export function readPromptMarketEvents({
    symbol,
    timeframe,
    session,
    onFailure,
}: PromptReadParams): Promise<PromptMarketEvents> {
    const now = new Date();
    return readOr<PromptMarketEvents>(
        'market events',
        { marketEvents: [], freshMarketEvents: [] },
        db =>
            findPromptMarketEvents(
                db,
                cacheKeyedMarketEventsInput(symbol, timeframe, session, now),
                now
            ),
        onFailure
    );
}

/**
 * 기술적 분석 프롬프트 입력(이력, 키에 접히는 이벤트, 최신 이벤트, 실적일, 상품 종류)을 한 번에 읽는다. 스트림, 에이전트의
 * 새 분석, 공개 API, 프리웜이 모두 이 함수를 쓴다. 경로마다 입력이 다르면 같은 분석의 캐시 키가 갈린다.
 *
 * core가 `priorAnalyses`·`marketEvents`·`instrument.kind`를 캐시 키에 접으므로 `runAnalysis` 호출 **전에** 확정돼야
 * 한다(미스 때로 미루면 키 계산과 프롬프트 렌더가 같은 요청에 서로 다른 이력을 본다). 스트림에서는 동시성 상한 검사
 * **뒤**에서 부른다 — 503으로 거절될 요청이 이 쿼리들을 내지 않게 해서 용량 급증 때 DB 부하를 얹지 않는다. 봇 요청도
 * 같은 값을 읽는다. 저장된 결과를 찾는 키가 사람과 같아야 한다.
 *
 * `freshMarketEvents`·`earningsDates`는 캐시 키에 접히지 않는다. 읽지 못한 입력은 없는 것으로 둔다.
 */
export async function loadTechnicalPromptInputs({
    symbol,
    timeframe,
    session,
    krxTickTable,
    readEarningsDates = listEarningsDates,
}: LoadTechnicalPromptInputsParams): Promise<TechnicalPromptInputs> {
    const window = { symbol, timeframe, session };
    const [priorAnalyses, events, earningsDates, instrument] =
        await Promise.all([
            readPriorAnalyses(window),
            readPromptMarketEvents(window),
            readOr<readonly string[] | undefined>(
                'earnings dates',
                undefined,
                db => readEarningsDates(symbol, db)
            ),
            loadInstrumentProfile(symbol, krxTickTable),
        ]);
    return {
        priorAnalyses,
        ...events,
        earningsDates: companyEarningsDates(instrument, earningsDates),
        instrument,
    };
}
