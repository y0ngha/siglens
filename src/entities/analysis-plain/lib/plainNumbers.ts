import { localAmountParts, toNumber } from './localAmounts';
import {
    BILLION,
    ENGLISH_SCALE,
    HUNDRED_MILLION,
    MILLION,
    TEN_THOUSAND,
    TRILLION,
} from './numberScales';

/**
 * 평이화 글의 숫자 규칙. 어떤 숫자를 가격으로 보고, 원문의 어느 숫자로 설명되는지를 한곳에서 정한다.
 *
 * 쓰는 곳은 둘이다. 산출물 검증(`guardPlainText`)은 원문 어디에도 없는 숫자를 막고, 종합 탭은 문단의 숫자가 어느
 * 분석에서 왔는지로 소제목을 고른다(`widgets/overall/utils/splitPlainByTopic`). 같은 규칙을 써야 검증을 통과한
 * 숫자가 소제목 판정에서도 출처를 찾는다.
 */

/**
 * 검사 대상이 되는 "가격형 토큰".
 *
 * 천 단위 콤마가 있거나, 소수점이 있거나, 3자리 이상인 수만 본다. `몇 주간`,
 * `한 단계`, `두 번` 같은 자연어 수량은 2자리 이하라 애초에 걸리지 않는다.
 *
 * ⚠️ 후행 단언이 `(?![\w])`가 **아니라** `(?![\d])`인 이유: `219,522.5B`처럼 단위
 * 접미사가 붙으면 `(?![\w])`가 `B`에 걸려 정규식이 백트래킹해 `219,522`만 잡는다.
 * 원본에 정확히 존재하는 값이 위반으로 찍혔다(실측). 숫자 런의 중간을 끊지 않는
 * 것만이 목적이므로 숫자만 배제하면 된다.
 *
 * 앞에 영숫자나 점이 붙으면 다른 말의 일부(`MA200`)다. 그 앞 글자는 매칭에 함께 들어가고, 숫자는 그룹 1이다.
 * 종합 탭에서도 돌아서 후방 탐색을 쓰지 않는다(TOOLCHAIN.md#TC-36).
 */
const PRICE_TOKEN =
    /(?:^|[^\w.])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+\.\d+|\d{3,})(?![\d])/g;

/**
 * 산문 문자열에서 허용 숫자를 긁을 때 쓰는 느슨한 패턴.
 *
 * 선행 부호를 포함한다 — 없으면 `-3.5%`에서 `3.5`만 주워 담는데, 정작
 * `collectNumbers`는 구조화 필드의 `-3.5`를 부호째 넣는다. 두 표기가 어긋나면
 * "전분기 대비 3.5% 하락"처럼 **정상적인 문장이 거부된다**(실측).
 */
const ANY_NUMBER = /-?\d[\d,]*(?:\.\d+)?/g;

/**
 * 자릿수 단위. `71,500원`을 `7만 1500원`으로 풀어 쓰는 것은 이 레이어가
 * 권장하는 평이한 표기인데, 그렇게 쓰면 원본에 없는 `1500`이 생겨 거부됐다.
 * 원본 숫자를 단위로 분해했을 때 나오는 조각을 허용 집합에 함께 넣는다.
 *
 * 한국어·일본어·중국어는 만 단위(10^4)로 끊는 같은 체계라 **분해 결과가 같다** —
 * 万=만=10^4, 億=억=10^8. 이 함수가 돌려주는 것은 문자가 아니라 숫자이므로
 * 세 언어가 같은 배열을 공유한다. 영어만 백만/십억(10^6·10^9)으로 끊는다.
 */
const UNITS = [
    TEN_THOUSAND, // 만 / 万
    MILLION,
    HUNDRED_MILLION, // 억 / 億
    BILLION,
    TRILLION, // 조 / 兆
] as const;

