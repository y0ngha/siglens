/**
 * 같은 매체의 하위 브랜드를 한 이름으로 합치는 표(앞에서부터 처음 맞는 줄). 합치지 않으면 "CNBC", "CNBC Television",
 * "CNBC International TV"가 서로 다른 세 매체로 세어져 매체 3곳 게이트를 한 매체의 기사만으로 넘는다.
 *
 * 줄은 시작 일치(`^`)로만 쓴다: 이름 가운데에 "reuters"가 들어간 다른 곳(예: 재배포 사이트)까지 합치지 않으려는 것이다.
 * 표에 없는 이름은 소문자·공백 정리만 해서 그대로 쓴다(모르는 매체를 임의로 합치는 것보다 따로 세는 쪽이 안전하다).
 * 새 하위 브랜드는 운영 로그에서 같은 매체의 다른 표기가 보일 때 한 줄씩 더한다.
 */
const OUTLET_FAMILIES: readonly (readonly [RegExp, string])[] = [
    [/^cnbc/, 'cnbc'],
    [/^bloomberg/, 'bloomberg'],
    [/^(?:market ?watch|marketwatch)/, 'marketwatch'],
    [/^(?:the )?(?:wall street journal|wsj)/, 'wsj'],
    [/^barron'?s/, 'barrons'],
    [/^fox (?:business|news)/, 'fox'],
    [/^yahoo/, 'yahoo'],
    [/^reuters/, 'reuters'],
    [/^(?:the )?associated press|^ap(?: news)?$/, 'ap'],
    [/^(?:the )?new york times|^nytimes/, 'nyt'],
    [/^(?:the )?washington post/, 'wapo'],
    [/^(?:the )?financial times|^ft(?:\.com)?$/, 'ft'],
    [/^cnn/, 'cnn'],
    [/^(?:the )?new york post|^ny ?post/, 'nypost'],
    [/^(?:the )?guardian/, 'guardian'],
    [/^seeking ?alpha/, 'seekingalpha'],
    [/^investing\.com/, 'investing'],
    [/^benzinga/, 'benzinga'],
];

/** 발행처 이름을 매체 하나를 가리키는 키로 정리한다(소문자). */
export function normalizeOutlet(name: string): string {
    const cleaned = name.trim().toLowerCase().replace(/\s+/g, ' ');
    for (const [pattern, family] of OUTLET_FAMILIES) {
        if (pattern.test(cleaned)) return family;
    }
    return cleaned;
}
