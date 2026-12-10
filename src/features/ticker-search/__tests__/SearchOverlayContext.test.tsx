vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: replaceMock, push: pushMock }),
    usePathname: () => pathnameRef.current,
}));

vi.mock('@/shared/lib/crossHostNavigate', () => ({
    assignLocation: vi.fn(),
    replaceLocation: vi.fn(),
}));
vi.mock('@/features/ticker-search/hooks/useTickerSearch', () => ({
    useTickerSearch: () => searchState,
}));

vi.mock('@/features/ticker-search/hooks/useRecentSearches', () => ({
    useRecentSearches: () => ({
        recentSearches: [{ symbol: 'AAPL', label: '애플' }],
        addSearch: vi.fn(),
        removeSearch: vi.fn(),
        clearAll: vi.fn(),
    }),
}));

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    SearchOverlayProvider,
    useSearchOverlayTrigger,
} from '@/features/ticker-search/model/SearchOverlayContext';
import { LocaleProvider } from '@/shared/i18n/LocaleContext';
import {
    assignLocation,
    replaceLocation,
} from '@/shared/lib/crossHostNavigate';
import { NavigationPendingProvider } from '@/shared/model/NavigationPendingContext';
import { koMessage } from '@/shared/test-utils/koMessage';

const replaceMock = vi.fn();
const pushMock = vi.fn();
const pathnameRef = { current: '/NVDA' };

const searchState = {
    results: [] as unknown[],
    isSearching: false,
    hasQuery: false,
    debouncedQuery: '',
};

function Trigger() {
    const overlay = useSearchOverlayTrigger();
    return (
        <button type="button" onClick={() => overlay?.open()}>
            열기
        </button>
    );
}

/**
 * Provider가 소유하는 계약은 둘이다 — **`push`가 아니라 `replace`로 이동할 것**,
 * 그리고 이동하는 동안 **진행 바를 띄울 것**.
 *
 * 앞엣것은 이 기능의 히스토리 설계 전체가 딛고 선 불변식이다. `push`가 되면
 * 히스토리가 `[NVDA, 검색, AAPL]`이 되어 뒤로가기가 빈 검색 화면을 거친다.
 */
