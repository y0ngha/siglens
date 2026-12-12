// @vitest-environment jsdom
import {
    act,
    render,
    renderHook,
    screen,
    waitFor,
    fireEvent,
} from '@testing-library/react';
import type { NoticeRecord } from '@/entities/notice/model/types';
import { useBodyScrollLock } from '@/shared/hooks/useBodyScrollLock';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MODULE_LOAD_TIMEOUT_MS } from '@/shared/test-utils/testTimeouts';
import { NoticePopup } from '@/widgets/notice-popup/ui/NoticePopup';
import { DISMISSED_NOTICES_STORAGE_KEY } from '../utils/noticeStorage';
import { stubNoticesFetch } from './noticesFetchStub';

const { mockPathname } = vi.hoisted(() => ({
    mockPathname: vi.fn(() => '/'),
}));
vi.mock('next/navigation', () => ({ usePathname: mockPathname }));

let mockedAction: ReturnType<typeof stubNoticesFetch>;

function notice(overrides: Partial<NoticeRecord> = {}): NoticeRecord {
    return {
        id: 'n1',
        title: '긴급 점검 안내',
        body: '**오늘 23시** 점검 예정입니다.',
        linkUrl: null,
        linkLabel: null,
        pathPattern: null,
        createdAt: new Date(2026, 5, 3),
        ...overrides,
    };
}

/**
 * 본문 렌더러(`MarkdownText`)는 지연 청크다. 첫 공지를 그리는 케이스가 무거운 모듈
 * 그래프 적재와 lazy 경계의 첫 서스펜드를 함께 치르면, 병렬 부하에서 기본 대기
 * 시간(`findBy*` 1초, 테스트 5초)을 넘긴다. 공지 한 건을 팝업 전체 경로로 한 번 미리
 * 그려 두면(lazy 래퍼 해소, 마크다운 파이프라인·훅 첫 실행 포함) 이후 케이스는
 * 서스펜드 없이 곧바로 그린다(래퍼는 모듈 스코프라 파일 안에서 유지된다).
 */
beforeAll(async () => {
    stubNoticesFetch().mockResolvedValue([notice()]);
    const { unmount } = render(<NoticePopup />);
    await screen.findByText('오늘 23시', undefined, {
        timeout: MODULE_LOAD_TIMEOUT_MS,
    });
    unmount();
    vi.unstubAllGlobals();
}, MODULE_LOAD_TIMEOUT_MS);

