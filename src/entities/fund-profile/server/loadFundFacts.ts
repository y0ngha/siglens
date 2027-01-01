import 'server-only';
import type { AnalysisInstrument } from '@y0ngha/siglens-core';
import { buildFundView, hasIndexableFundFacts } from '../lib/fundView';
import type { FundSources, FundView } from '../model';
import { loadFundSources } from './loadFundSources';

/** 펀드 화면이 그릴 값과 색인 판정. */
export interface FundFacts extends Pick<
    FundSources,
    'profileFailed' | 'holdingsFailed' | 'weightsFailed'
> {
    readonly view: FundView;
    /** 프로필과 보유 종목을 모두 읽었는가. `false`면 색인 판정을 믿을 수 없어 `indexable`도 `false`다. */
    readonly complete: boolean;
    readonly indexable: boolean;
}

/**
 * 펀더멘털 탭(펀드)의 본문, 메타데이터, 프리웜 스탬프가 함께 쓰는 값. 같은 결과 하나로 그리고 색인을 정해야 셋이 갈리지
 * 않는다. 던지지 않는다({@link loadFundSources}).
 */
export async function loadFundFacts(
    symbol: string,
    fmpSymbol: string | undefined,
    instrument: AnalysisInstrument | undefined
): Promise<FundFacts> {
    const { profileFailed, holdingsFailed, weightsFailed, ...sources } =
        await loadFundSources(symbol, fmpSymbol);
    const view = buildFundView(sources, instrument);
    const complete = !profileFailed && !holdingsFailed;
    return {
        view,
        profileFailed,
        holdingsFailed,
        weightsFailed,
        complete,
        indexable: complete && hasIndexableFundFacts(view),
    };
}
