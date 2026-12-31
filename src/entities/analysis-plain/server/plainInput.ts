import 'server-only';
import {
    extractProse,
    type ProseEntry,
} from '@/entities/analysis-translation/lib/proseFields';
import type { Locale } from '@/shared/i18n/locales';
import { isAsOfFixedByAnalysis } from '../lib/analysisAsOf';
import { buildPlainPrompt } from '../lib/buildPlainPrompt';
import { collectFacts, type CurrencyCode } from '../lib/collectFacts';
import { dropSupersededPaths } from '../lib/supersededPaths';
import { buildInputDigest } from './plainStore';

/** 평이화할 산문 조각. 보정본이 대신하는 경로는 뺀다(`dropSupersededPaths`). */
export function readPlainEntries(analysis: unknown): ProseEntry[] {
    return dropSupersededPaths(extractProse(analysis));
}

/** {@link plainInputDigest}의 입력 — 저장된 글을 정하는 값 전부다. */
export interface PlainDigestInput {
    readonly analysis: unknown;
    readonly entries: readonly ProseEntry[];
    readonly symbol: string;
    readonly locale: Locale;
    readonly currency: CurrencyCode | undefined;
    /** 가격 기준 시점 문구(`resolvePriceAsOf`). 분석 결과가 정한 문구일 때만 키에 들어간다. */
    readonly asOf: string | undefined;
}

/**
 * 저장된 글을 찾는 키(`input_digest`). 글을 만들어 저장하는 쪽(`rewriteToPlainLanguage`)과 읽기만 하는 쪽
 * (`readStoredPlainText`)이 같은 값을 얻도록 여기 한 곳에서 만든다 — 한쪽만 바뀌면 저장된 글을 영영 찾지 못한다.
 *
 * 키는 **현재가를 뺀** 프롬프트로 만든다. 현재가는 숫자 없는 분석(fundamental·news·
 * financials)에만 실리는 실시간 시세라(`resolveCurrentPrice`), 프롬프트째 해시하면
 * 장중(크립토는 상시) 시세가 움직일 때마다 같은 분석문이 새 키를 얻어 평이화를 다시
 * 돌렸다 — 분석 1건이 아니라 조회 1분당 1~2회 과금.
 *
 * 기준일 문구(`asOf`)는 **분석 결과가 정한 것일 때만** 넣는다(`isAsOfFixedByAnalysis`). 봉 시각이 없는
 * 분석(뉴스·종합 등)의 문구는 지금의 장 상태라, 키에 넣으면 세션이 바뀔 때마다 같은 분석문을 다시 쓴다.
 * 빼도 저장된 글은 참이다 — 글은 가격 앞에 그 가격이 정해진 날짜를 박아 둔다. 프롬프트에는 그대로 싣는다.
 */
export function plainInputDigest({
    analysis,
    entries,
    symbol,
    locale,
    currency,
    asOf,
}: PlainDigestInput): string {
    const facts = collectFacts(
        analysis,
        symbol,
        currency,
        locale,
        undefined,
        isAsOfFixedByAnalysis(analysis) ? asOf : undefined
    );
    return buildInputDigest(buildPlainPrompt({ entries, facts, locale }));
}