describe('NoticePopup', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        mockPathname.mockReturnValue('/');
        mockedAction = stubNoticesFetch();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('활성 공지가 없으면 아무것도 렌더하지 않는다', async () => {
        mockedAction.mockResolvedValue([]);
        const { container } = render(<NoticePopup />);
        // 큐는 fetch 응답을 받은 뒤 렌더 중에 걸러진다 — 호출이 일어난 뒤에도
        // 비어 있는지를 함께 기다린다.
        await waitFor(() => {
            expect(mockedAction).toHaveBeenCalledTimes(1);
            expect(container).toBeEmptyDOMElement();
        });
    });

    it('공지의 제목·본문(마크다운)·작성일을 렌더한다', async () => {
        mockedAction.mockResolvedValue([notice()]);
        render(<NoticePopup />);
        expect(await screen.findByText('긴급 점검 안내')).toBeInTheDocument();
        // 본문은 lazy 청크인 `MarkdownText`가 그린다(공지가 있을 때만 내려받는다) —
        // 래퍼 해소 순서에 기대지 않도록 비동기 조회로 기다린다.
        expect(await screen.findByText('오늘 23시')).toBeInTheDocument();
        expect(screen.getByText('2026.06.03 작성')).toBeInTheDocument();
    });

    it('푸터 버튼은 스크롤 본문(overflow-y-auto) 밖에 위치한다 — 긴 본문에도 버튼 고정', async () => {
        mockedAction.mockResolvedValue([notice()]);
        render(<NoticePopup />);
        await screen.findByText('긴급 점검 안내');
        // CSS 클래스가 아니라 data-testid로 조회한다: 스크롤 구현(overflow-y-auto 클래스)을
        // 바꿔도 이 구조 불변식 검증이 무음으로 깨지지 않도록.
        const scroller = screen.getByTestId('notice-body-scroller');
        // 푸터가 스크롤 영역의 자손이 되면(=footer가 스크롤 안으로 들어가면) 긴 본문에서
        // 버튼이 화면 밖으로 밀리는 원래 버그가 재발한다. 항상 스크롤 밖(sibling)이어야 한다.
        // (overflow의 실제 시각 동작/높이는 jsdom이 측정 못 하므로 여기서는 회귀를 잡는 구조
        //  불변식만 단언한다. 모달이 뷰포트를 넘지 않고 본문만 스크롤되며 푸터가 뷰포트에 남는
        //  실제 동작은 e2e/specs/notice-popup.spec.ts "긴 본문 오버플로우" 케이스에서 검증한다.)
        expect(
            scroller.contains(
                screen.getByRole('button', {
                    name: koMessage('widgets.notice-popup.NoticePopup.e83def'),
                })
            )
        ).toBe(false);
        expect(
            scroller.contains(screen.getByRole('button', { name: '닫기' }))
        ).toBe(false);
        // 모달 content는 뷰포트 초과를 막는 max-h 제약을 가진다. 적용 값은 max-h-[85dvh]로
        // 고정(deterministic)이므로 정확히 단언한다(max-h-* 아무거나 통과하는 것을 방지).
        expect(screen.getByRole('dialog').className).toContain('max-h-[85dvh]');
    });

    it('스크롤 본문은 키보드 포커스 가능하다 — 링크 없는 본문도 방향키로 스크롤(WCAG 2.1.1)', async () => {
        mockedAction.mockResolvedValue([notice()]);
        render(<NoticePopup />);
        await screen.findByText('긴급 점검 안내');
        const scroller = screen.getByTestId('notice-body-scroller');
        // 본문에 포커스 가능한 자손(링크)이 없을 때도 키보드 사용자가 스크롤 영역에 진입해
        // 방향키/PageUp·Down으로 스크롤할 수 있어야 한다.
        expect(scroller).toHaveAttribute('tabindex', '0');
        expect(scroller).toHaveAttribute('role', 'region');
        expect(scroller).toHaveAccessibleName(
            koMessage('widgets.notice-popup.NoticePopup.ca2829')
        );
    });

    it('linkUrl이 있으면 링크를 렌더하고, label이 없으면 url을 표시한다', async () => {
        mockedAction.mockResolvedValue([
            notice({ linkUrl: 'https://siglens.io/blog', linkLabel: null }),
        ]);
        render(<NoticePopup />);
        const link = await screen.findByRole('link');
        expect(link).toHaveAttribute('href', 'https://siglens.io/blog');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        expect(link).toHaveTextContent('https://siglens.io/blog');
    });

    it('linkLabel이 있으면 라벨을 표시한다', async () => {
        mockedAction.mockResolvedValue([
            notice({ linkUrl: 'https://x.io', linkLabel: '자세히 보기' }),
        ]);
        render(<NoticePopup />);
        expect(await screen.findByText('자세히 보기')).toBeInTheDocument();
    });

    it('현재 경로와 매칭되지 않는 공지는 표시하지 않는다', async () => {
        mockedAction.mockResolvedValue([notice({ pathPattern: '/market' })]);
        const { container } = render(<NoticePopup />);
        await waitFor(() => {
            expect(mockedAction).toHaveBeenCalledTimes(1);
            expect(container).toBeEmptyDOMElement();
        });
    });

    it('이미 dismiss된 공지는 표시하지 않는다', async () => {
        localStorage.setItem(
            DISMISSED_NOTICES_STORAGE_KEY,
            JSON.stringify(['n1'])
        );
        mockedAction.mockResolvedValue([notice({ id: 'n1' })]);
        const { container } = render(<NoticePopup />);
        await waitFor(() => {
            expect(mockedAction).toHaveBeenCalledTimes(1);
            expect(container).toBeEmptyDOMElement();
        });
    });

    it('"닫기"는 임시 닫기 — localStorage에 저장하지 않고 다음 공지로 넘어간다', async () => {
        mockedAction.mockResolvedValue([
            notice({ id: 'n1', title: '첫 번째' }),
            notice({ id: 'n2', title: '두 번째' }),
        ]);
        render(<NoticePopup />);
        expect(await screen.findByText('첫 번째')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '닫기' }));
        expect(await screen.findByText('두 번째')).toBeInTheDocument();
        expect(localStorage.getItem(DISMISSED_NOTICES_STORAGE_KEY)).toBeNull();
    });

    it('사이트 안 링크로 이동하면 그 공지를 본 것으로 처리해 다음 페이지에서 다시 띄우지 않는다', async () => {
        mockedAction.mockResolvedValue([
            notice({
                id: 'n1',
                title: '첫 번째',
                linkUrl: '/market',
                linkLabel: '시장 보기',
            }),
            notice({ id: 'n2', title: '두 번째' }),
        ]);
        render(<NoticePopup />);
        const link = await screen.findByRole('link', { name: '시장 보기' });
        link.addEventListener('click', e => e.preventDefault());
        fireEvent.click(link);
        expect(await screen.findByText('두 번째')).toBeInTheDocument();
        expect(screen.queryByText('첫 번째')).toBeNull();
        expect(localStorage.getItem(DISMISSED_NOTICES_STORAGE_KEY)).toBeNull();
    });

    it('"다시 보지 않기"는 해당 ID를 localStorage에 저장하고 다음 공지로 넘어간다', async () => {
        mockedAction.mockResolvedValue([
            notice({ id: 'n1', title: '첫 번째' }),
            notice({ id: 'n2', title: '두 번째' }),
        ]);
        render(<NoticePopup />);
        expect(await screen.findByText('첫 번째')).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.notice-popup.NoticePopup.e83def'),
            })
        );
        expect(await screen.findByText('두 번째')).toBeInTheDocument();
        expect(
            JSON.parse(
                localStorage.getItem(DISMISSED_NOTICES_STORAGE_KEY) ?? '[]'
            )
        ).toEqual({ v: 1, ids: ['n1'] });
    });

    it('마지막 공지를 닫으면 모달이 사라진다', async () => {
        mockedAction.mockResolvedValue([notice({ id: 'n1' })]);
        render(<NoticePopup />);
        await screen.findByRole('dialog');
        fireEvent.click(screen.getByRole('button', { name: '닫기' }));
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        );
    });

    it('본문에서 누르고 배경에서 떼면 닫지 않고, 배경을 누르고 떼면 다음 공지로 넘어간다', async () => {
        mockedAction.mockResolvedValue([
            notice({ id: 'n1', title: '첫 번째' }),
            notice({ id: 'n2', title: '두 번째' }),
        ]);
        render(<NoticePopup />);
        const title = await screen.findByText('첫 번째');
        const backdrop = screen.getByTestId('notice-modal-backdrop');
        // 누른 곳과 뗀 곳이 다르면 브라우저는 공통 조상(배경)에 click을 보낸다(포인터 click이라 detail 1).
        fireEvent.pointerDown(title);
        fireEvent.click(backdrop, { detail: 1 });
        expect(screen.getByText('첫 번째')).toBeInTheDocument();
        fireEvent.pointerDown(backdrop);
        fireEvent.click(backdrop, { detail: 1 });
        expect(await screen.findByText('두 번째')).toBeInTheDocument();
    });

    it('action이 reject해도 throw하지 않고 모달을 띄우지 않는다', async () => {
        mockedAction.mockRejectedValue(new Error('network'));
        const { container } = render(<NoticePopup />);
        // reject 시에는 받아 둔 공지가 없으므로 큐도 빈 채로 남는다.
        await waitFor(() => {
            expect(mockedAction).toHaveBeenCalledTimes(1);
            expect(container).toBeEmptyDOMElement();
        });
    });

    it('Esc로 닫으면 다음 공지로 넘어간다', async () => {
        mockedAction.mockResolvedValue([
            notice({ id: 'n1', title: '첫 번째' }),
            notice({ id: 'n2', title: '두 번째' }),
        ]);
        render(<NoticePopup />);
        expect(await screen.findByText('첫 번째')).toBeInTheDocument();
        // useEscapeKey의 keydown 리스너는 passive effect로 등록된다(버튼 클릭과 달리 직접
        // 핸들러가 아니다). CI(vmThreads + 부하)에서는 모달 렌더 직후 리스너 부착 전에 keyDown이
        // 발사되면 Esc가 유실돼 다음 공지로 넘어가지 않는다. dialog 포커스는 같은 effect 배치에서
        // 실행되므로, 포커스를 기다리면 리스너 부착이 보장된다 — 그 후 Esc를 발사한다.
        await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(await screen.findByText('두 번째')).toBeInTheDocument();
    });

    it('javascript: linkUrl은 링크를 렌더하지 않지만 모달·제목은 표시된다', async () => {
        mockedAction.mockResolvedValue([
            notice({ linkUrl: 'javascript:alert(1)', linkLabel: '클릭' }),
        ]);
        render(<NoticePopup />);
        expect(await screen.findByText('긴급 점검 안내')).toBeInTheDocument();
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('fetch 완료 전에 언마운트하면 요청을 취소한다', async () => {
        mockedAction.mockReturnValue(new Promise<NoticeRecord[]>(() => {}));
        const { unmount } = render(<NoticePopup />);
        await waitFor(() => expect(mockedAction).toHaveBeenCalledTimes(1));
        const fetchMock = vi.mocked(globalThis.fetch);
        expect(fetchMock).toHaveBeenCalledWith('/api/notices?locale=ko', {
            signal: expect.objectContaining({ aborted: false }),
        });
        unmount();
        // 같은 AbortSignal 객체라 언마운트 뒤에는 취소된 상태로 보인다.
        expect(fetchMock).toHaveBeenCalledWith('/api/notices?locale=ko', {
            signal: expect.objectContaining({ aborted: true }),
        });
    });

    it('링크 라벨이 빈 문자열이면 URL을 링크 이름으로 쓴다', async () => {
        mockedAction.mockResolvedValue([
            notice({ linkUrl: 'https://siglens.io/blank', linkLabel: '' }),
        ]);
        render(<NoticePopup />);
        expect(
            await screen.findByRole('link', {
                name: 'https://siglens.io/blank',
            })
        ).toBeInTheDocument();
    });

    it('같은 공지가 떠 있는 채 경로만 바뀌면 포커스를 다시 빼앗지 않는다', async () => {
        mockedAction.mockResolvedValue([notice({ pathPattern: null })]);
        const { rerender } = render(<NoticePopup />);
        await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
        const keepButton = screen.getByRole('button', {
            name: koMessage('widgets.notice-popup.NoticePopup.e83def'),
        });
        keepButton.focus();
        mockPathname.mockReturnValue('/market');
        rerender(<NoticePopup />);
        expect(screen.getByText('긴급 점검 안내')).toBeInTheDocument();
        expect(keepButton).toHaveFocus();
    });

    it('다음 공지로 넘어가면 다이얼로그에 포커스를 준다', async () => {
        mockedAction.mockResolvedValue([
            notice({ id: 'n1', title: '첫 번째' }),
            notice({ id: 'n2', title: '두 번째' }),
        ]);
        render(<NoticePopup />);
        await screen.findByText('첫 번째');
        fireEvent.click(screen.getByRole('button', { name: '닫기' }));
        await screen.findByText('두 번째');
        expect(screen.getByRole('dialog')).toHaveFocus();
    });

    it('"다시 보지 않기" 클릭 시 current가 있을 때만 dismissNotice를 호출한다', async () => {
        mockedAction.mockResolvedValue([notice({ id: 'dismiss-guard' })]);
        render(<NoticePopup />);
        await screen.findByRole('dialog');
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.notice-popup.NoticePopup.e83def'),
            })
        );
        await waitFor(() =>
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        );
        expect(
            JSON.parse(
                localStorage.getItem(DISMISSED_NOTICES_STORAGE_KEY) ?? '[]'
            )
        ).toEqual({ v: 1, ids: ['dismiss-guard'] });
    });
});