describe('SearchOverlayProvider', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        searchState.results = [];
        searchState.hasQuery = false;
        searchState.debouncedQuery = '';
        pathnameRef.current = '/NVDA';
    });

    async function openAndSelect(hrefBase?: string) {
        const tree = (
            <NavigationPendingProvider>
                <SearchOverlayProvider>
                    <Trigger />
                </SearchOverlayProvider>
            </NavigationPendingProvider>
        );
        render(
            hrefBase ? (
                <LocaleProvider locale="en" hrefBase={hrefBase}>
                    {tree}
                </LocaleProvider>
            ) : (
                tree
            )
        );
        await userEvent.click(screen.getByRole('button', { name: '열기' }));
        await userEvent.click(screen.getByRole('button', { name: '애플' }));
    }

    it('push가 아니라 replace로 이동한다', async () => {
        await openAndSelect();

        expect(replaceMock).toHaveBeenCalledWith('/AAPL');
        expect(pushMock).not.toHaveBeenCalled();
    });

    it('이동하는 동안 진행 바와 음성 고지를 띄운다', async () => {
        // 선택 직후 오버레이가 사라지고 화면은 **떠나온 종목 그대로**다(2~3초, LAX
        // 경로 실측). 아무 표시가 없으면 "취소됐다"로 읽혀 사용자가 다시 누른다.
        //
        // 끝나지 않는 promise로 이동이 진행 중인 순간을 붙들어 둔다.
        replaceMock.mockReturnValue(new Promise(() => {}));
        await openAndSelect();

        expect(
            screen.getByRole('progressbar', {
                name: koMessage('features.ticker-search.search.navigatingBar'),
            })
        ).toBeInTheDocument();
        // 진행 바 자체는 `children presentational`이라 안에 넣은 텍스트가 읽히지
        // 않는다. 고지는 형제 `role="status"`가 맡는다.
        expect(screen.getByRole('status')).toHaveTextContent(
            koMessage('features.ticker-search.search.navigating')
        );
    });

    it('목적지에 도착하면(pathname 변경) 진행 표시를 내린다', async () => {
        // 이동 promise가 결착되지 않아도 pathname만 바뀌면 전역 pending
        // (`NavigationPendingContext`)이 풀려 진행 바가 사라져야 한다 — 그래야 도착
        // 후 표시가 걸린 채 남지 않는다.
        replaceMock.mockReturnValue(new Promise(() => {}));
        const { rerender } = render(
            <NavigationPendingProvider>
                <SearchOverlayProvider>
                    <Trigger />
                </SearchOverlayProvider>
            </NavigationPendingProvider>
        );
        await userEvent.click(screen.getByRole('button', { name: '열기' }));
        await userEvent.click(screen.getByRole('button', { name: '애플' }));

        expect(screen.getByRole('progressbar')).toBeInTheDocument();

        pathnameRef.current = '/AAPL';
        // 새 엘리먼트로 다시 렌더한다 — 같은 참조를 재사용하면 React가 루트에서
        // 바로 배일아웃해 컴포넌트가 아예 재실행되지 않는다.
        rerender(
            <NavigationPendingProvider>
                <SearchOverlayProvider>
                    <Trigger />
                </SearchOverlayProvider>
            </NavigationPendingProvider>
        );

        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    it('히스토리 항목을 넣지 못했으면 replace가 아니라 push로 이동한다', async () => {
        // Safari가 `pushState`를 거부하면(SecurityError) 대체할 우리 항목이 없다.
        // 그 상태의 `replace`는 **사용자가 보던 페이지의 항목**을 덮어써, 뒤로가기가
        // 그 페이지를 통째로 건너뛴다.
        const pushState = vi
            .spyOn(history, 'pushState')
            .mockImplementation(() => {
                throw new DOMException('denied', 'SecurityError');
            });

        await openAndSelect();

        expect(pushMock).toHaveBeenCalledWith('/AAPL');
        expect(replaceMock).not.toHaveBeenCalled();
        pushState.mockRestore();
    });

    /**
     * ai.siglens.io처럼 `hrefBase`가 있으면 목적지는 다른 호스트다 — 라우터의
     * 클라이언트 내비게이션(`router.replace`/`push`)으로는 갈 수 없으므로 실제
     * 이동(`window.location`)으로 대체해야 한다.
     */
    it('hrefBase가 있으면 replaceLocation으로 이동하고 router.replace는 부르지 않는다', async () => {
        await openAndSelect('https://siglens.io');

        expect(replaceLocation).toHaveBeenCalledWith(
            'https://siglens.io/en/AAPL'
        );
        expect(assignLocation).not.toHaveBeenCalled();
        expect(replaceMock).not.toHaveBeenCalled();
        expect(pushMock).not.toHaveBeenCalled();
    });

    it('hrefBase가 있어도 히스토리 항목이 없으면 assignLocation으로 이동한다', async () => {
        const pushState = vi
            .spyOn(history, 'pushState')
            .mockImplementation(() => {
                throw new DOMException('denied', 'SecurityError');
            });

        await openAndSelect('https://siglens.io');

        expect(assignLocation).toHaveBeenCalledWith(
            'https://siglens.io/en/AAPL'
        );
        expect(replaceLocation).not.toHaveBeenCalled();
        pushState.mockRestore();
    });

    it('hrefBase가 없으면(메인 호스트) replaceLocation/assignLocation을 부르지 않는다', async () => {
        await openAndSelect();

        expect(replaceMock).toHaveBeenCalledWith('/AAPL');
        expect(replaceLocation).not.toHaveBeenCalled();
        expect(assignLocation).not.toHaveBeenCalled();
    });

    it('이동을 시작하면 오버레이를 즉시 닫는다', async () => {
        // 대기 상태로 열어두면 갇힘(WCAG 2.1.2)과 popstate 우회가 생긴다 —
        // 닫기는 즉시, 표시는 밖에.
        await openAndSelect();

        expect(
            screen.queryByRole('dialog', {
                name: koMessage('features.ticker-search.search.overlayLabel'),
            })
        ).not.toBeInTheDocument();
    });
});
