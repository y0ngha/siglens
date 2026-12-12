import type { RemarkSpeaker } from './remarkSpeakers';

/*
 * 기사 한 건이 "그 인물이 한 말"인지 가르는 주어 판정. 이름이 제목에 있다는 것만으로는 부족하다: `Trump says Fed Chairman Warsh ...`는
 * 트럼프의 말이고 `economists split after Warsh's press conference`는 경제학자의 말이다. 인물이 **말하는 쪽**일 때만 통과시킨다 —
 * 놓치는 쪽이 틀린 사람의 말을 싣는 쪽보다 낫다.
 *
 * 이 파일의 한국어 낱말은 한국어 기사 제목·요약을 읽는 매칭 패턴이다(I18N.md: 기사 매칭 사전).
 */

/** 발언·태도를 나타내는 영어 동사(이름 바로 뒤에서만 쓴다). */
export const SAY_VERBS =
    'said|says|say|told|tells|warned|warns|warn|signals?|signaled|signalled|calms?|calmed|worr(?:y|ies|ied)|stated|states|argues?|argued|notes?|noted|adds?|added|vows?|slams?|blames?|urges?|insists?|cautions?|expects?|sees|backs|supports?|defends?|rejects?|hints?|flags?|reiterates?';

/** 이름 뒤에서 말하는 쪽임을 보이는 꼴: 영어 발언 동사, 콜론, 따옴표(공백 뒤의 작은따옴표만: `Trump's`의 소유격이 아니다). */
const EN_SUBJECT_AFTER = new RegExp(
    `^(?:\\s*(?:${SAY_VERBS})\\b|\\s*:|\\s*[“"‘]|\\s+')`,
    'i'
);

/** 한국어 직함 꼬리. 이름과 주격 조사 사이에 올 수 있다(`트럼프 대통령은`). */
const KO_TITLE_TAIL =
    '(?:\\s*(?:전|현)?\\s*(?:대통령|연준\\s*의장|연준\\s*이사|의장|부의장|이사|총재|위원|장관|부총리|재무장관|후보자|지명자))*';

/** 한국어: 주격 조사(은·는·이·가)나 따옴표가 이름(과 직함)을 바로 잇는다. */
const KO_SUBJECT_AFTER = new RegExp(
    `^${KO_TITLE_TAIL}(?:\\s*(?:은|는|이|가)(?![가-힣])|\\s*[“"‘「]|\\s+')`
);

/**
 * 인물이 제목 맨 앞에 오고 쉼표가 잇는 한국어 기사식 제목(`연준 쿡 이사, 금융 시스템 견조`)은 그 인물이 한 말이다. 맨 앞은 기관 접두만
 * 허용한다.
 */
const HEADLINE_COMMA_AFTER = /^\s*,\s/;
const HEADLINE_LEAD = /^\s*(?:연준|美|미국|fed(?:['’]s)?)?\s*$/i;

/** 그 이름 앞에서 다른 사람의 발언 동사가 아직 안 끝난 영어 제목(`Trump says Fed Chairman Warsh ...`). 쉼표·콜론·세미콜론은 절을 끊는다. */
const OTHER_SAYS_BEFORE = new RegExp(`\\b(?:${SAY_VERBS})\\b[^,:;]*$`, 'i');

/** 그 이름이 "~ 뒤의 반응" 틀 안에 있는 영어 제목(`economists split after Kevin Warsh's ...`). */
const REACTION_BEFORE = /\b(?:after|following|ahead of|before|post)\b[^,:;]*$/i;

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const OPENING_QUOTES = '“‘「';
const CLOSING_QUOTES = '”’」';

/**
 * `index` 위치가 따옴표 안인가. 영어 소유격·축약(`Fed's`, `doesn't`)의 어포스트로피는 따옴표가 아니다: 글자 사이의 `'`는 건너뛰고
 * 공백 뒤 `'`는 여는 따옴표, 글자 뒤 `'`는 닫는 따옴표다. 곧은 큰따옴표(`"`)는 짝으로 센다.
 */
export function isInsideQuote(text: string, index: number): boolean {
    let curly = 0;
    let straightDouble = false;
    let straightSingle = false;
    for (let i = 0; i < index; i += 1) {
        const ch = text[i];
        // 범위 밖은 빈 문자열이다(글 맨 앞·맨 끝).
        const previous = text.charAt(i - 1);
        const next = text.charAt(i + 1);
        const apostrophe =
            LETTER_OR_DIGIT.test(previous) && LETTER_OR_DIGIT.test(next);
        if (OPENING_QUOTES.includes(ch)) curly += 1;
        else if (CLOSING_QUOTES.includes(ch)) {
            // 글자 사이의 `’`는 소유격·축약의 어포스트로피다(`Fed’s`).
            if (!apostrophe) curly = Math.max(0, curly - 1);
        } else if (ch === '"') straightDouble = !straightDouble;
        else if (ch === "'") {
            if (
                (previous === '' || /[\s([…]/.test(previous)) &&
                /\S/.test(next)
            ) {
                straightSingle = true;
            } else if (straightSingle && !apostrophe) {
                // 글자 사이가 아닌 `'`가 닫는 따옴표다(`Fed's`·`doesn't`의 `'`는 양쪽에 글자가 온다).
                straightSingle = false;
            }
        }
    }
    return curly > 0 || straightDouble || straightSingle;
}

interface AliasHit {
    index: number;
    end: number;
}

function aliasHits(speaker: RemarkSpeaker, text: string): AliasHit[] {
    return speaker.aliases.flatMap(alias => {
        const global = new RegExp(
            alias.source,
            alias.flags.includes('g') ? alias.flags : `${alias.flags}g`
        );
        return [...text.matchAll(global)].map(match => ({
            index: match.index,
            end: match.index + match[0].length,
        }));
    });
}

function isSpeakingAt(text: string, hit: AliasHit): boolean {
    if (isInsideQuote(text, hit.index)) return false;
    const before = text.slice(0, hit.index);
    if (OTHER_SAYS_BEFORE.test(before) || REACTION_BEFORE.test(before))
        return false;
    const after = text.slice(hit.end);
    return (
        EN_SUBJECT_AFTER.test(after) ||
        KO_SUBJECT_AFTER.test(after) ||
        (HEADLINE_COMMA_AFTER.test(after) && HEADLINE_LEAD.test(before))
    );
}

/** 글 한 토막(제목 하나나 요약 첫 문장)에서 그 인물이 말하는 쪽으로 나오는가. */
export function isSpeakerSubject(
    speaker: RemarkSpeaker,
    text: string
): boolean {
    return aliasHits(speaker, text).some(hit => isSpeakingAt(text, hit));
}

/** 그 토막에 인물 별칭이 있는가(주어인지는 묻지 않는다). */
export function mentionsSpeaker(speaker: RemarkSpeaker, text: string): boolean {
    return aliasHits(speaker, text).length > 0;
}

/** 요약의 첫 문장. 마침표 뒤에 공백이나 끝이 올 때만 문장 끝이다(`4.9%`의 점은 아니다). */
export function leadSentence(text: string): string {
    const match = /[.!?。](?:\s|$)/.exec(text);
    return match === null ? text : text.slice(0, match.index + 1);
}
