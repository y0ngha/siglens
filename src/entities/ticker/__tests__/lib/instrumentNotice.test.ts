import {
    runAnalysis,
    type AnalysisInstrument,
    type CacheProvider,
    type InstrumentKind,
    type InstrumentNotice,
} from '@y0ngha/siglens-core';
import { buildFallbackAnalysis } from '@/entities/analysis/lib/fallbackAnalysis';
import {
    instrumentNoticeFor,
    pickInstrumentNotice,
} from '@/entities/ticker/lib/instrumentNotice';

const KINDS = Object.keys({
    stock: true,
    etf: true,
    leveraged_etf: true,
    inverse_etf: true,
    etn: true,
    crypto: true,
} satisfies Record<InstrumentKind, true>) as InstrumentKind[];
const MULTIPLES = [-3, -1, 0, 1, 1.5, 2, NaN, Infinity, undefined];

/** `instrumentNotice`가 생기기 전에 저장된 분석. core는 읽을 때 `instrument`로 이 필드를 채운다. */
const STORED = {
    ...buildFallbackAnalysis('저장된 분석'),
    summary: '저장된 분석',
    trend: 'bullish',
};
const cache: CacheProvider = {
    get: async <T>(): Promise<T | null> => STORED as T,
    set: async () => {},
    delete: async () => {},
};

/** core의 규칙. 캐시 적중 결과의 필드로 읽는다(모델은 부르지 않는다). */
async function coreNotice(
    instrument: AnalysisInstrument | undefined
): Promise<InstrumentNotice | null | undefined> {
    const run = await runAnalysis('SPY', 'SPY', '1Day', false, undefined, {
        instrument,
        cache,
        skipEnqueueIfMiss: true,
        tierContext: { userId: null, tier: 'free' },
    });
    if (run.status !== 'cached') throw new Error(`not cached: ${run.status}`);
    return run.result.instrumentNotice;
}

describe('instrumentNoticeFor', () => {
    it.each(KINDS)('%s: 모든 배수에서 core와 같다', async kind => {
        for (const leverage of MULTIPLES) {
            const instrument: AnalysisInstrument =
                leverage === undefined ? { kind } : { kind, leverage };
            expect(instrumentNoticeFor(instrument), `${kind} ${leverage}`).toBe(
                await coreNotice(instrument)
            );
        }
    });

    it('상품 종류를 모르면 core와 같이 안내가 없다', async () => {
        expect(instrumentNoticeFor(undefined)).toBeNull();
        expect(await coreNotice(undefined)).toBeNull();
    });

    it.each<[AnalysisInstrument, InstrumentNotice | null]>([
        [{ kind: 'stock' }, null],
        [{ kind: 'etn' }, 'etf'],
        [{ kind: 'etn', leverage: 3 }, 'leveraged_etf'],
        [{ kind: 'inverse_etf', leverage: 3 }, 'inverse_etf'],
    ])('%o → %s', (instrument, expected) => {
        expect(instrumentNoticeFor(instrument)).toBe(expected);
    });
});

describe('pickInstrumentNotice', () => {
    it.each<
        [
            InstrumentNotice | null | undefined,
            InstrumentNotice | null | undefined,
            InstrumentNotice | null,
        ]
    >([
        // 결과에 값이 없으면 페이지의 값이다.
        [undefined, 'etf', 'etf'],
        [null, 'inverse_etf', 'inverse_etf'],
        [null, null, null],
        [undefined, undefined, null],
        // 결과의 값이 있으면 그 값이다.
        ['inverse_etf', 'etf', 'inverse_etf'],
        ['leveraged_etf', null, 'leveraged_etf'],
        ['leveraged_etf', 'inverse_etf', 'leveraged_etf'],
        ['etf', 'etf', 'etf'],
        ['etf', null, 'etf'],
        // 결과가 일반 펀드인데 페이지가 더 구체적으로 알면 페이지의 값이다.
        ['etf', 'inverse_etf', 'inverse_etf'],
        ['etf', 'leveraged_etf', 'leveraged_etf'],
    ])('결과 %s, 페이지 %s → %s', (fromResult, fromPage, expected) => {
        expect(pickInstrumentNotice(fromResult, fromPage)).toBe(expected);
    });
});
