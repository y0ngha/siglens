// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import type { ChangeEvent, FocusEvent, KeyboardEvent } from 'react';
import { useAutocomplete } from '@/features/ticker-search/hooks/useAutocomplete';
import { useOnClickOutside } from '@/shared/hooks/useOnClickOutside';
import type { Locale } from '@/shared/i18n/locales';
import { assignLocation } from '@/shared/lib/crossHostNavigate';

const mockPush = vi.fn();
const mockPrefetch = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        push: mockPush,
        replace: vi.fn(),
        prefetch: mockPrefetch,
    }),
}));

vi.mock('@/shared/hooks/useOnClickOutside', () => ({
    useOnClickOutside: vi.fn(),
}));

vi.mock('@/shared/lib/crossHostNavigate', () => ({
    assignLocation: vi.fn(),
    replaceLocation: vi.fn(),
}));

/**
 * ai.siglens.io처럼 `hrefBase`가 설정된 호스트를 흉내낸다. `LocaleProvider`를
 * JSX로 두르는 대신 컨텍스트 훅만 목킹한다 — 이 파일은 `.ts`라 JSX를 못 쓰고,
 * `LocaleProvider`의 `children`은 필수 prop이라 `createElement` 두 번째 인자로
 * 넘기면 `react/no-children-prop` lint에 걸린다.
 */
const localeState: { locale: Locale; hrefBase: string } = {
    locale: 'ko',
    hrefBase: '',
};
vi.mock('@/shared/i18n/LocaleContext', async () => {
    const actual = await vi.importActual<
        typeof import('@/shared/i18n/LocaleContext')
    >('@/shared/i18n/LocaleContext');
    return {
        ...actual,
        useCurrentLocale: () => localeState.locale,
        useHrefBase: () => localeState.hrefBase,
    };
});

/**
 * 조회 상태를 케이스마다 갈아끼운다. 친 문자열 직행은 "결과가 없음을 **확인**했을
 * 때"만 허용되므로, 그 확인 여부(디바운스 반영·진행 중·실패)를 흔들어 봐야 한다.
 */
const searchState = {
    isSearching: false,
    isError: false,
    /** null이면 "입력과 같음"(정상 반영). 값을 주면 한 박자 전 질의를 흉내낸다. */
    staleDebouncedQuery: null as string | null,
    /** 검색 키의 목적지는 결과 유무로 갈린다 — 비우면 "친 문자열" 경로를 밟는다. */
    hasResults: true,
    /** 기본 두 결과 대신 쓸 결과 집합. null이면 기본값. */
    resultsOverride: null as
        | { symbol: string; name: string; koreanName?: string }[]
        | null,
};

vi.mock('@/features/ticker-search/hooks/useTickerSearch', () => ({
    useTickerSearch: (query: string) => ({
        results:
            query && searchState.hasResults
                ? (searchState.resultsOverride ?? [
                      {
                          symbol: 'AAPL',
                          name: 'Apple Inc.',
                          koreanName: '애플',
                      },
                      { symbol: 'AMZN', name: 'Amazon.com Inc.' },
                  ])
                : [],
        isSearching: searchState.isSearching,
        isError: searchState.isError,
        // 실제 훅의 계약: 디바운스 질의는 앞뒤 공백을 뗀 값이다.
        debouncedQuery: searchState.staleDebouncedQuery ?? query.trim(),
        hasQuery: query.length >= 1,
    }),
}));

// 핸들러가 읽는 필드만 채운 최소 이벤트다. 나머지 필드는 읽히지 않으므로 캐스트로 타입만 맞춘다.
function createChangeEvent(value: string): ChangeEvent<HTMLInputElement> {
    return { target: { value } } as ChangeEvent<HTMLInputElement>;
}

// 핸들러가 읽는 필드만 채운 최소 이벤트다. 나머지 필드는 읽히지 않으므로 캐스트로 타입만 맞춘다.
function createKeyEvent(
    key: string,
    extra: Partial<KeyboardEvent<HTMLInputElement>> = {}
): KeyboardEvent<HTMLInputElement> {
    return {
        key,
        preventDefault: vi.fn(),
        nativeEvent: { isComposing: false, keyCode: 0 },
        ...extra,
    } as unknown as KeyboardEvent<HTMLInputElement>;
}

