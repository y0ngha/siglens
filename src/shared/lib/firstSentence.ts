/**
 * 문장 끝: `.`·`!`·`?` 뒤에 공백이나 글 끝, 또는 전각 마침표. `0.8%`의 점은 문장 끝이 아니다. 대문자 한 글자(`U.S.`)와
 * 회사명·호칭 약어(`Inc.`) 뒤의 점도 아니다. 그래서 `the U.S.`로 끝나는 문장은 다음 문장까지 이어진다 — 문장 중간에서
 * 자르는 것보다 낫다.
 */
const SENTENCE_END =
    /(?<!\b(?:[A-Z]|Inc|Corp|Co|Ltd|vs|No|Mr|Ms|Mrs|Dr|Jr|Sr|St))\.(?=\s|$)|[!?](?=\s|$)|[。！？]/u;

/** 글의 첫 문장. 문장 끝이 없으면 글 전체, 빈 글이면 빈 문자열이다. */
export function firstSentence(text: string): string {
    const trimmed = text.trim();
    const end = SENTENCE_END.exec(trimmed);
    return end === null ? trimmed : trimmed.slice(0, end.index + 1);
}
