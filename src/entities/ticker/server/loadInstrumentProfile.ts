import 'server-only';
import type { AnalysisInstrument, KrxTickTable } from '@y0ngha/siglens-core';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isServerLlmAllowed } from '@/shared/lib/serverLlmPolicy';
import type { AssetInfo } from '@/shared/lib/types';
import { withCanonicalKoreanName } from '../lib/assetInfoResolution';
import { isFundKind } from '../lib/fundKind';
import { resolveIndexAlias } from '../lib/indexAlias';
import {
    needsProviderEtfFlag,
    resolveInstrumentProfile,
    resolveNamedInstrument,
} from '../lib/instrumentProfile';
import { readFromDatabase } from './assetInfoPersistence';
import { getAssetInfo } from './getAssetInfo';
import { getAssetInfoStatic } from './getAssetInfoStatic';
import { peekKrxTickTable, resolveKrxTickTable } from './resolveKrxTickTable';
import { peekUsEtfFlag, resolveUsEtfFlag } from './resolveUsEtfFlag';

/** 미국 상장 종목의 FMP `isEtf`를 어떻게 읽을지. */
type EtfFlagRead = (
    symbol: string,
    fmpSymbol: string | undefined
) => Promise<boolean | undefined>;

/** 공급자에 물어 읽는다. 실패하면 로그를 남기고 이름 규칙만 쓴다. */
const fetchEtfFlag: EtfFlagRead = (symbol, fmpSymbol) =>
    resolveUsEtfFlag(symbol, fmpSymbol).catch((error: unknown) => {
        console.warn(
            '[loadInstrumentProfile] ETF flag read failed:',
            redactDbErrorForLog(error)
        );
        return undefined;
    });

/** 이름을 읽을 자산 정보. 읽지 못하면 로그를 남기고 이름을 모르는 것(`null`)으로 둔다. */
function readAssetInfoOrNull(upper: string): Promise<AssetInfo | null> {
    const readAssetInfo = isServerLlmAllowed()
        ? getAssetInfoStatic
        : getAssetInfo;
    return readAssetInfo(upper).catch((error: unknown) => {
        console.warn(
            '[loadInstrumentProfile] asset info read failed:',
            redactDbErrorForLog(error)
        );
        return null;
    });
}

async function loadWith(
    symbol: string,
    krxTickTable: KrxTickTable | undefined,
    readEtfFlag: EtfFlagRead
): Promise<AnalysisInstrument | undefined> {
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper)) return undefined;
    const assetInfo = await readAssetInfoOrNull(upper);
    const isEtf = needsProviderEtfFlag(upper, assetInfo)
        ? await readEtfFlag(upper, assetInfo.fmpSymbol)
        : undefined;
    return resolveInstrumentProfile(upper, assetInfo, krxTickTable, isEtf);
}

/**
 * core 기술적 분석에 넘기는 상품 종류(`instrument`)의 공용 로더. 분석을 쓰는 모든 경로(스트림, 에이전트, 공개 API,
 * 종합 분석의 기술 축, 프리웜)가 이 함수를 쓴다.
 *
 * `kind`는 core 분석 캐시 키(`:inst=`)에 접히고 `leverage`·`tracks`는 접히지 않으므로 경로마다 같은 근거로 정한다.
 * - 이름: 종목 페이지가 쓰는 것과 같은 `getAssetInfoStatic` 엔트리(24시간). 읽지 못하면 이름을 모르는 것으로 두고 던지지
 *   않는다.
 * - 이름이 펀드라고 말하지 않는 미국 상장의 ETF 여부: FMP 프로필의 `isEtf`(`resolveUsEtfFlag`, 30일). 읽지 못하면 이름
 *   규칙만 쓴다. 그때 이름 규칙이 놓치는 펀드의 분석은 펀드 종류가 없는 키로 저장되고, 값을 알게 된 뒤에는 다시 읽히지
 *   않는다(다음 조회가 펀드 키로 새로 만든다).
 * - 국내 상장의 상장 유형: 호출부가 core에 넘기려고 이미 구한 `resolveKrxTickTable`의 값. 그 함수는 판정하지 못하면
 *   던지므로, 분석을 쓰는 경로는 유형을 추측한 키에 결과를 남기지 않는다.
 *
 * 서버 키 LLM을 못 쓰는 흐름(공개 API)만 `getAssetInfo`를 바로 부른다. 그 흐름은 번역을 시작하지 않으므로, 거기서 캐시를
 * 채우면 번역 없는 이름이 웹 페이지가 읽는 엔트리에 24시간 남는다. 두 길의 이름이 다를 수 있는 것은 한글명뿐이다: 미국
 * 상장은 한글명을 읽지 않아 값이 같고, 국내 상장은 펀드 여부가 같고 한글명에만 적힌 것만 다를 수 있다. ETN 여부, 방향,
 * 배수가 그러면 `kind`(캐시 키)까지, 추종 대상이 그러면 `tracks`만 다르다.
 *
 * 종목 형식이 아닌 문자열은 읽기 전에 거른다(문자열마다 캐시 항목이 생기지 않게). 종류를 모르면 `undefined`이고,
 * 호출부는 `instrument`를 넘기지 않는다. 국내 상장은 이름을 읽지 못해도 상장 유형으로 종류를 안다.
 */
