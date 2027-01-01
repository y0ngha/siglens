import { findMisscaledAmounts, type SourceFigures } from './localAmounts';
import { plainLanguageRetryHint } from './outputLanguage';
import { findUnsupportedNumbers } from './plainNumbers';

/**
 * 평이화 산출물 검증. 프롬프트 준수에 기대지 않고 결과 문자열을 직접 검사한다.
 *
 * 실패는 전부 재작성 실패로 처리되고, 호출자는 `null`을 돌려 원본 뷰만 노출한다.
 * 부분 통과 같은 중간 상태를 두지 않는다 — 숫자 하나가 틀린 매매 안내는 원본을
 * 보여주는 것보다 나쁘다.
 */

/**
 * 숫자에 **바로 붙은** 영문 크기 접미사(`1,573.1B`). 원본에서 넘어오는 표기이고,
 * 그대로 옮기면 자릿수 오류로 이어진다.
 *
 * 공백을 허용하지 않는다 — `3 M&A 건` 같은 정상 문장을 접미사로 오인해 재작성을
 * 통째로 버리게 된다(실측). 원본 표기가 항상 붙여 쓰는 형태라 이걸로 충분하다.
 */
const MAGNITUDE_SUFFIX = /\d[BMK](?![A-Za-z])/g;

/**
 * 한국어 산문에 섞여 들어온 한자.
 *
 * 실측: `"이是国内 상장사 역사상 가장 큰 규모라"` — 모델이 한국어를 쓰다 중국어로
 * 새어 나갔다. 숫자도 용어도 멀쩡해 다른 가드는 전부 통과했고, 블라인드 평가자는
 * "글이 고장 난 거라 신뢰도가 확 떨어졌다"고 답했다.
 *
 * 산출물이 대상 언어의 문자만 쓰는지 본다.
 *
 * 예전에는 한자만 막았다 — 산출물이 한국어라고 못 박고 있었기 때문이다. 로케일
 * 지원이 들어오면서 그 전제가 깨졌다: 일본어 출력은 한자를, 중국어 출력은 한자만
 * 쓴다. 반대로 **한글이 섞이는 쪽**이 이제 진짜 결함이다 — 실측에서 ja·zh 요청이
 * 3/3 모두 한국어로 돌아왔고, 한자를 한 글자도 안 써서 옛 가드는 조용히 통과시켰다.
 *
 * 그래서 "한자 금지"가 아니라 **로케일별 금지 문자 계열**로 뒤집는다. 잘못된
 * 언어로 나온 산출물은 여기서 걸려 재시도로 넘어가고, 끝내 실패하면 평이화가
 * 없는 원본 뷰만 노출된다 — 일본어 사용자에게 한국어 문단을 보여주는 것보다 낫다.
 */
const SCRIPT = {
    han: /[\u3400-\u4DBF\u4E00-\u9FFF]+/g,
    kana: /[\u3040-\u30FF]+/g,
    hangul: /[\uAC00-\uD7AF]+/g,
} as const;

type ScriptName = keyof typeof SCRIPT;

/**
 * 로케일별로 **나오면 안 되는** 문자 계열.
 *
 * 알 수 없는 로케일은 `ko` 규칙으로 떨어진다 — 프롬프트도 같은 값에서 한국어로
 * 떨어지므로 둘이 어긋나지 않는다.
 */
const DISALLOWED_SCRIPTS: Record<string, readonly ScriptName[]> = {
    ko: ['han', 'kana'],
    ja: ['hangul'],
    zh: ['hangul', 'kana'],
    en: ['han', 'kana', 'hangul'],
};

function findForeignScript(text: string, locale: string): string[] {
    const banned = DISALLOWED_SCRIPTS[locale] ?? DISALLOWED_SCRIPTS.ko;
    return banned.flatMap(name =>
        [...text.matchAll(SCRIPT[name])].map(m => m[0])
    );
}

