/**
 * 등급이 볼 수 없는 가격 자리에 core가 넣는 표시. core `filterAnalysisResult`가 비회원에게 보이는 글(요약, 패턴·전략
 * 설명)에서 지지·저항·진입·손절·목표 가격을 말하는 숫자를 이것으로 바꾼다. core가 이 값을 내보내지 않아 옮겨 적었다.
 * 실제 core와 같은지는 `lockedPriceText.contract.test.ts`가 본다.
 */
export const LOCKED_PRICE_TEXT = '•••';

interface OpenText {
    readonly text: string;
    /** 뺀 문장 수. 0이면 `text`는 받은 글 그대로다. */
    readonly hidden: number;
}

/** 줄 머리의 목록 기호와 `**라벨**:`. 문장이 빠져도 남은 문장 앞에 그대로 둔다. */
const LINE_PREFIX =
    /^\s*(?:(?:[-*+]|\d+[.)])\s+)?(?:\*\*[^*\n]+\*\*\s*[:：]\s*|\*\*[^*\n]+[:：]\s*\*\*\s*)?/;

/** 제목 줄(`## 지지와 저항`). 앞의 `#` 수가 깊이다. */
const HASH_HEADING = /^\s*(#{1,6})\s+\S/;
/** 굵은 글씨만 있는 줄(`**지지와 저항**`)도 제목으로 쓰인다. 어떤 `#` 제목보다도 깊다. */
const BOLD_HEADING = /^\s*\*\*[^*\n]+[^*:：\n]\*\*\s*$/;
const BOLD_HEADING_DEPTH = 7;
/** 뒤에 글이 없는 라벨(`**목표**:`). 바로 아래 이어진 줄들의 이름표다. */
const LABEL_ONLY =
    /^\s*(?:[-*+]\s+)?(?:\*\*[^*\n]+\*\*\s*[:：]|\*\*[^*\n]+[:：]\s*\*\*)\s*$/;

/**
 * 문장 하나와 그 뒤 공백. 마침표는 뒤에 공백이나 줄 끝이 있을 때만 끝으로 봐서 소수점(`342.01`)에서 끊지 않는다. 영어
 * 약어의 마침표도 끝이 아니다. 뒤에 소문자가 이어지거나(`avg. price`) 숫자 앞에 자주 오는 약어(`vs.`)다. 전각
 * 종결부호는 공백 없이도 끝이다. 브라우저에서도 돌아서 후방 탐색(lookbehind)을 쓰지 않는다(iOS 16.3 이하가 못 읽는다).
 */
const SENTENCE =
    /(?:\b(?:[Vv]s|[Aa]pprox|[Aa]vg|e\.g|i\.e|[Nn]o|Inc|Corp|Co|Ltd|U\.S)\.|\.(?=\s+[a-z])|[.!?](?!["'”’)\]*]*(?:\s|$))|[^.!?。！？])*(?:[.!?]["'”’)\]*]*\s*|[。！？][」』”’）)]*\s*|$)/g;

const splitSentences = (body: string): string[] =>
    [...body.matchAll(SENTENCE)]
        .map(match => match[0])
        .filter(sentence => sentence !== '');

/** 여러 문장을 감싼 굵은 글씨에서 한쪽 문장만 빠지면 `**`가 글자로 보인다. 짝이 맞지 않으면 표시를 모두 뗀다. */
const balanceBold = (body: string): string =>
    body.split('**').length % 2 === 1 ? body : body.replaceAll('**', '');

interface OpenLine {
    readonly text: string;
    readonly hidden: number;
    /** 제목이면 깊이, 뒤에 글이 없는 라벨이면 `'label'`, 나머지 줄은 `null`. */
    readonly title: number | 'label' | null;
}

function titleOf(line: string): OpenLine['title'] {
    const hash = HASH_HEADING.exec(line);
    if (hash !== null) return hash[1].length;
    if (BOLD_HEADING.test(line)) return BOLD_HEADING_DEPTH;
    return LABEL_ONLY.test(line) ? 'label' : null;
}

function openLine(line: string): OpenLine {
    if (!line.includes(LOCKED_PRICE_TEXT)) {
        return { text: line, hidden: 0, title: titleOf(line) };
    }
    const prefix = LINE_PREFIX.exec(line)?.[0] ?? '';
    const sentences = splitSentences(line.slice(prefix.length));
    const open = prefix.includes(LOCKED_PRICE_TEXT)
        ? []
        : sentences.filter(sentence => !sentence.includes(LOCKED_PRICE_TEXT));
    return {
        text:
            open.length === 0
                ? ''
                : (prefix + balanceBold(open.join(''))).trimEnd(),
        hidden: sentences.length - open.length,
        title: null,
    };
}

/** 원래 빈 줄. 문장이 모두 빠져 빈 줄과 다르다. */
const isBlank = (line: OpenLine): boolean =>
    line.hidden === 0 && line.text.trim() === '';

/** `index`의 제목이나 라벨이 거느리는 줄들. 제목은 같거나 얕은 다음 제목까지, 라벨은 빈 줄이나 다음 제목·라벨까지다. */
function sectionOf(
    lines: readonly OpenLine[],
    index: number
): readonly OpenLine[] {
    const { title } = lines[index];
    const rest = lines.slice(index + 1);
    const start = rest.findIndex(line => !isBlank(line));
    const end = rest.findIndex((line, i) =>
        title === 'label'
            ? line.title !== null || (i > start && isBlank(line))
            : typeof line.title === 'number' && line.title <= Number(title)
    );
    return end === -1 ? rest : rest.slice(0, end);
}

/** 아래 글이 모두 빠진 제목이나 라벨인가. 원래 비어 있던 제목은 건드리지 않는다. */
function isEmptiedTitle(lines: readonly OpenLine[], index: number): boolean {
    if (lines[index].title === null) return false;
    const section = sectionOf(lines, index);
    return (
        section.some(line => line.hidden > 0) &&
        section.every(line => line.title !== null || line.text.trim() === '')
    );
}

/**
 * 잠긴 가격을 말하는 문장을 뺀 글. 나머지 문장, 문단, 라벨은 그대로 둔다.
 *
 * 숫자만 가린 글은 읽히지 않는다. 실제 분석(2026-12)에 core 필터를 거치면 요약 하나에 `•••`가 11~26개, 전략 설명
 * 하나에 14개까지 남았고, 대부분 가격을 늘어놓은 문장 몇 개에 몰려 있었다. 그 문장만 빼면 나머지는 자연스러운 글이다.
 */
export function withoutLockedPrices(text: string): OpenText {
    if (!text.includes(LOCKED_PRICE_TEXT)) return { text, hidden: 0 };
    const lines = text.split('\n').map(openLine);
    return {
        text: lines
            .filter((_, index) => !isEmptiedTitle(lines, index))
            .map(line => line.text)
            .join('\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim(),
        hidden: lines.reduce((sum, line) => sum + line.hidden, 0),
    };
}