describe('NoticePopup — 로케일 접두사', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        mockedAction = stubNoticesFetch();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    /**
     * `notices.path_pattern`은 운영자가 넣는 접두사 없는 경로다. 컴포넌트가
     * `usePathname()`을 그대로 먹이면 비-ko 사용자에게 **경로 지정 공지가 전부
     * 사라진다** — 에러도 빈 화면도 없이 조용히 없어져 관측이 어렵다.
     */
    it.each(['/market', '/en/market', '/ja/market'])(
        '%s 에서 /market 패턴 공지가 보인다',
        async pathname => {
            mockPathname.mockReturnValue(pathname);
            mockedAction.mockResolvedValue([
                notice({ pathPattern: '/market' }),
            ]);
            render(<NoticePopup />);
            expect(
                await screen.findByText('긴급 점검 안내')
            ).toBeInTheDocument();
        }
    );

    it('패턴이 다르면 로케일과 무관하게 숨긴다', async () => {
        mockPathname.mockReturnValue('/en/news');
        mockedAction.mockResolvedValue([notice({ pathPattern: '/market' })]);
        const { container } = render(<NoticePopup />);
        await waitFor(() => {
            expect(mockedAction).toHaveBeenCalledTimes(1);
            expect(container).toBeEmptyDOMElement();
        });
    });
});