/**
 * 독자에게 매매 행동을 지시하거나 그 행동의 유불리를 평가하는 한국어 표현.
 *
 * 2026-10-04 운영 크롤에서 "지금 새로 사기에는 불리한 위치입니다" 같은 문장이 색인된
 * 페이지에 남아 있었다. `/about`은 매수·매도를 권유하지 않는다고 밝히므로, 프롬프트
 * 규칙에만 기대지 않고 결과 문자열을 직접 검사한다.
 *
 * **정밀도를 우선한다.** 넓게 잡으면 "사야 할 조건도 팔아야 할 조건도 아직 충족되지
 * 않았습니다", "관망하는 사람이 많다", "매수 추천도 나왔습니다" 같은 사실 서술이
 * 걸려 쉬운 글 전체가 사라진다. 그래서 어미까지 붙은 형태만 본다.
 *
 * 한국어에는 `\b`가 통하지 않는다. 한 음절 어간(`사`·`팔`)은 앞 글자가 한글이면
 * 다른 단어의 일부(`유사기에는`)일 수 있어 후방 탐색으로 단어 시작을 요구한다.
 * 한글만 들어 있으므로 en·ja·zh 본문과는 겹치지 않지만, 호출 쪽(`guardPlainText`)은
 * 그래도 로케일로 한 번 더 막는다.
 */
const ADVICE_PATTERNS: readonly RegExp[] = [
    // 지금 새로 사기에는 / 진입하기에는 / 들어가기에는 — 행동의 유불리 평가
    /(?:(?<![가-힣])[사팔]|들어가|진입하|매수하|매도하)기에는/g,
    // 따라 사기보다는 / 쫓아가기보다는 — 행동 간 비교
    /(?:(?<![가-힣])사|매수하|진입하|따라가|쫓아가)기보다/g,
    // 나눠서 사는 편이 낫습니다 / 확인하는 쪽이 안전합니다
    /는 (?:편|쪽)이 (?:낫|나은|좋|안전|합리적|유리)/g,
    // 조정을 기다려야 하는 구간 / 기다려야 할 근거
    /기다려야 (?:하|할)/g,
    // 관망하세요 / 분할 매수하세요 — 명령형
    /(?:하|사|파|보|두|피하|줄이|늘리|기다리|지켜보)(?:세요|십시오)/g,
    // 권유 서술. "추천 종목"·"매수 추천도 나왔습니다" 같은 명사형 인용은 걸리지 않는다
    /(?:권합니다|권장합니다|추천합니다|추천드립니다)/g,
    // 관망이 필요합니다 / 분할 매수하는 것이 — 행동 권유
    // `…하세요`는 위 명령형 패턴이 이미 잡는다.
    /(?:관망|분할 매수|분할 매도)(?:하는 것이|이 필요|을 권)/g,
    // 반대로 베팅하는 것이 통계적으로 불리합니다 / 확인한 뒤 움직이는 것이 합리적입니다 —
    // 행동(…하는 것)의 유불리 평가. 2026-10-04 실모델 A/B에서 새 프롬프트로도 1/20건
    // 나왔다. "어느 쪽도 유리하지 않은 중립 상태"처럼 구조를 말하는 문장은 "는 것이"가
    // 없어 걸리지 않는다.
    //
    // 형용사는 어간 뒤 어미(`하`/`합`)까지 요구한다 — `안전자산`(명사), `불리는`(동사
    // 불리다)이 접두로 걸리지 않게 하기 위해서다. 알려진 절충: "지지선이 깨지는 것이
    // 불리한 신호입니다"처럼 주어가 가격인 평가도 걸린다. 걸리면 그 문장만 도려내므로
    // 손실은 문장 하나다.
    /는 것이 (?:[가-힣]+ )?(?:불리(?:하|합)|유리(?:하|합)|낫|나은|바람직|안전(?:하|합)|합리적)/g,
];

/**
 * 독자에게 행동을 권하거나 행동의 유불리를 평가하는 표현을 찾아 일치한 부분 문자열을
 * 돌려준다. 한국어 패턴만 있으므로 `ko`가 아니면 항상 빈 배열이다 — 다른 언어는
 * 이 검사의 범위가 아니다.
 */
