import 'server-only';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { loadStoredInstrumentProfile } from '@/entities/ticker/server/loadInstrumentProfile';
import { profileIdForSymbol } from '@/shared/config/marketProfile/registry';
import type { AssetClass } from '@/shared/config/marketProfile/types';
import type { ShareableKind } from '@/shared/db/constants';

/**
 * 공유 화면의 상품 종류. 종합 분석의 쉬운 글이 펀드에서 기업 주제를 "펀드"라고 부르는 데만 쓰므로 다른 종류의 공유와 코인은
 * 읽지 않는다.
 *
 * 스냅샷에는 종류가 없어 지금 저장된 이름과 이미 캐시된 상장 유형, ETF 여부로 정한다. 공급자를 부르지 않고 심볼별 데이터 캐시
 * 항목도 만들지 않는다. 그 값으로 펀드인 줄 모르면 회사로 보고 제목은 "기업"이다.
 */
export async function shareInstrumentKind(
    kind: ShareableKind,
    ticker: string,
    assetClass: AssetClass
): Promise<InstrumentKind | undefined> {
    if (kind !== 'overall' || assetClass === 'crypto') return undefined;
    const instrument = await loadStoredInstrumentProfile(
        ticker,
        profileIdForSymbol(ticker)
    );
    return instrument?.kind;
}
