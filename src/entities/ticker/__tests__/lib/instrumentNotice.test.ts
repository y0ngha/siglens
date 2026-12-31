import type {
    AnalysisInstrument,
    InstrumentNotice,
} from '@y0ngha/siglens-core';
import { instrumentNoticeFor } from '@/entities/ticker/lib/instrumentNotice';

describe('instrumentNoticeFor — core 3.27.0 instrumentNoticeOf와 같은 표', () => {
    it.each<[AnalysisInstrument | undefined, InstrumentNotice | null]>([
        [undefined, null],
        [{ kind: 'stock' }, null],
        [{ kind: 'crypto' }, null],
        [{ kind: 'etf' }, 'etf'],
        [{ kind: 'etn' }, 'etf'],
        [{ kind: 'etf', leverage: 1 }, 'etf'],
        [{ kind: 'etf', leverage: 0 }, 'etf'],
        [{ kind: 'etf', leverage: Number.NaN }, 'etf'],
        [{ kind: 'etn', leverage: 3 }, 'leveraged_etf'],
        [{ kind: 'etn', leverage: -2 }, 'inverse_etf'],
        [{ kind: 'etf', leverage: -1 }, 'inverse_etf'],
        [{ kind: 'stock', leverage: 2 }, 'leveraged_etf'],
        [{ kind: 'leveraged_etf' }, 'leveraged_etf'],
        [{ kind: 'leveraged_etf', leverage: -3 }, 'leveraged_etf'],
        [{ kind: 'inverse_etf', leverage: 3 }, 'inverse_etf'],
    ])('%o → %s', (instrument, expected) => {
        expect(instrumentNoticeFor(instrument)).toBe(expected);
    });
});
