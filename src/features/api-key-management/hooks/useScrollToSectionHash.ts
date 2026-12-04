'use client';

import { useEffect } from 'react';

/**
 * 주소의 해시가 `#{sectionId}`이면 마운트 직후 한 번 그 구역으로 스크롤하고 포커스를 옮긴다.
 *
 * 모델 게이트 모달의 "등록하러 가기"는 `/account#byok-keys`로 온다. 계정 본문은 Suspense 안에서 늦게
 * 스트리밍되어, 브라우저의 해시 스크롤이 일어날 때는 그 구역이 아직 없다(맨 위에 머문다). 구역이 그려진 뒤
 * 여기서 다시 맞춘다. 구역은 `tabIndex={-1}`이라 포커스를 받을 수 있고, 스크롤은 직접 하므로 포커스는
 * `preventScroll`로 옮긴다.
 */
export function useScrollToSectionHash(sectionId: string): void {
    useEffect(() => {
        if (window.location.hash !== `#${sectionId}`) return;
        const section = document.getElementById(sectionId);
        if (!section) return;
        const reduceMotion =
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
            false;
        section.scrollIntoView({
            block: 'start',
            behavior: reduceMotion ? 'auto' : 'smooth',
        });
        section.focus({ preventScroll: true });
    }, [sectionId]);
}
