import type { ReactNode } from 'react';

/** 제목에 든 종목명. `text`는 페이지가 `<title>`·JSON-LD에도 쓰는 `buildDisplayName` 결과다. */
export interface SymbolHeadingNameInput {
    /** `넷플릭스, Netflix Inc. (NFLX)`. */
    readonly text: string;
    /** 대문자 티커. */
    readonly ticker: string;
    /** 한국어명. 없으면 `null`. */
    readonly koreanName: string | null;
}

/** 탭 제목이 넘기는 종목명 조각. 자산 정보가 없으면 한국어명도 없다. */
export function symbolHeadingName(
    text: string,
    ticker: string,
    koreanName: string | null | undefined
): SymbolHeadingNameInput {
    return { text, ticker, koreanName: koreanName ?? null };
}

/**
 * sm 미만에서 눈에만 숨긴다. `hidden`(display:none)이면 접근성 트리에서도 빠져 스크린리더가 영문명과 티커를
 * 못 읽는다 — `sr-only`는 자리를 차지하지 않으면서 읽히게 둔다.
 */
const NARROW_VISUALLY_HIDDEN = 'max-sm:sr-only';

/**
 * 탭 제목(h1) 안의 종목명. `넷플릭스, Netflix Inc. (NFLX)`를 그리되 모바일(sm 미만)에서는 영문명과 `(NFLX)`를
 * 눈에만 숨겨 `넷플릭스`만 보인다. 바로 위 종목 헤더가 이름과 티커를 이미 보여 주고, 모바일에서 전체 이름을
 * 다시 쓰면 제목이 두세 줄로 감기며 `(NFLX)`가 둘째 줄로 떨어졌다. 브레드크럼(`SymbolNameContent`)처럼 접되
 * `display:none`이 아니라 `sr-only`라, 페이지의 h1을 스크린리더는 전체 이름으로 읽는다.
 *
 * 조각은 `text`를 잘라서만 만든다. 그래서 DOM 글자는 폭과 무관하게 언제나 `text` 그대로다(쉼표·공백도 숨는 조각
 * 안에 있다) — 크롤러와 스크린리더, `<title>`·JSON-LD의 이름과 어긋나지 않는다. `text`가 `… (티커)` 모양이
 * 아니면(이름을 모를 때는 티커만이다) 자르지 않고 그대로 보인다. RSC에서 그린다(`'use client'` 없음).
 */
export function SymbolHeadingName({
    text,
    ticker,
    koreanName,
}: SymbolHeadingNameInput) {
    const tickerPart = ` (${ticker})`;
    if (!text.endsWith(tickerPart) || text === tickerPart) return <>{text}</>;
    const head = text.slice(0, -tickerPart.length);
    const lead =
        koreanName !== null && head.startsWith(`${koreanName}, `)
            ? koreanName
            : head;
    const rest = head.slice(lead.length);
    return (
        <>
            {lead}
            {rest !== '' && (
                <span className={NARROW_VISUALLY_HIDDEN}>{rest}</span>
            )}
            <span className={NARROW_VISUALLY_HIDDEN}>{tickerPart}</span>
        </>
    );
}

/**
 * 번역된 제목 한 문장(`t('…', { v0: displayName })`)에서 종목명 자리를 찾아 `SymbolHeadingName`으로 바꾼다.
 * 문장은 번역 키 하나 그대로라 어순은 로케일이 정한다(I18N.md#I18-14). 이름이 앞에 오든 뒤에 오든 첫 자리 하나만 바꾼다.
 */
export function withSymbolHeadingName(
    children: ReactNode,
    name: SymbolHeadingNameInput | undefined
): ReactNode {
    if (name === undefined || typeof children !== 'string') return children;
    const at = children.indexOf(name.text);
    if (at < 0) return children;
    return (
        <>
            {children.slice(0, at)}
            <SymbolHeadingName {...name} />
            {children.slice(at + name.text.length)}
        </>
    );
}
