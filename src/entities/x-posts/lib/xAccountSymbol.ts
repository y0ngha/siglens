import { commonShareCandidates } from '@/entities/investor-flows/lib/dartSymbol';
import { KR_EXCHANGE_SUFFIX_RE, KR_SYMBOL_RE } from '@/shared/config/ticker';
import { fromFmpSymbol } from '@/shared/lib/fmpSymbol';
import { CURATED_X_ACCOUNTS } from './curatedXAccounts';

/**
 * 같은 회사의 다른 주식 종류 → 계정 표의 키. 회사가 같으면 공식 계정도 같으므로 항목을 하나만 둔다.
 * 위키데이터는 두 티커를 같은 회사 항목에 싣고 있지만(실측 2026-12-03: GOOG·GOOGL 모두 Alphabet), 큐레이션 표와
 * 계정 캐시는 한 키로 모아야 한쪽만 고쳐지는 일이 없다. 값은 반드시 표에 있는 키다(테스트가 본다). 표에 넣는 종목에
 * 따로 상장된 다른 클래스가 있으면 여기에 함께 적는다.
 */
export const SHARE_CLASS_ALIASES: Readonly<Record<string, string>> = {
    GOOG: 'GOOGL',
    'LEN.B': 'LEN',
    NWS: 'NWSA',
};

/**
 * KRX 단축코드에서 우선주를 뜻하는 끝자리. 1·2·3우선주는 `5`·`7`·`9`(`005935` 삼성전자우, `005387` 현대차2우B,
 * `005389` 현대차3우B), 신형 우선주는 `K`·`L`·`M`(`00088K` 한화3우B)이다. 끝자리가 `0`이 아니라는 것만으로는 우선주가
 * 아니다 — 이 목록 밖의 끝자리는 보통주로 모으지 않는다.
 */
const KR_PREFERRED_SHARE_LAST_CHARS: ReadonlySet<string> = new Set([
    '5',
    '7',
    '9',
    'K',
    'L',
    'M',
]);

/**
 * 한국 우선주 심볼을 같은 발행사의 보통주 심볼로 바꾼다(`005935.KS` → `005930.KS`). 같은 발행사의 종목은 단축코드의
 * 끝자리만 다르다(`commonShareCandidates`가 그 보통주 코드를 준다). 두 조건을 모두 채울 때만 바꾼다: 끝자리가 우선주
 * 끝자리({@link KR_PREFERRED_SHARE_LAST_CHARS})이고, 그 보통주가 큐레이션 표에 있다. 표에 없는 발행사는 어차피 계정이
 * 없고, 표에 있는 회사로 추측해 붙이지 않는다. 거래소 접미사는 그대로 둔다(우선주는 보통주와 같은 시장에 상장한다).
 */
function krCommonShareSymbol(symbol: string): string {
    if (!KR_SYMBOL_RE.test(symbol)) return symbol;
    const code = symbol.replace(KR_EXCHANGE_SUFFIX_RE, '');
    if (!KR_PREFERRED_SHARE_LAST_CHARS.has(code.slice(-1))) return symbol;
    const commonCode = commonShareCandidates(code).at(-1);
    if (commonCode === undefined) return symbol;
    const common = `${commonCode}${symbol.slice(code.length)}`;
    return CURATED_X_ACCOUNTS[common] === undefined ? symbol : common;
}

/**
 * 계정을 찾을 때 쓰는 심볼(큐레이션 표·위키데이터 조회·계정 캐시의 키). 모델이 넘긴 심볼을 앱 정식 표기로 맞추고
 * 같은 회사의 주식 종류를 한 키로 모은다.
 *
 * - 대문자로, 앞뒤 공백 없이.
 * - 미국 클래스 주식의 하이픈 표기는 앱 표기로(`BRK-B` → `BRK.B`). 검증된 별칭만 바꾼다(`fromFmpSymbol`) —
 *   위키데이터는 점 표기로 싣고 있어 하이픈 표기로는 회사를 찾지 못한다(실측: `BRK-B` 0건, `BRK.B` Berkshire Hathaway).
 * - 같은 회사의 다른 클래스는 표의 키로(`GOOG` → `GOOGL`).
 * - 한국 우선주(끝자리 `5`·`7`·`9`·`K`·`L`·`M`)는 보통주로(`005935.KS` → `005930.KS`), 보통주가 표에 있을 때만.
 */
export function xAccountSymbol(symbol: string): string {
    const canonical = fromFmpSymbol(symbol.trim().toUpperCase());
    return krCommonShareSymbol(SHARE_CLASS_ALIASES[canonical] ?? canonical);
}
