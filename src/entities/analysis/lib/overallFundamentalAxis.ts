import type { AssetClass } from '@y0ngha/siglens-core';
import {
    isFundKind,
    type InstrumentKind,
} from '@/entities/ticker/lib/fundKind';

/** core 종합 분석 옵션 가운데 펀더멘털 축을 빼는 부분. 빼지 않을 때는 필드가 없다. */
export interface OverallFundamentalAxisOption {
    readonly skipFundamental?: true;
}

/**
 * 종합 분석에서 펀더멘털 축을 뺄지. 펀드(ETF, ETN)면 `skipFundamental`을 켜고, 그 밖에는 옵션을 싣지 않는다. 코인은 core가
 * `assetClass`로 이미 빼므로 여기서 켜지 않는다.
 *
 * core는 이 옵션을 엿보기 키에도 접는다(`:fundamental=skip`). 그래서 종합 분석을 만드는 경로(실행기, 프리웜), 넘겨주기,
 * 엿보기가 모두 이 함수로 정한다. 값이 갈리면 엿보기가 펀드의 결과를 찾지 못하고, 예전에 회사처럼 만든 결과를 만료될 때까지
 * 내준다.
 *
 * 종류를 읽지 못했으면(`undefined`) 회사처럼 옵션 없이 돌고, 그 결과는 옵션 없는 키에 남는다. 엿보기도 같은 규칙의 로더로
 * 종류를 정하므로 그쪽도 모르면 그 키를 읽고, 종류를 알게 되면 펀드 키를 읽어 그 결과와 섞이지 않는다.
 *
 * @param assetClass - 자산군. 따로 읽지 않는 엿보기는 `undefined`를 넘겨도 된다. 코인은 종류도 `crypto`라 펀드가 아니다.
 */
export function overallFundamentalAxisOption(
    kind: InstrumentKind | undefined,
    assetClass: AssetClass | undefined
): OverallFundamentalAxisOption {
    return assetClass !== 'crypto' && isFundKind(kind)
        ? { skipFundamental: true }
        : {};
}