describe('useAutocomplete', () => {
    beforeEach(() => {
        searchState.isSearching = false;
        searchState.isError = false;
        searchState.staleDebouncedQuery = null;
        searchState.hasResults = true;
        searchState.resultsOverride = null;
        localeState.locale = 'ko';
        localeState.hrefBase = '';
        vi.clearAllMocks();
    });

    it('returns initial state with empty query and closed dropdown', () => {
        const { result } = renderHook(() => useAutocomplete());

        expect(result.current.query).toBe('');
        expect(result.current.results).toEqual([]);
        expect(result.current.status).toBe('idle');
        expect(result.current.selectedIndex).toBe(-1);
        expect(result.current.isOpen).toBe(false);
    });

    it('updates query on handleChange', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('AP'));
        });

        expect(result.current.query).toBe('AP');
        expect(result.current.isOpen).toBe(true);
    });

    it('opens dropdown when query has content', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        expect(result.current.isOpen).toBe(true);
    });

    it('moves selectedIndex down on ArrowDown', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowDown'));
        });

        expect(result.current.selectedIndex).toBe(0);
    });

    it('moves selectedIndex up on ArrowUp', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowDown'));
        });

        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowDown'));
        });

        expect(result.current.selectedIndex).toBe(1);

        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowUp'));
        });

        expect(result.current.selectedIndex).toBe(0);
    });

    it('does not go below -1 on ArrowUp', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowUp'));
        });

        expect(result.current.selectedIndex).toBe(-1);
    });

    it('does not exceed results length on ArrowDown', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        // Press ArrowDown 5 times (more than 2 results), each in its own act
        for (let i = 0; i < 5; i++) {
            act(() => {
                result.current.handleKeyDown(createKeyEvent('ArrowDown'));
            });
        }

        expect(result.current.selectedIndex).toBe(1); // capped at results.length - 1
    });

    it('navigates to selected result on Enter', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowDown'));
        });

        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(mockPush).toHaveBeenCalledWith('/AAPL');
    });

    /**
     * 회귀: 한글 IME는 음절을 **확정**할 때도 Enter를 쓴다. 조합 중 Enter를
     * 걸러내지 않으면 `삼성전`까지 친 상태에서 확정 Enter가 선택/이동을 일으킨다.
     * SearchOverlay와 같은 가드(`isComposing` / keyCode 229)를 쓴다.
     */
    it.each([
        ['isComposing', { isComposing: true, keyCode: 0 }],
        ['keyCode 229', { isComposing: false, keyCode: 229 }],
    ])('IME 조합 중 Enter(%s)는 선택/이동하지 않는다', (_, nativeEvent) => {
        const onSelect = vi.fn();
        const { result } = renderHook(() => useAutocomplete({ onSelect }));

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowDown'));
        });
        const enter = createKeyEvent('Enter', {
            nativeEvent,
        } as unknown as Partial<KeyboardEvent<HTMLInputElement>>);
        act(() => {
            result.current.handleKeyDown(enter);
        });

        expect(mockPush).not.toHaveBeenCalled();
        expect(onSelect).not.toHaveBeenCalled();
        expect(enter.preventDefault).not.toHaveBeenCalled();
    });

    it('passes the selected result display name to onSelect on Enter', () => {
        // 최근 검색이 `AAPL`이 아니라 `애플`로 남으려면 Enter 경로도 라벨을
        // 실어 보내야 한다 — 클릭 경로만 고치면 키보드 사용자만 티커를 본다.
        const onSelect = vi.fn();
        const { result } = renderHook(() => useAutocomplete({ onSelect }));

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowDown'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(onSelect).toHaveBeenCalledWith({
            symbol: 'AAPL',
            label: '애플',
        });
    });

    it('결과가 없으면 친 문자열(대문자)로 이동한다', () => {
        // FMP가 색인하지 않는 종목에 닿는 유일한 경로.
        searchState.hasResults = false;
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('msft'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(mockPush).toHaveBeenCalledWith('/MSFT');
    });

    it('결과가 있으면 첫 결과로 이동한다', () => {
        // 엔진이 아는 게 있으면 그 판단을 따른다 — `appl`을 치고 Enter를 눌렀을 때
        // `/APPL`(404)이 아니라 AAPL로 가야 한다.
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('appl'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(mockPush).toHaveBeenCalledWith('/AAPL');
    });

    it('closes dropdown on Escape', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        expect(result.current.isOpen).toBe(true);

        act(() => {
            result.current.handleKeyDown(createKeyEvent('Escape'));
        });

        expect(result.current.isOpen).toBe(false);
    });

    it('calls onSelect callback when navigating', () => {
        const onSelect = vi.fn();
        const { result } = renderHook(() => useAutocomplete({ onSelect }));

        act(() => {
            result.current.navigate('AAPL');
        });

        expect(onSelect).toHaveBeenCalledWith({
            symbol: 'AAPL',
            label: 'AAPL',
        });
        expect(mockPush).toHaveBeenCalledWith('/AAPL');
    });

    it('does not call router.push when navigateOnSelect is false (still calls onSelect)', () => {
        const onSelect = vi.fn();
        const { result } = renderHook(() =>
            useAutocomplete({ onSelect, navigateOnSelect: false })
        );

        act(() => {
            result.current.navigate('AAPL');
        });

        expect(onSelect).toHaveBeenCalledWith({
            symbol: 'AAPL',
            label: 'AAPL',
        });
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('hrefBase가 있으면 assignLocation으로 크로스호스트 이동하고 router.push는 부르지 않는다', () => {
        localeState.locale = 'en';
        localeState.hrefBase = 'https://siglens.io';
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.navigate('AAPL');
        });

        expect(assignLocation).toHaveBeenCalledWith(
            'https://siglens.io/en/AAPL'
        );
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('hrefBase가 없으면(메인 호스트) router.push로 이동하고 assignLocation은 부르지 않는다', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.navigate('AAPL');
        });

        expect(mockPush).toHaveBeenCalledWith('/AAPL');
        expect(assignLocation).not.toHaveBeenCalled();
    });

    it('resets state after navigate', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        act(() => {
            result.current.navigate('AAPL');
        });

        expect(result.current.query).toBe('');
        expect(result.current.isOpen).toBe(false);
        expect(result.current.selectedIndex).toBe(-1);
    });

    it('handleSearchClick navigates to trimmed uppercase query', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent(' aapl '));
        });

        act(() => {
            result.current.handleSearchClick();
        });

        expect(mockPush).toHaveBeenCalledWith('/AAPL');
    });

    it('handleSearchClick does nothing when query is empty', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleSearchClick();
        });

        expect(mockPush).not.toHaveBeenCalled();
    });

    it('handleFocus opens dropdown', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        // Close it first
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Escape'));
        });

        expect(result.current.isOpen).toBe(false);

        act(() => {
            result.current.handleFocus();
        });

        expect(result.current.isOpen).toBe(true);
    });

    it('hrefBase가 있으면 prefetch를 건너뛴다 — 이 앱의 라우터에는 데울 경로가 없다', () => {
        localeState.hrefBase = 'https://siglens.io';
        const { result } = renderHook(() => useAutocomplete());
        act(() => {
            result.current.prefetch('AAPL');
        });
        expect(mockPrefetch).not.toHaveBeenCalled();
    });

    it('prefetch caches the symbol to avoid duplicate prefetches', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.prefetch('AAPL');
        });

        expect(mockPrefetch).toHaveBeenCalledTimes(1);
        expect(mockPrefetch).toHaveBeenCalledWith('/AAPL');

        act(() => {
            result.current.prefetch('AAPL');
        });

        // Should not call again for same symbol
        expect(mockPrefetch).toHaveBeenCalledTimes(1);
    });

    it('resets selectedIndex on handleChange', () => {
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('A'));
        });

        act(() => {
            result.current.handleKeyDown(createKeyEvent('ArrowDown'));
        });

        expect(result.current.selectedIndex).toBe(0);

        act(() => {
            result.current.handleChange(createChangeEvent('AP'));
        });

        expect(result.current.selectedIndex).toBe(-1);
    });

    it('결과도 없고 티커 형태도 아니면 아무 데도 가지 않는다', () => {
        // 친 문자열이 그대로 URL이 된다. `삼성전자`는 없는 페이지로 가고,
        // `../`가 섞인 입력은 엉뚱한 라우트로 간다. 오버레이와 같은 가드다.
        searchState.hasResults = false;
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('삼성전자'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(mockPush).not.toHaveBeenCalled();
    });

    it('조회가 안 끝났으면 그 자리에서 이동하지 않는다', () => {
        // 이때의 결과는 "없다"가 아니라 "아직 모른다"다. 구분하지 않으면 `apple`을
        // 치고 곧바로 Enter를 누른 사용자가 AAPL이 아니라 `/APPLE`(404)로 간다.
        // 의도는 남아 있다가 결착된 뒤 처리된다(위 두 케이스).
        searchState.hasResults = false;
        searchState.staleDebouncedQuery = '';
        searchState.isSearching = true;
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('apple'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(mockPush).not.toHaveBeenCalled();
    });

    it('조회에 실패했으면 친 문자열로 이동하지 않는다', () => {
        searchState.hasResults = false;
        searchState.isError = true;
        const { result } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('msft'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(mockPush).not.toHaveBeenCalled();
    });

    it('폼 모드(navigateOnSelect: false)는 친 문자열을 그대로 확정한다', () => {
        // 보유종목 추가 폼은 이동이 아니라 값 확정이다. 형태 검사·결과 우선 규칙을
        // 걸면 FMP가 모르는 심볼을 넣는 문서화된 degrade 경로가 막히고, 이상한
        // 입력은 서버 검증 오류 대신 **아무 일도 안 일어나는** 화면이 된다.
        const onSelect = vi.fn();
        const { result } = renderHook(() =>
            useAutocomplete({ navigateOnSelect: false, onSelect })
        );

        act(() => {
            result.current.handleChange(createChangeEvent('aa pl'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(onSelect).toHaveBeenCalledWith({
            symbol: 'AA PL',
            label: 'AA PL',
        });
        expect(mockPush).not.toHaveBeenCalled();
    });

    it('결착된 이동은 이후 리렌더에서 onSelect/toLocalePath 정체성이 바뀌어도 다시 쏘지 않는다', () => {
        // HoldingForm처럼 매 렌더 새 인라인 콜백을 넘기는 호출부, 로케일 전환으로
        // toLocalePath가 바뀌는 경우를 흉내낸다. `pendingNav`는 지워지지 않고
        // `firedNavRef`만으로 재실행을 막으므로, 그 가드가 없으면 여기서 중복 이동이 난다.
        const spy = vi.fn();
        const { result, rerender } = renderHook(() =>
            useAutocomplete({ onSelect: e => spy(e) })
        );

        act(() => {
            result.current.handleChange(createChangeEvent('appl'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });
        // 결착 대기(기본 mock은 즉시 결착되지만, 결착 전제를 명시적으로 둔다).
        act(() => {});

        // 1) 인라인 onSelect만 새로 만들어지는 리렌더
        rerender();
        // 2) 로케일 전환 — toLocalePath(locale 키의 useCallback)의 정체성도 바뀐다
        localeState.locale = 'en';
        localeState.hrefBase = '/en';
        rerender();

        expect(spy).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it('결착 대기 중(스테일 디바운스 + 조회 중)에는 이동하지 않다가, 결착되면 그때 한 번만 이동하고 입력을 비운다', () => {
        searchState.staleDebouncedQuery = '';
        searchState.isSearching = true;
        const { result, rerender } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('appl'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(mockPush).not.toHaveBeenCalled();

        searchState.staleDebouncedQuery = null;
        searchState.isSearching = false;
        rerender();

        expect(mockPush).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith('/AAPL');
        expect(result.current.query).toBe('');
    });

    it('결착 전에 계속 타이핑하면 보류해 둔 검색 의도가 취소돼 결착돼도 이동하지 않는다', () => {
        searchState.staleDebouncedQuery = '';
        searchState.isSearching = true;
        const { result, rerender } = renderHook(() => useAutocomplete());

        act(() => {
            result.current.handleChange(createChangeEvent('appl'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });
        act(() => {
            result.current.handleChange(createChangeEvent('apple'));
        });

        searchState.staleDebouncedQuery = null;
        searchState.isSearching = false;
        rerender();

        expect(mockPush).not.toHaveBeenCalled();
    });

    it('결착된 이동(effect 경로)의 패딩된 라벨도 navigate()와 같은 규칙으로 정규화된다', () => {
        // 항목 선택 없이 Enter → requestSubmit → 결착 후 effect가 이동을 쏘는
        // 경로다. 표시 이름에 앞뒤 공백이 섞여 있어도(데이터 소스 결함 흉내)
        // 최근 검색·onSelect에는 트림된 라벨이 남아야 한다.
        searchState.resultsOverride = [
            { symbol: 'AAPL', name: 'Apple Inc.', koreanName: '  애플  ' },
        ];
        const onSelect = vi.fn();
        const { result } = renderHook(() => useAutocomplete({ onSelect }));

        act(() => {
            result.current.handleChange(createChangeEvent('aapl'));
        });
        act(() => {
            result.current.handleKeyDown(createKeyEvent('Enter'));
        });

        expect(onSelect).toHaveBeenCalledWith({
            symbol: 'AAPL',
            label: '애플',
        });
        expect(mockPush).toHaveBeenCalledWith('/AAPL');
    });

    describe('combobox 키보드·포커스 모델', () => {
        function renderOpen() {
            const hook = renderHook(() => useAutocomplete());
            act(() => {
                hook.result.current.handleChange(createChangeEvent('A'));
            });
            return hook;
        }

        // 핸들러가 읽는 필드만 채운 최소 이벤트다. 나머지 필드는 읽히지 않으므로 캐스트로 타입만 맞춘다.
        function blurEvent(
            relatedTarget: Node | null
        ): FocusEvent<HTMLInputElement> {
            return { relatedTarget } as unknown as FocusEvent<HTMLInputElement>;
        }

        it('Escape로 닫은 뒤 ArrowDown은 목록을 다시 연다', () => {
            const { result } = renderOpen();
            act(() => {
                result.current.handleKeyDown(createKeyEvent('Escape'));
            });
            act(() => {
                result.current.handleKeyDown(createKeyEvent('ArrowDown'));
            });

            expect(result.current.isOpen).toBe(true);
            expect(result.current.selectedIndex).toBe(0);
        });

        it('Escape는 활성 옵션을 해제한다', () => {
            const { result } = renderOpen();
            act(() => {
                result.current.handleKeyDown(createKeyEvent('ArrowDown'));
            });
            act(() => {
                result.current.handleKeyDown(createKeyEvent('Escape'));
            });

            expect(result.current.selectedIndex).toBe(-1);
        });

        it('Home은 활성 옵션을 해제하고 캐럿 이동(기본 동작)은 막지 않는다', () => {
            const { result } = renderOpen();
            act(() => {
                result.current.handleKeyDown(createKeyEvent('ArrowDown'));
            });
            const home = createKeyEvent('Home');
            act(() => {
                result.current.handleKeyDown(home);
            });

            expect(result.current.selectedIndex).toBe(-1);
            expect(home.preventDefault).not.toHaveBeenCalled();
        });

        it('Home으로 옵션을 해제한 뒤의 Enter는 그 옵션으로 이동하지 않고 검색 키로 처리된다', () => {
            searchState.resultsOverride = [
                { symbol: 'AMZN', name: 'Amazon.com Inc.' },
                { symbol: 'A', name: 'Agilent' },
            ];
            const { result } = renderOpen();
            act(() => {
                result.current.handleKeyDown(createKeyEvent('ArrowDown'));
            });
            act(() => {
                result.current.handleKeyDown(createKeyEvent('End'));
            });
            act(() => {
                result.current.handleKeyDown(createKeyEvent('Enter'));
            });

            // 친 문자열과 정확히 같은 심볼(`A`)이 검색 키의 목적지다 — 활성이던 AMZN이 아니다.
            expect(mockPush).toHaveBeenCalledWith('/A');
        });

        it('포커스가 드롭다운 밖으로 나가면(Tab) 닫는다', () => {
            const { result } = renderOpen();
            act(() => {
                result.current.handleBlur(blurEvent(document.body));
            });

            expect(result.current.isOpen).toBe(false);
        });

        it('포커스가 드롭다운 안으로 옮겨 가면 닫지 않는다', () => {
            const { result } = renderOpen();
            const dropdown = document.createElement('div');
            const option = document.createElement('button');
            dropdown.append(option);
            result.current.dropdownRef.current = dropdown;
            act(() => {
                result.current.handleBlur(blurEvent(option));
            });

            expect(result.current.isOpen).toBe(true);
        });

        it('드롭다운 안에 있던 포커스가 드롭다운과 입력 밖으로 나가면 닫는다', () => {
            const { result } = renderOpen();
            act(() => {
                result.current.handleDropdownBlur(blurEvent(document.body));
            });

            expect(result.current.isOpen).toBe(false);
        });

        it('드롭다운 안에서 입력으로 되돌아가면 닫지 않는다', () => {
            const { result } = renderOpen();
            const input = document.createElement('input');
            result.current.inputRef.current = input;
            act(() => {
                result.current.handleDropdownBlur(blurEvent(input));
            });

            expect(result.current.isOpen).toBe(true);
        });

        it('바깥 클릭으로 닫으면 활성 옵션도 해제한다', () => {
            const { result } = renderOpen();
            act(() => {
                result.current.handleKeyDown(createKeyEvent('ArrowDown'));
            });
            const onOutside = vi.mocked(useOnClickOutside).mock.lastCall?.[1];
            act(() => {
                onOutside?.(new PointerEvent('pointerdown'));
            });

            expect(result.current.isOpen).toBe(false);
            expect(result.current.selectedIndex).toBe(-1);
        });
    });
});
