import 'server-only';
import type { AnalysisInstrument } from '@y0ngha/siglens-core';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { withCanonicalKoreanName } from '../lib/assetInfoResolution';
import { resolveIndexAlias } from '../lib/indexAlias';
import { resolveInstrumentProfile } from '../lib/instrumentProfile';
import { readFromDatabase } from './assetInfoPersistence';
import { getAssetInfoStatic } from './getAssetInfoStatic';

/**
 * core 기술적 분석에 넘기는 상품 종류(`instrument`)의 공용 로더. 분석을 쓰는 모든 경로(스트림, 에이전트, 공개 API,
 * 종합 분석의 기술 축, 프리웜)와 그 캐시를 읽는 에이전트 도구가 이 함수를 쓴다.
 *
 * `kind`는 core 분석 캐시 키(`:inst=`)에 접히고 `leverage`·`tracks`는 접히지 않는다. 경로마다 다른 이름을 읽으면 같은
 * 종목의 키가 갈리거나 같은 키에 다른 배수의 분석이 남으므로, 종목 페이지가 쓰는 것과 같은 `getAssetInfoStatic`
 * 엔트리(24시간) 하나에서 읽는다. 페이지는 이미 가진 자산 정보로 `resolveInstrumentProfile`을 바로 부른다(같은 엔트리라
 * 같은 값이다).
 *
 * 읽지 못하거나 모르는 종목이면 `undefined`이고, 호출부는 `instrument`를 넘기지 않는다. 티커로 추측하지 않는다. 던지지
 * 않는다.
 */
export async function loadInstrumentProfile(
    symbol: string
): Promise<AnalysisInstrument | undefined> {
    const upper = symbol.toUpperCase();
    try {
        return resolveInstrumentProfile(upper, await getAssetInfoStatic(upper));
    } catch (error) {
        console.warn(
            '[loadInstrumentProfile] asset info read failed, omitting the instrument:',
            redactDbErrorForLog(error)
        );
        return undefined;
    }
}

/**
 * 아무 심볼이나 들어오는 공개 읽기(`peekCachedTrendsAction`)를 위한 변형. 심볼마다 Next 데이터 캐시 항목을 만들지 않고 외부
 * 시세 제공사도 부르지 않는다: 저장된 이름(`asset_translations`)만 읽고 같은 `resolveInstrumentProfile`로 판별한다.
 * 분석을 만드는 경로에는 쓰지 않는다.
 *
 * 한계: 이름이 아직 저장되지 않은 펀드는 `undefined`이고, 저장된 이름이 막 바뀐 종목은 {@link loadInstrumentProfile}의
 * 24시간 캐시와 잠시 다를 수 있다. 둘 다 캐시 미스로 끝난다.
 */
export async function loadStoredInstrumentProfile(
    symbol: string,
    marketProfile: MarketProfileId
): Promise<AnalysisInstrument | undefined> {
    if (marketProfile === 'crypto') return { kind: 'crypto' };
    const upper = symbol.toUpperCase();
    return resolveInstrumentProfile(
        upper,
        withCanonicalKoreanName(
            resolveIndexAlias(upper) ?? (await readFromDatabase(upper))
        )
    );
}
