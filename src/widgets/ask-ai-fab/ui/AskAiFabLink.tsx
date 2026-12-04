'use client';

import type { ReactNode } from 'react';
import { useAppPathname } from '@/shared/i18n/useAppPathname';
import { askAiTabOf, type AskAiTab } from '../utils/askAiPrefill';

interface AskAiFabLinkProps {
    /** 탭별 질문이 없을 때의 대상(종목 전체를 묻는 질문, 또는 가이드 질문). */
    href: string;
    /** 탭별 질문을 담은 대상. 서버(`AskAiFab`)가 번역까지 끝내 넘기므로 클라이언트 메시지가 늘지 않는다. */
    hrefByTab?: Partial<Record<AskAiTab, string>>;
    className: string;
    children: ReactNode;
}

/**
 * `AskAiFab`의 `<a>` — 지금 보고 있는 탭에 맞는 질문으로 대상을 고른다.
 *
 * 버튼은 `[symbol]` 레이아웃에 있어 탭을 옮겨도 다시 그려지지 않는다. 그래서 경로를 읽는 이 조각만
 * 클라이언트 컴포넌트다. 서버 렌더에서도 경로를 알므로 첫 HTML부터 그 탭의 질문이 들어간다.
 */
export function AskAiFabLink({
    href,
    hrefByTab,
    className,
    children,
}: AskAiFabLinkProps) {
    const pathname = useAppPathname();
    const tab = askAiTabOf(pathname);
    const target = (tab !== null ? hrefByTab?.[tab] : undefined) ?? href;
    return (
        <a
            href={target}
            target="_blank"
            // nofollow: 종목마다 질문 문구가 다른 `ai.siglens.io/?q=…` URL이 수천 개 생긴다.
            // 크롤러가 따라가면 색인 가치 없는 쿼리 URL에 크롤 예산을 쓴다.
            rel="nofollow noopener"
            // 모바일 분석 시트가 HALF/FULL로 펼쳐지거나 차트 팝오버·모달 시트가 열리면
            // globals.css가 이 속성으로 버튼을 숨긴다.
            data-ask-ai-fab
            className={className}
        >
            {children}
        </a>
    );
}