export async function loadInstrumentProfile(
    symbol: string,
    krxTickTable: KrxTickTable | undefined
): Promise<AnalysisInstrument | undefined> {
    return loadWith(symbol, krxTickTable, fetchEtfFlag);
}

/**
 * 이름과 상장 유형만으로 읽은 상품 구조(배수, 방향, 추종 대상). FMP의 ETF 프로필로 펀드인지를 이미 정한 `get_etf_profile`
 * 도구용이다: 이름에서 구조를 읽었는지와 공급자가 ETF라고 했는지를 따로 답해야 해서 두 근거를 합치지 않는다.
 */
export async function loadNamedInstrumentProfile(
    symbol: string,
    krxTickTable: KrxTickTable | undefined
): Promise<AnalysisInstrument | undefined> {
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper)) return undefined;
    return resolveNamedInstrument(
        upper,
        await readAssetInfoOrNull(upper),
        krxTickTable
    );
}

/**
 * 이 종목이 펀드인가. 펀드에는 없는 분석(AI 펀더멘털)을 서버에서 막는 자리가 쓴다.
 *
 * 국내 상장의 상장 유형을 읽지 못하면 펀드라고 하지 않는다. 막으려는 쪽의 오판은 모델 호출 한 번이지만, 반대쪽은 시세
 * 제공사 장애 동안 국내 회사의 분석이 모두 막히는 것이다.
 */
export async function isFundSymbol(symbol: string): Promise<boolean> {
    const upper = symbol.toUpperCase();
    const listing = await resolveKrxTickTable(upper).catch((error: unknown) => {
        console.warn(
            '[isFundSymbol] KRX listing read failed:',
            redactDbErrorForLog(error)
        );
        return undefined;
    });
    return isFundKind((await loadInstrumentProfile(upper, listing))?.kind);
}

/**
 * 분석 캐시를 읽는 에이전트 도구용. 상장 유형과 ETF 여부는 이미 캐시된 값(`peekKrxTickTable`, `peekUsEtfFlag`)만 읽어 시세 제공사의 응답을 기다리지
 * 않는다. 분석을 만드는 경로는 모두 `resolveKrxTickTable`을 먼저 거쳐 그 값을 캐시하므로, 값이 없으면 그 수명 안에 만든
 * 분석도 없다. 수명이 끝나기 직전에 만든 분석만 다음 조회가 값을 다시 채울 때까지 미스가 될 수 있다(국내 상장 ETF·ETN만.
 * 주식은 종류가 없을 때와 키가 같다).
 */
export async function loadInstrumentProfileForPeek(
    symbol: string
): Promise<AnalysisInstrument | undefined> {
    return loadWith(symbol, await peekKrxTickTable(symbol), peekUsEtfFlag);
}

/**
 * 아무 심볼이나 들어오는 공개 읽기(`peekCachedTrendsAction`, `peekOverallForCaller`, 공유 화면)를 위한 변형. 심볼마다 Next 데이터 캐시 항목을 만들지 않고 외부
 * 시세 제공사도 부르지 않는다: 저장된 이름(`asset_translations`)과 이미 캐시된 상장 유형(`peekKrxTickTable`), ETF 여부
 * (`peekUsEtfFlag`)만 읽는다.
 * 분석을 만드는 경로에는 쓰지 않는다.
 *
 * 한계: 미국 상장 펀드는 이름이 아직 저장되지 않았으면, 한국 상장 펀드는 상장 유형이 아직 캐시되지 않았으면 `undefined`라
 * 캐시 미스로 끝난다(한국 상장 펀드는 상장 유형만 캐시돼 있으면 이름이 없어도 `etf`다). 주식은 종류가 없을 때와 키가 같아
 * 그대로 읽힌다.
 */
export async function loadStoredInstrumentProfile(
    symbol: string,
    marketProfile: MarketProfileId
): Promise<AnalysisInstrument | undefined> {
    if (marketProfile === 'crypto') return { kind: 'crypto' };
    const upper = symbol.toUpperCase();
    const [stored, krxTickTable] = await Promise.all([
        resolveIndexAlias(upper) ?? readFromDatabase(upper),
        peekKrxTickTable(upper),
    ]);
    const assetInfo = withCanonicalKoreanName(stored);
    const isEtf = needsProviderEtfFlag(upper, assetInfo)
        ? await peekUsEtfFlag(upper)
        : undefined;
    return resolveInstrumentProfile(upper, assetInfo, krxTickTable, isEtf);
}