export function findAdvicePhrases(text: string, locale = 'ko'): string[] {
    if (locale !== 'ko') return [];
    return ADVICE_PATTERNS.flatMap(pattern =>
        [...text.matchAll(pattern)].map(m => m[0])
    );
}

/**
 * 가격 **값**을 읽는 시점에 기대어 말하는 한국어 표현 — "지금 주가는 329.4달러", "현재 가격이
 * 183.6달러", "주가는 지금 329달러", "지금 329.4달러".
 *
 * 평이화 글은 만든 뒤 며칠씩 저장·색인된다. "지금 329.4달러"는 쓴 순간에는 맞아도 읽는
 * 사람에게는 며칠 전 값이다. 프롬프트가 `facts.asOf`를 가격 앞에 붙이라고 하지만 규칙에만
 * 기대지 않고 결과 문자열도 본다.
 *
 * **이 검사는 연성(soft)이다.** 걸리면 지적 문구와 함께 한 번만 다시 쓰게 하고, 그래도
 * 남으면(또는 재시도가 실패하면) 첫 글을 그대로 받아들인다(`server/plainGeneration.ts`). 숫자 오류나 조언처럼
 * 틀린 내용이 아니라 시점 표현이 거칠 뿐이라, 글 전체를 버려 쉽게보기가 사라지는 비용이 더
 * 크다. 그래서 문장 도려내기(`salvageByRemovingSentences`) 대상에도 넣지 않는다.
 *
 * **정밀도를 우선한다 — 시점어가 가격 숫자에 직접 붙은 형태만 본다.** "주가/가격/시세"라는
 * 명사만 보면 합성어("현재 가격대", "현재 주가수익비율", "현재 주가순자산비율")와 숫자 없는
 * 상태 서술("가격은 현재 저항선에 막혀 있습니다")까지 걸려 멀쩡한 글을 두 번 쓰게 한다.
 * 그래서 가격 명사 바로 뒤(조사 하나까지)에 숫자가 오거나, 시점어가 숫자+통화에 바로 붙은
 * 경우만 센다. 숫자 앞의 `약`·`대략`·`$`는 건너뛴다.
 */
const PRICE_FIGURE_AHEAD = String.raw`(?=\s*(?:약\s*|대략\s*)?\$?\d)`;
const STALE_DEIXIS_PATTERNS: readonly RegExp[] = [
    // 지금 주가는 329.4달러 / 현재의 가격이 183.6달러 / 오늘 시세 약 330달러
    new RegExp(
        String.raw`(?:지금|현재|오늘)(?:의)?\s*(?:주가|가격|시세)[은는이가도만을를]?${PRICE_FIGURE_AHEAD}`,
        'g'
    ),
    // 주가는 지금 329달러 / 가격은 현재 약 183.6달러
    new RegExp(
        String.raw`(?:주가|가격|시세)[은는]\s*(?:지금|현재)${PRICE_FIGURE_AHEAD}`,
        'g'
    ),
    // 지금 329.4달러 / 현재 70,000원 — 시점어가 가격 숫자에 바로 붙은 경우
    /(?<!(?:주가|가격|시세)[은는]\s*)(?:지금|현재|오늘)\s*\$?\d[\d,.]*\s*(?:달러|원)/g,
];

/**
 * 가격을 읽는 시점에 기대어 말하는 표현을 찾아 일치한 부분 문자열을 돌려준다. 한국어
 * 패턴만 있으므로 `ko`가 아니면 항상 빈 배열이다(`findAdvicePhrases`와 같다).
 */
export function findStaleDeixis(text: string, locale = 'ko'): string[] {
    if (locale !== 'ko') return [];
    return STALE_DEIXIS_PATTERNS.flatMap(pattern =>
        [...text.matchAll(pattern)].map(m => m[0])
    );
}