/**
 * `n`을 자릿수 단위로 분해했을 때 문장에 등장할 수 있는 조각들.
 *
 * 나머지를 다시 분해한다 — `42조 3000억`에서 `3000`이 나오려면 `3000억`(3e11)을
 * 한 번 더 억으로 쪼개야 하고, 한 겹만 벗기면 그 조각이 빠진다.
 *
 * **로케일을 받지 않고 두 체계를 모두 편다.** 만 단위와 백만 단위를 갈라 놓으면
 * `buildAllowedNumbers`와 그 호출자 전부에 로케일을 실어 날라야 하는데, 얻는 것은
 * 허용 집합에서 값 몇 개를 빼는 것뿐이다. 이 집합의 목적은 **표기 차이를 환각으로
 * 잘못 잡지 않는 것**이고(아래 주석), 좁힐수록 손실이 커지는 방향이다.
 *
 * CONVENTIONS.md#CP-6 예외: 재귀 깊이가 UNITS 길이로 묶이고 조기 break가 있어, 지역 배열 하나에 모으는 편이 단계마다 배열을 다시 만드는 것보다 복사가 없다(O(N)).
 */
function unitParts(n: number, depth = 0): number[] {
    if (!Number.isFinite(n) || depth > UNITS.length) return [];
    const abs = Math.abs(n);
    const parts: number[] = [];
    for (const unit of UNITS) {
        if (abs < unit) break;
        const head = Math.floor(abs / unit);
        const tail = abs % unit;
        parts.push(head, ...unitParts(head, depth + 1));
        if (tail > 0) parts.push(tail, ...unitParts(tail, depth + 1));
    }
    return parts;
}
const decimalPlaces = (token: string): number =>
    (token.split('.')[1] ?? '').length;

/**
 * `285.5B`처럼 영문 크기 접미사가 붙은 표기의 **실제 값**.
 *
 * 이게 없으면 재무·펀더멘털 탭의 평이화가 **빠져나갈 길이 없다.** 원본에
 * `총부채는 285.5B`가 있을 때, 접미사를 그대로 옮기면 `magnitude_suffix`가
 * 막고(10배 금액 오류 방지), 풀어서 `2,855억`이라 쓰면 그 숫자가 허용 집합에
 * 없어 `unsupported_numbers`가 막는다. 실측: 두 탭 모두 초회·재시도 2번 다
 * 이 두 가드에 번갈아 걸려 평이화가 아예 만들어지지 않았다.
 *
 * 실제 값을 넣어 두면 자릿수 분해(`unitParts`)가 `2855`·`285`를 함께 펴므로
 * 한국어 표기가 통과한다. 접미사 자체는 여전히 금지다 — 뚫는 것은 "풀어 쓰는
 * 길"이지 "그대로 옮기는 길"이 아니다.
 *
 * core는 이제 금액을 출력 언어의 단위로 적는다(`2,855억 달러`). 영문 접미사는 그 전에 저장된 분석과 영어 분석에 남아
 * 있다. 만 단위 금액은 여기 섞지 않고 자기 단위 체계로만 푼다(`localAmountParts`).
 */
const SUFFIXED_VALUE = /(\d[\d,]*(?:\.\d+)?)([BMK])(?![A-Za-z])/g;

/**
 * 허용 숫자 집합 — facts의 숫자 + 입력 산문 안에 등장한 모든 숫자.
 *
 * CONVENTIONS.md#CP-6 예외: 입력 산문의 숫자 수만큼 한 번에 모으는 지역 누산기다. 숫자마다 집합·배열을 펼쳐 다시 만들면 O(N²)다.
 */
