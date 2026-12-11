/**
 * 라이브 종목 모듈을 끼워 넣는 기준 h2(ko 원문). howto 본문은 이 제목의 절 뒤에 모듈이 들어가도록 쓴다.
 * 용어 항목에는 보통 없으므로 그때는 본문 뒤에 붙는다.
 * 렌더(`splitMarkdown`)와 시드 린트(`db/scripts/lib/guideSeed.ts`)가 같은 값을 쓰도록 shared에 둔다.
 */
export const LIVE_ANCHOR_HEADING = '## 시그렌즈에서 확인하는 법';

/**
 * 생성 해설(시장 용어 해설) 끝에 `buildGeneratedGuide`가 붙이는 출처 절의 제목(h2 글자, `## ` 없이). 광고 자리를 정할 때
 * 본문 절 수에 세지 않는다(`splitMarkdownAfterBodySections`).
 */
export const GENERATED_SOURCES_TITLE = '출처';