/** 산출물이 통과하지 못한 이유. 재시도 프롬프트에 그대로 실린다. */
export type PlainGuardFailure =
    | { readonly kind: 'empty' }
    | { readonly kind: 'foreign_script'; readonly tokens: readonly string[] }
    | { readonly kind: 'magnitude_suffix'; readonly tokens: readonly string[] }
    | {
          readonly kind: 'unsupported_numbers';
          readonly tokens: readonly string[];
      }
    | { readonly kind: 'advice'; readonly tokens: readonly string[] }
    /**
     * 연성 실패 — 한 번 다시 쓰게 하고, 그래도 남으면 받아들인다. 다른 종류와 달리
     * 재시도 뒤에도 글을 버리지 않는다(`findStaleDeixis` 참고).
     */
    | { readonly kind: 'stale_deixis'; readonly tokens: readonly string[] };

export interface GuardInput {
    readonly text: string;
    readonly allowed: readonly number[];
    /** 원문에 적힌 숫자와 실제 값(`readSourceFigures`). 단위만 바뀐 금액을 가린다. */
    readonly sourceFigures: SourceFigures;
    /** 출력 언어. 어느 문자 계열이 금지인지 결정한다. 생략하면 `'ko'`. */
    readonly locale?: string;
}

/** 근거 없는 숫자와, 숫자는 있지만 단위가 원문과 다른 금액. */
const findWrongNumbers = (
    text: string,
    allowed: readonly number[],
    sourceFigures: SourceFigures
): string[] => [
    ...findUnsupportedNumbers(text, allowed),
    ...findMisscaledAmounts(text, sourceFigures),
];

/**
 * 상한도 하한도 두지 않는다.
 *
 * 상한: 분석 타입마다 적정 분량이 다르고(실측: 압축률 37~105%), 고정 상한은
 * 특정 타입에 맞춘 상수일 뿐이다. 긴 출력이 무엇을 깨뜨렸는지 관측된 적도 없다.
 *
 * 하한: 예전에는 `입력 산문 대비 20%, 최소 200자` 미만이면 거부(`too_short`)했다.
 * 이 레이어는 항상 원본보기 토글과 짝을 이루므로 — 짧은 재작성이 있어도 원본
 * 전문이 클릭 한 번 거리에 있어 — 짧다고 내용을 숨기는 일이 없다. 반대로 이
 * 하한은 **긴 분석일수록 더 세게** 걸렸다: 멤버·프로 티어와 추론 모드 분석은
 * 산문이 매우 길어지는데, 재작성 모델은 여전히 ~800~1,300 토큰을 돌려주므로
 * 재시도까지 거의 항상 실패해 토글 자체가 사라졌다(실측 2026-09-11, dev 서버:
 * AAPL pro+추론 technical·overall에서 `[analysisPlain] guard rejected
 * { kind: 'too_short' }` 반복 관측. 프로덕션은 최근 7일 평이화 호출의 15~17%가
 * 가드에 거부됐다 — 종류별 분해는 하지 못했다). 그래서 이 하한을 없앤다.
 */
export function guardPlainText({
    text,
    allowed,
    sourceFigures,
    locale = 'ko',
}: GuardInput): PlainGuardFailure | null {
    const trimmed = text.trim();
    if (trimmed.length === 0) return { kind: 'empty' };

    const foreign = findForeignScript(trimmed, locale);
    if (foreign.length > 0) return { kind: 'foreign_script', tokens: foreign };

    // 크기 접미사를 그대로 옮기면 **10배 금액 오류**가 난다. 실측: 원본 `3,475.2B`
    // (3.48조원)를 `3,475.2억 원`(0.35조)으로 쓴 사례가 있었고, 숫자 자체는 허용
    // 집합에 있어 숫자 가드를 그대로 통과했다 — 단위는 아무도 보지 않았다.
    // 평이한 한국어 산문에 `123B` 같은 표기가 정당하게 등장할 일은 없다.
    const magnitudes = [...trimmed.matchAll(MAGNITUDE_SUFFIX)].map(m => m[0]);
    if (magnitudes.length > 0) {
        return { kind: 'magnitude_suffix', tokens: magnitudes };
    }

    const tokens = findWrongNumbers(trimmed, allowed, sourceFigures);
    if (tokens.length > 0) return { kind: 'unsupported_numbers', tokens };

    // 숫자 검사 뒤에 둔다 — 숫자 오류가 있으면 기존대로 그쪽이 먼저 보고된다.
    // 한국어 패턴이므로 ko에서만 건다.
    const advice = findAdvicePhrases(trimmed, locale);
    if (advice.length > 0) return { kind: 'advice', tokens: advice };

    // 연성 검사라 가장 마지막이다 — 숫자·조언 같은 경성 위반이 있으면 그쪽이 먼저 보고된다.
    const staleDeixis = findStaleDeixis(trimmed, locale);
    if (staleDeixis.length > 0) {
        return { kind: 'stale_deixis', tokens: staleDeixis };
    }

    return null;
}

