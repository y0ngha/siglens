import type { FearGreedSnapshot } from '@y0ngha/siglens-core';
import type { SessionClose } from './sessionClose';

/** 종목 머리에 싣는 값: 공포·탐욕 칩과 마지막 종가. 둘 다 같은 축소 봉에서 낸다. */
export interface SymbolHeaderSnapshot {
    readonly fearGreed: FearGreedSnapshot | null;
    readonly close: SessionClose | null;
}
