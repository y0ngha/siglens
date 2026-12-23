import type { KrxTickTable } from '@y0ngha/siglens-core';
import type { ApiKeyPrincipal } from '@/entities/siglens-api-key/model';
import type { ClientAnalysisSubject } from '@/entities/siglens-api-key/server/clientAnalysisStore';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';

/** 분석 하나를 준비하는 데 필요한 요청과, 모든 종류가 같이 쓰는 종목 정보. */
export interface ClientAnalysisRequest extends ClientAnalysisSubject {
    readonly principal: ApiKeyPrincipal;
    readonly companyName: string;
    readonly fmpSymbol: string | undefined;
    readonly profile: MarketProfileId;
    readonly krxTickTable: KrxTickTable | undefined;
}