/**
 * 문장 분해. 한국어 종결(`…다.`)과 서양식 종결부호를 함께 본다.
 *
 * 완벽한 분해가 목표가 아니다 — 어긋난 숫자가 든 **덩어리**를 도려내는 것이
 * 목적이므로, 경계를 조금 넓게 잡아도 결과가 안전한 쪽으로 기운다.
 */
/**
 * 일본어·중국어는 문장 끝 `。` 뒤에 공백을 두지 않는다. 공백을 요구하는 분기만
 * 두면 그 두 언어에서는 문단 전체가 문장 하나로 잡혀, 도려내기가 문장 하나가
 * 아니라 **문단 전체**를 버린다 — 살리기가 목적인 함수가 정반대로 동작한다.
 * 그래서 CJK 종결부호는 공백 없이도 끊는다.
 */
function splitSentences(paragraph: string): string[] {
    return paragraph
        .split(/(?<=[.!?]|다\.)\s+|(?<=[。！？])/)
        .filter(s => s.trim().length > 0);
}

/**
 * 어긋난 숫자가 든 문장과 독자에게 행동을 권하는 문장만 도려낸 텍스트. 살릴 수 없으면 `null`.
 *
 * ## 왜 전체를 버리지 않는가
 *
 * 이 가드는 원래 all-or-nothing이었다. 숫자 하나가 어긋나면 글 전체를 폐기했고,
 * 그 설계가 **프롬프트 개선을 막고 있었다** — 어휘를 풀어 쓰라고 지시할수록 글이
 * 길어지고, 길어질수록 숫자를 더 많이 언급하고, 그만큼 폐기 확률이 올랐다.
 * 실측: 어휘 규칙을 강화한 4개 판본에서 최종 실패가 3건 → 17·24·22건으로 늘었다.
 * 비전문가 이해도(블라인드 평가 2.57·1.86/5점)를 올리려면 이 결합을 먼저 끊어야 한다.
 *
 * 실패 사례를 재현해 보면 위반은 대개 **문장 한두 개에 몰려 있다** — 5건을 다시
 * 돌린 결과 전부 문장 1~3개(전체의 5~16%)를 빼는 것만으로 잔여 위반 0이 됐다.
 * 문단 몇 문장을 잃는 것이 쉽게보기가 통째로 사라지는 것보다 낫다.
 *
 * 도려낸 뒤에는 잔여 위반 숫자만 다시 검사한다. 예전에는 길이 하한
 * (`guardPlainText` 참고 — 원본보기 토글이 항상 옆에 있어 짧은 재작성도 내용을
 * 숨기지 않는다는 이유로 없앴다)도 함께 봤지만, 지금은 문장을 도려낸 결과가
 * 아무리 짧아도 숫자가 전부 설명되면 살린다. 도려낸 뒤 **완전히 비면**(모든
 * 문장이 위반을 포함했던 경우) 그때는 남길 것이 없으므로 버린다.
 *
 * ## 조언 문장
 *
 * 숫자와 같은 방식으로 `findAdvicePhrases`에 걸린 문장도 도려낸다. 이 함수는
 * 로케일 인자가 없으므로(시그니처를 바꾸지 않는다) 한국어 패턴을 무조건
 * 적용한다 — 패턴이 한글을 포함해 en·ja·zh 문장과는 일치할 수 없다.
 * 도려낸 결과는 숫자뿐 아니라 조언 검사도 스스로 통과해야 한다.
 */
