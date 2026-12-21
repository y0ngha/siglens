vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
    usePathname: () => '/NVDA',
}));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SEARCH_PLACEHOLDER_KEY } from '@/features/ticker-search/lib/searchLabels';
import { SearchOverlayProvider } from '@/features/ticker-search/model/SearchOverlayContext';
import { HeaderSearch } from '@/features/ticker-search/ui/HeaderSearch';
import { HEADER_SEARCH_INPUT_ID } from '@/shared/model/SearchOverlayTriggerContext';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';

// 문구를 테스트에 복제하지 않는다 — 카탈로그를 읽으면 키 오타나 문구 변경이
// 곧바로 여기서 드러난다(TESTING.md#TE-10).
const SEARCH_TRIGGER_LABEL = catalogTranslator(
    'features.ticker-search',
    'ko'
)(SEARCH_PLACEHOLDER_KEY);

/**
 * 검색은 로고 바로 뒤에 서고 어느 폭에서나 입력창 모양이다. 오른쪽 묶음을 미는 `ml-auto`는
 * `Header`의 오른쪽 묶음이 갖는다 — 홈에서 이 표면을 통째로 숨겨도(`data-header-search`) 묶음이 무너지지 않게.
 * 여기서는 표면이 남는 폭을 받고(`flex-1 min-w-0`) 두 얼굴이 같은 `lg` 경계를 쓰는지를 본다.
 */
describe('HeaderSearch', () => {
    function renderWithProvider(withOverlayProvider = true) {
        // 데스크톱 자동완성이 React Query를 쓰므로 함께 감싼다.
        const qc = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        const tree = withOverlayProvider ? (
            <SearchOverlayProvider>
                <HeaderSearch />
            </SearchOverlayProvider>
        ) : (
            <HeaderSearch />
        );
        return render(
            <QueryClientProvider client={qc}>{tree}</QueryClientProvider>
        );
    }

    it('데스크톱 검색 입력이 "종목 검색" 버튼(`useOpenTickerSearch`)이 찾는 id를 단다', () => {
        renderWithProvider();
        // 이 id가 빠지면 관심종목 카드·페이지의 "종목 검색" 버튼이 PC에서 조용히 아무 일도 안 한다.
        expect(document.getElementById(HEADER_SEARCH_INPUT_ID)).toBe(
            screen.getByRole('combobox')
        );
    });

    it('모바일 트리거는 입력창 모양이고, 보이는 문구가 곧 이름이며, lg 미만에서만 보인다', () => {
        renderWithProvider();
        const trigger = screen.getByRole('button', {
            name: SEARCH_TRIGGER_LABEL,
        });
        // aria-label로 덮지 않는다 — 보이는 문구와 이름이 같아야 한다(WCAG 2.5.3).
        expect(trigger).not.toHaveAttribute('aria-label');
        expect(trigger).toHaveTextContent(SEARCH_TRIGGER_LABEL);
        expect(trigger.className).toContain('border-border-control');
        expect(trigger.className).toContain('w-full');
        expect(trigger.className).toContain('lg:hidden');
    });

    it('데스크톱 자동완성 래퍼는 lg에서만 보인다', () => {
        renderWithProvider();
        // 위치가 아니라 **내용**으로 찾는다 — `container.querySelector('div.hidden')`은
        // 트리에서 첫 번째로 `hidden`을 가진 div를 집으므로, 관계없는 요소가 앞에
        // 추가되면 조용히 다른 것을 검사하게 된다.
        const wrapper = screen
            .getByRole('combobox', { name: '종목 티커 검색' })
            .closest('div.hidden');
        expect(wrapper?.className).toContain('lg:flex');
        expect(wrapper?.className).not.toContain('xl:flex');
    });

    it('두 표면을 감싼 래퍼가 홈 숨김 표식을 달고 남는 폭을 받는다', () => {
        renderWithProvider();
        const root = screen
            .getByRole('combobox', { name: '종목 티커 검색' })
            .closest('[data-header-search]');
        expect(root).not.toBeNull();
        expect(root).toContainElement(
            screen.getByRole('button', { name: SEARCH_TRIGGER_LABEL })
        );
        expect(root?.className).toContain('flex-1');
        expect(root?.className).toContain('min-w-0');
        // ml-auto는 Header의 오른쪽 묶음 몫이다 — 검색이 숨으면 그 역할도 함께 사라지면 안 된다.
        expect(root?.className).not.toContain('ml-auto');
    });

    it('데스크톱 검색은 압축형이다 — 별도 검색 버튼 없이 짧은 예시를 쓴다', () => {
        renderWithProvider();
        expect(
            screen.getByRole('combobox', { name: '종목 티커 검색' })
        ).toHaveAttribute('placeholder', '종목명 또는 티커 검색');
        expect(
            screen.queryByRole('button', { name: '검색' })
        ).not.toBeInTheDocument();
    });

    it('Provider가 없으면 트리거를 렌더하지 않는다', () => {
        // 눌러도 아무 일 없는 버튼을 남기느니 감춘다. 헤더 자체는 정상 렌더돼야 한다.
        expect(() => renderWithProvider(false)).not.toThrow();
        expect(
            screen.queryByRole('button', { name: SEARCH_TRIGGER_LABEL })
        ).toBeNull();
    });
});
