vi.mock('next/navigation', () => ({
    usePathname: vi.fn(() => '/market'),
}));
vi.mock('@/shared/i18n/navigation', () => ({
    usePathname: () => '/market',
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import { render } from '@testing-library/react';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { HeaderMobileMenu } from '../HeaderMobileMenu';
import { HeaderNav } from '../HeaderNav';

/**
 * 헤더 내비의 패널 id는 문서에서 하나뿐이어야 한다.
 *
 * 무엇이 깨졌었나: 예전에는 `Header`가 내비를 `<Suspense>`로 감싸고 fallback으로
 * 같은 드롭다운 메뉴를 렌더하는 정적 판(`HeaderNavStatic`)을 뒀다. 둘이 같은 트리
 * 위치라 `useId()`가 **같은 값**을 발급했고, 서빙 HTML에는 fallback과 본체가 둘 다
 * 들어가 같은 id가 두 번 남았다 — **보이는 메뉴의 `aria-controls`가 숨겨진
 * fallback의 패널을 가리켰다**(실측 `/news`: 주요 내비 nav 2개, 중복 id 4개).
 * `idScope`로 id를 갈라 막았지만, 같은 7.5KB 마크업이 전 페이지 HTML에 두 번
 * 실리는 것은 그대로였다(2026-10-04 운영 HTML: `<template id="B:0">` fallback +
 * `<div hidden id="S:0">` 본체).
 *
 * 지금은 경계와 정적 판을 없앴다. 경계가 필요했던 이유(PPR 정적 셸)는
 * `cacheComponents`가 꺼진 지금 성립하지 않고, ISR 응답은 통째로 버퍼링돼
 * 스트리밍 이득도 없다.
 *
 * **왜 소스 가드인가.** id 충돌은 스트리밍 SSR에서만 성립하고 jsdom에는 그 경로가
 * 없어 렌더 테스트로 재현되지 않는다. 그래서 결함의 전제 — 같은 메뉴를 그리는
 * 호출부가 둘이 되는 것, 헤더가 내비를 경계로 감싸는 것 — 을 직접 본다.
 *
 * 헤더 내비는 드롭다운 없이 id 없는 링크 셋이고, id로 다른 요소를 가리키는 것은 햄버거(`aria-controls`)와 드로어의
 * 설정 줄(`useId`)이다. 그래서 이 가드는 같은 내비 마크업을 두 번 그리지 않는지, 모든 `aria-controls`가 실제 요소를
 * 가리키고 문서의 id가 겹치지 않는지를 본다.
 */

const LAYOUT_DIR = path.resolve(__dirname, '..');

/** 테스트가 아닌 레이아웃 소스 중 `<tag`(뒤에 공백·`/`·`>`)를 렌더하는 파일. */
function callSites(tag: string): string[] {
    const pattern = new RegExp(`<${tag}[\\s/>]`);
    return readdirSync(LAYOUT_DIR)
        .filter(file => file.endsWith('.tsx'))
        .filter(file =>
            pattern.test(readFileSync(path.join(LAYOUT_DIR, file), 'utf8'))
        );
}

describe('nav 패널 id 유일성', () => {
    it('헤더 내비(HeaderNav) 호출부는 Header 하나뿐이다', () => {
        expect(callSites('HeaderNav')).toEqual(['Header.tsx']);
    });

    it('헤더는 내비를 Suspense로 감싸지 않는다', () => {
        const source = readFileSync(
            path.join(LAYOUT_DIR, 'Header.tsx'),
            'utf8'
        );
        expect(source).not.toContain('<Suspense');
    });

    /**
     * 계약이 지켜졌을 때 실제 마크업이 성립하는지도 함께 본다 — 데스크톱 내비와 (비회원) 드로어를 함께 그려,
     * 모든 `aria-controls`가 문서의 실제 요소를 가리키고 문서의 id가 겹치지 않는지 잰다.
     */
    it('모든 aria-controls가 실제 요소를 가리키고 id가 겹치지 않는다', () => {
        render(
            <>
                <HeaderNav />
                <HeaderMobileMenu showAuthCta />
            </>
        );

        const refs = [...document.querySelectorAll('[aria-controls]')];
        expect(refs.length).toBeGreaterThanOrEqual(1);
        for (const el of refs) {
            const target = el.getAttribute('aria-controls') as string;
            expect(
                document.getElementById(target),
                `aria-controls="${target}"`
            ).not.toBeNull();
        }
        const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
});
