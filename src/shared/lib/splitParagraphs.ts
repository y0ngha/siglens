/** 빈 줄로 나뉜 평문을 문단으로 자른다. 앞뒤 공백을 떼고 빈 문단은 버린다. */
export function splitParagraphs(text: string): string[] {
    return text
        .split(/\n\s*\n/)
        .map(paragraph => paragraph.trim())
        .filter(paragraph => paragraph.length > 0);
}