export function buildAllowedNumbers(
    factNumbers: readonly number[],
    proseTexts: readonly string[]
): number[] {
    const seed = [...factNumbers];
    for (const text of proseTexts) {
        for (const match of text.matchAll(ANY_NUMBER)) {
            const value = toNumber(match[0]);
            if (Number.isFinite(value)) seed.push(value);
        }
        for (const match of text.matchAll(SUFFIXED_VALUE)) {
            const scaled =
                toNumber(match[1]) * ENGLISH_SCALE[match[2].toLowerCase()];
            if (Number.isFinite(scaled)) seed.push(scaled);
        }
    }

    // 부호와 자릿수 단위 분해까지 허용 집합에 편다. 검사기가 **표기 차이**를
    // 환각으로 잘못 잡으면 그 결과는 재작성 폐기(`plain: null`)이므로,
    // 관대함의 비용(우연히 일치하는 환각 통과)보다 손실이 크다.
    const allowed = new Set<number>();
    for (const n of seed) {
        if (!Number.isFinite(n)) continue;
        allowed.add(n);
        allowed.add(Math.abs(n));
        for (const part of unitParts(n)) allowed.add(part);
    }
    // 만 단위 금액의 조각은 이미 다 푼 값이다. `unitParts`로 다시 풀면 십억 자리에서 끊겨 열 배 틀린 금액이 통과한다.
    for (const part of proseTexts.flatMap(localAmountParts)) allowed.add(part);
    return [...allowed];
}

/**
 * 연도는 가격이 아니다.
 *
 * `2027년까지 지켜봐야` 같은 문장의 `2027`은 원본 숫자 집합에 없을 수 있는데,
 * 4자리 정수라 `PRICE_TOKEN`이 가격으로 잡아 재작성을 통째로 폐기했다.
 * 뒤에 `년`이 붙은 4자리 정수만 면제한다 — 접미사를 요구하므로 `2027달러`처럼
 * 진짜 가격 자리에 쓰인 같은 숫자는 그대로 검사 대상이다.
 */
function isYearToken(token: string, text: string, end: number): boolean {
    if (!/^\d{4}$/.test(token)) return false;
    const value = Number(token);
    if (value < 1900 || value > 2200) return false;
    return text.slice(end, end + 1) === '년';
}

/**
 * 본문의 가격형 숫자를 나온 순서대로 돌려준다(연도 제외, 표기 그대로). 중복도 그대로 둔다 — 검증은 어긋난 자리를
 * 모두 알아야 하고, 한 번만 세려는 쪽은 스스로 거른다.
 */
export function listPriceTokens(text: string): string[] {
    return [...text.matchAll(PRICE_TOKEN)]
        .filter(
            match => !isYearToken(match[1], text, match.index + match[0].length)
        )
        .map(match => match[1]);
}

/**
 * 가격형 숫자 하나가 허용 숫자로 설명되는가.
 *
 * 판정은 **정확 일치가 아니라 반올림 일치**다: 출력 토큰이 소수 `d`자리면 허용값을
 * `d`자리로 반올림해 비교한다. 엄격 일치로 시작했다가 실측에서 오탐이 났다 —
 * `"431달러에서 434달러 사이"`는 원본 `431.29`·`433.68`의 반올림인데 환각으로
 * 잡혔다. 초보자용 글에서는 `431.29달러`보다 `431달러`가 나은 표현이므로 반올림은
 * 막을 대상이 아니다.
 */
export function isExplainedBy(
    token: string,
    allowed: readonly number[]
): boolean {
    const value = toNumber(token);
    const factor = 10 ** decimalPlaces(token);
    return allowed.some(
        candidate => Math.round(candidate * factor) / factor === value
    );
}

/**
 * 출력에 등장한 가격형 토큰 중 허용 집합으로 설명되지 않는 것을 돌려준다.
 *
 * ⚠️ 이건 의미 검사가 아니라 집합 소속 검사다. 모델이 계산해 낸 값이 우연히 다른
 * 필드의 값과 같으면 통과한다. 그래서 프롬프트가 "퍼센트를 직접 계산하지 마세요"를
 * 함께 요구한다. 이 함수가 확실히 막는 것은 **날조된 가격**이다.
 */
export function findUnsupportedNumbers(
    text: string,
    allowed: readonly number[]
): string[] {
    return listPriceTokens(text).filter(
        token => !isExplainedBy(token, allowed)
    );
}