export function salvageByRemovingSentences(
    text: string,
    allowed: readonly number[],
    sourceFigures: SourceFigures
): string | null {
    const unsupported = findWrongNumbers(text, allowed, sourceFigures);
    if (unsupported.length === 0 && findAdvicePhrases(text).length === 0) {
        return text;
    }

    const cleaned = text
        .split(/\n\s*\n/)
        .map(paragraph =>
            splitSentences(paragraph)
                .filter(
                    sentence =>
                        !unsupported.some(token => sentence.includes(token)) &&
                        findAdvicePhrases(sentence).length === 0
                )
                .join(' ')
        )
        .filter(paragraph => paragraph.trim().length > 0)
        .join('\n\n')
        .trim();

    // 도려낸 결과가 스스로 가드를 통과해야 한다. 잔여 위반이 남거나(문장 경계를
    // 잘못 잡은 경우) 완전히 비면(모든 문장이 위반을 안고 있었던 경우) 살리지 않는다.
    if (cleaned.length === 0) return null;
    if (findWrongNumbers(cleaned, allowed, sourceFigures).length > 0)
        return null;
    if (findAdvicePhrases(cleaned).length > 0) return null;
    return cleaned;
}

/** 재시도 프롬프트에 덧붙일 지적 문구. 같은 입력을 그대로 재전송하지 않기 위함이다. */
export function describeFailure(
    failure: PlainGuardFailure,
    /** 출력 언어. `foreign_script` 지적이 어느 언어를 요구할지 정한다. */
    locale = 'ko'
): string {
    switch (failure.kind) {
        case 'empty':
            return '이전 응답이 비어 있었습니다. 완성된 글을 출력하세요.';
        case 'foreign_script': {
            // 지적문을 한국어로 쓰면 그것이 또 하나의 한국어 본보기가 되어,
            // 정정하려는 실패(한국어로 나온 출력)를 오히려 강화한다.
            const inTarget = plainLanguageRetryHint(locale);
            if (inTarget !== null) return inTarget;
            return `이전 응답에 한국어가 아닌 글자 ${failure.tokens.join(', ')}가 섞여 있었습니다. 전체를 한국어로만 쓰세요.`;
        }
        case 'magnitude_suffix':
            return `이전 응답이 ${failure.tokens.join(', ')}처럼 영문 크기 표시가 붙은 숫자를 그대로 옮겼습니다. 그 표기는 쓰지 말고, 해당 항목이 많은지 적은지 또는 늘었는지 줄었는지를 말로 쓰세요.`;
        case 'unsupported_numbers':
            return `이전 응답이 입력에 없는 숫자 ${failure.tokens.join(', ')}을(를) 포함했습니다. prose와 facts에 있는 숫자만 사용하고, 퍼센트나 비율을 직접 계산하지 마세요.`;
        case 'advice':
            // 모델이 베낄 예시 문장을 넣지 않는다 — 이 프롬프트의 예시는 출력으로 샌다.
            return `이전 응답이 독자에게 무엇을 하라고 말하거나 행동이 유리하다, 불리하다고 평가했습니다(${failure.tokens.join(', ')}). 그 부분을 가격과 조건, 그 조건에서 벌어지는 결과로 다시 쓰세요. 문장의 주어는 독자의 행동이 아니라 가격, 거리, 조건이어야 합니다.`;
        case 'stale_deixis':
            // 모델이 베낄 예시 문장을 넣지 않는다 — 이 프롬프트의 예시는 출력으로 샌다.
            return `이전 응답이 가격을 읽는 시점에 기대어 말했습니다(${failure.tokens.join(', ')}). 지금, 현재, 오늘 같은 말을 가격이나 상태에 붙이지 말고, facts.asOf에 적힌 기준 시점을 가격 앞에 그대로 밝혀 다시 쓰세요.`;
    }
}