/**
 * 공지는 첫 입력 뒤에 뜨는데, 그 첫 입력이 전체화면 검색 오버레이를 여는 탭이기 쉽다. 그때 공지가
 * 뜨면 결과를 덮고 다이얼로그 포커스가 검색 입력의 포커스를 빼앗는다. 페이지 스크롤을 잠근
 * 표면(검색 오버레이·모바일 메뉴 드로어)이 열려 있는 동안은 새 공지를 미룬다.
 */
describe('NoticePopup — 페이지 스크롤을 잠근 표면이 열려 있을 때', () => {
    beforeEach(() => {
        localStorage.clear();
        mockPathname.mockReturnValue('/');
        mockedAction = stubNoticesFetch();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    /** fetch 응답과 JSON 파싱까지 끝나 큐가 채워질 시점을 지나도록 비운다. */
    async function settleNoticesFetch(): Promise<void> {
        await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
        await act(async () => {
            await vi.mocked(fetch).mock.results[0]?.value;
        });
    }

    it('표면이 열려 있는 동안 공지를 띄우지 않고, 닫히면 띄운다', async () => {
        mockedAction.mockResolvedValue([notice()]);
        const surface = renderHook(() => useBodyScrollLock());
        render(<NoticePopup />);
        await settleNoticesFetch();

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        surface.unmount();

        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        expect(screen.getByText('긴급 점검 안내')).toBeInTheDocument();
    });

    it('이미 떠 있는 공지는 뒤에 표면이 열려도 거두지 않는다', async () => {
        mockedAction.mockResolvedValue([notice()]);
        render(<NoticePopup />);
        await screen.findByRole('dialog');

        const surface = renderHook(() => useBodyScrollLock());

        expect(screen.getByRole('dialog')).toBeInTheDocument();
        surface.unmount();
    });

    it('떠 있던 공지를 닫은 뒤의 다음 공지는 표면이 닫힐 때까지 미룬다', async () => {
        mockedAction.mockResolvedValue([
            notice({ id: 'n1', title: '첫 번째' }),
            notice({ id: 'n2', title: '두 번째' }),
        ]);
        render(<NoticePopup />);
        await screen.findByText('첫 번째');
        const surface = renderHook(() => useBodyScrollLock());

        fireEvent.click(screen.getByRole('button', { name: '닫기' }));

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        surface.unmount();
        expect(await screen.findByText('두 번째')).toBeInTheDocument();
    });

    it('글자 입력칸에 포커스가 있는 동안 미루고, 포커스가 빠지면 띄운다', async () => {
        mockedAction.mockResolvedValue([notice()]);
        const input = document.createElement('input');
        document.body.appendChild(input);
        input.focus();
        render(<NoticePopup />);
        await settleNoticesFetch();

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        act(() => input.blur());

        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        input.remove();
    });

    it('체크박스 같은 비입력 컨트롤의 포커스는 기다리지 않는다', async () => {
        mockedAction.mockResolvedValue([notice()]);
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        document.body.appendChild(checkbox);
        checkbox.focus();
        render(<NoticePopup />);

        expect(await screen.findByRole('dialog')).toBeInTheDocument();
        checkbox.remove();
    });

    it('다른 모달 대화상자가 열려 있는 동안 미루고, 닫히면 띄운다', async () => {
        mockedAction.mockResolvedValue([notice()]);
        const other = document.createElement('div');
        other.setAttribute('role', 'dialog');
        other.setAttribute('aria-modal', 'true');
        document.body.appendChild(other);
        render(<NoticePopup />);
        await settleNoticesFetch();

        expect(screen.queryByText('긴급 점검 안내')).not.toBeInTheDocument();

        act(() => other.remove());

        expect(await screen.findByText('긴급 점검 안내')).toBeInTheDocument();
    });
});
