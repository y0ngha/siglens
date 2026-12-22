/**
 * 쉬운 글이 앞의 이야기를 묶으며 맺을 때 쓰는 첫말. 화면 문구가 아니라 모델이 쓴 글에서 찾는 말이다.
 * 네 언어의 패턴을 함께 두어도 문자가 달라 서로 걸리지 않으므로 로케일을 받지 않는다.
 */
const CLOSING_OPENERS: readonly RegExp[] = [
    /^(?:종합하면|종합적으로|정리하면|요약하면|결론적으로|결국|전체적으로|전체를)/,
    /^(?:overall|in short|in summary|to sum up|taken together|all in all|putting)\b/i,
    /^(?:総合すると|総合的に|まとめると|全体として|結論として)/,
    /^(?:综合来看|综上|总的来说|总体来看|整体来看|总结来说)/,
];

/** 이 문단이 앞의 이야기를 묶는 맺음말로 시작하는가. */
export function opensAsClosing(paragraph: string): boolean {
    const text = paragraph.trimStart();
    return CLOSING_OPENERS.some(pattern => pattern.test(text));
}
