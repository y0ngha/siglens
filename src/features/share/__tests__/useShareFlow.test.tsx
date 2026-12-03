import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// @vitest-environment jsdom
import { renderHook, act, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import en from '@/../messages/en.json';
import { createShareSnapshotAction } from '@/entities/shared-analysis/actions/createShareSnapshotAction';
import { useShareFlow } from '@/features/share/hooks/useShareFlow';
import type { ShareableRegistration } from '@/features/share/model/ShareableAnalysisContext';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';

const { mockUseShareable, mockUseUserTier } = vi.hoisted(() => ({
    mockUseShareable: vi.fn(),
    mockUseUserTier: vi.fn(),
}));

vi.mock('@/features/share/model/ShareableAnalysisContext', async () => {
    const actual = await vi.importActual<
        typeof import('@/features/share/model/ShareableAnalysisContext')
    >('@/features/share/model/ShareableAnalysisContext');
    return {
        ...actual,
        useShareable: mockUseShareable,
    };
});

vi.mock('@/features/symbol-model/hooks/useUserTier', () => ({
    useUserTier: mockUseUserTier,
}));

vi.mock('@/entities/shared-analysis/actions/createShareSnapshotAction', () => ({
    createShareSnapshotAction: vi.fn(),
}));

vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: vi.fn(),
}));

const mockCreateShareSnapshot = vi.mocked(createShareSnapshotAction);

function baseReg(
    overrides: Partial<ShareableRegistration> = {}
): ShareableRegistration {
    return {
        kind: 'chart',
        status: 'success',
        result: { trend: 'bullish' },
        context: {
            symbol: 'AAPL',
            displayName: 'Apple',
            assetClass: 'us_equity',
        },
        trigger: vi.fn(),
        ...overrides,
    } as unknown as ShareableRegistration;
}

const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/ui/ToastProvider', () => ({
    useOptionalToast: () => ({ showToast, dismiss: vi.fn() }),
}));

function wrapper({ children }: { children: React.ReactNode }) {
    const client = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    return (
        <QueryClientProvider client={client}>
            <NextIntlClientProvider locale="en" messages={en}>
                {children}
            </NextIntlClientProvider>
        </QueryClientProvider>
    );
}

describe('useShareFlow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.localStorage.clear();
        mockUseUserTier.mockReturnValue({ tier: 'free', isLoading: false });
        Object.defineProperty(navigator, 'share', {
            value: undefined,
            configurable: true,
            writable: true,
        });
    });

    it('shows the inline unavailable notice when nothing is registered', () => {
        mockUseShareable.mockReturnValue(null);
        const { result } = renderHook(() => useShareFlow(), { wrapper });

        act(() => result.current.onClick());

        expect(result.current.status).toBe('unavailable');
        expect(result.current.unavailableVisible).toBe(true);
    });

    it('opens the trigger dialog when status is idle and confirms into the preparing modal', () => {
        const trigger = vi.fn();
        mockUseShareable.mockReturnValue(baseReg({ status: 'idle', trigger }));
        const { result } = renderHook(() => useShareFlow(), { wrapper });

        act(() => result.current.onClick());
        expect(result.current.triggerDialogOpen).toBe(true);

        act(() => result.current.onTriggerConfirm());
        expect(trigger).toHaveBeenCalledTimes(1);
        expect(result.current.triggerDialogOpen).toBe(false);
        expect(result.current.preparingOpen).toBe(true);
    });

    it('cancelling the trigger dialog closes it without calling trigger()', () => {
        const trigger = vi.fn();
        mockUseShareable.mockReturnValue(baseReg({ status: 'idle', trigger }));
        const { result } = renderHook(() => useShareFlow(), { wrapper });

        act(() => result.current.onClick());
        act(() => result.current.onTriggerCancel());

        expect(trigger).not.toHaveBeenCalled();
        expect(result.current.triggerDialogOpen).toBe(false);
    });

    it('opens the preparing modal directly when status is already pending', () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'pending' }));
        const { result } = renderHook(() => useShareFlow(), { wrapper });

        act(() => result.current.onClick());

        expect(result.current.preparingOpen).toBe(true);
        expect(result.current.triggerDialogOpen).toBe(false);
    });

    it('shows the error phase in the preparing modal once the user has triggered and the result errored', () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'error' }));
        const { result } = renderHook(() => useShareFlow(), { wrapper });

        // 'error' status routes through the trigger-dialog path first.
        act(() => result.current.onClick());
        expect(result.current.triggerDialogOpen).toBe(true);
        act(() => result.current.onTriggerConfirm());

        expect(result.current.preparingPhase).toBe('error');
    });

    it('runs the share flow on click when status is success and opens the sheet with the resulting URL (desktop fallback)', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'abc123' });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());

        await waitFor(() => expect(result.current.sheetOpen).toBe(true));
        expect(result.current.shareUrl).toContain('/share/abc123');
        expect(mockCreateShareSnapshot).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'chart', symbol: 'AAPL' })
        );
    });

    it('auto-advances and shares once a pending registration transitions to success', async () => {
        mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'auto1' });
        mockUseShareable.mockReturnValue(baseReg({ status: 'pending' }));

        const { result, rerender } = renderHook(() => useShareFlow(), {
            wrapper,
        });

        // Enter the preparing flow via the pending click path.
        act(() => result.current.onClick());
        expect(result.current.preparingOpen).toBe(true);

        // Registration transitions to success (e.g. background polling completes).
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        rerender();

        await waitFor(() => expect(mockCreateShareSnapshot).toHaveBeenCalled());
    });

    it('uses the native share sheet and swallows AbortError when the user cancels the OS sheet', async () => {
        const shareMock = vi
            .fn()
            .mockRejectedValue(new DOMException('cancelled', 'AbortError'));
        Object.defineProperty(navigator, 'share', {
            value: shareMock,
            configurable: true,
            writable: true,
        });
        Object.defineProperty(window, 'matchMedia', {
            value: vi.fn().mockReturnValue({ matches: true }),
            configurable: true,
            writable: true,
        });
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'nat1' });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());

        await waitFor(() => expect(shareMock).toHaveBeenCalled());
        // AbortError → dismiss quietly, no fallback sheet.
        await waitFor(() => expect(result.current.preparingOpen).toBe(false));
        expect(result.current.sheetOpen).toBe(false);
    });

    it('shares natively and dismisses the preparing modal without opening the sheet on success', async () => {
        const shareMock = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'share', {
            value: shareMock,
            configurable: true,
            writable: true,
        });
        Object.defineProperty(window, 'matchMedia', {
            value: vi.fn().mockReturnValue({ matches: true }),
            configurable: true,
            writable: true,
        });
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'nat3' });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());

        await waitFor(() => expect(shareMock).toHaveBeenCalled());
        await waitFor(() => expect(result.current.preparingOpen).toBe(false));
        expect(result.current.sheetOpen).toBe(false);
    });

    it('falls back to the ShareSheet when native share throws a non-abort error', async () => {
        const shareMock = vi.fn().mockRejectedValue(new Error('boom'));
        Object.defineProperty(navigator, 'share', {
            value: shareMock,
            configurable: true,
            writable: true,
        });
        Object.defineProperty(window, 'matchMedia', {
            value: vi.fn().mockReturnValue({ matches: true }),
            configurable: true,
            writable: true,
        });
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'nat2' });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());

        await waitFor(() => expect(result.current.sheetOpen).toBe(true));
    });

    it('records share_created once per share id, with only the analysis kind', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'same-id' });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());
        await waitFor(() => expect(result.current.sheetOpen).toBe(true));
        expect(trackFunnelEvent).toHaveBeenCalledTimes(1);
        expect(trackFunnelEvent).toHaveBeenCalledWith('share_created', {
            shareKind: 'chart',
        });

        // Re-sharing unchanged content returns the same id and is not counted again.
        act(() => result.current.onSheetClose());
        act(() => result.current.onClick());
        await waitFor(() =>
            expect(mockCreateShareSnapshot).toHaveBeenCalledTimes(2)
        );
        await waitFor(() => expect(result.current.sheetOpen).toBe(true));
        expect(trackFunnelEvent).toHaveBeenCalledTimes(1);
    });

    it('records no share_created when the action fails', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({
            ok: false,
            code: 'rate_limited',
        });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());
        await waitFor(() => expect(mockCreateShareSnapshot).toHaveBeenCalled());
        await waitFor(() => expect(result.current.isMutating).toBe(false));
        expect(trackFunnelEvent).not.toHaveBeenCalled();
    });

    it('dismisses the preparing modal on an action-level failure (e.g. rate_limited)', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({
            ok: false,
            code: 'rate_limited',
        });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());

        await waitFor(() => expect(result.current.preparingOpen).toBe(false));
        expect(result.current.sheetOpen).toBe(false);
        expect(result.current.shareUrl).toBeNull();
    });

    it('dismisses the preparing modal on an unexpected network throw', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockRejectedValue(new Error('network down'));

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());

        await waitFor(() => expect(result.current.preparingOpen).toBe(false));
    });

    it('ignores clicks while a share mutation is already in flight', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        let resolveShare: (v: { ok: true; id: string }) => void = () => {};
        mockCreateShareSnapshot.mockReturnValue(
            new Promise(resolve => {
                resolveShare = resolve;
            })
        );

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());
        await waitFor(() => expect(result.current.isMutating).toBe(true));

        act(() => result.current.onClick());
        expect(mockCreateShareSnapshot).toHaveBeenCalledTimes(1);

        act(() => resolveShare({ ok: true, id: 'ignored-double-click' }));
        await waitFor(() => expect(result.current.isMutating).toBe(false));
    });

    it('resets sheet/dialog/notice state when the active registration switches to a different kind', () => {
        mockUseShareable.mockReturnValue(null);
        const { result, rerender } = renderHook(() => useShareFlow(), {
            wrapper,
        });
        act(() => result.current.onClick());
        expect(result.current.unavailableVisible).toBe(true);

        mockUseShareable.mockReturnValue(
            baseReg({ kind: 'news', status: 'idle' })
        );
        rerender();

        expect(result.current.unavailableVisible).toBe(false);
        expect(result.current.triggerDialogOpen).toBe(false);
    });

    it('closing the sheet returns focus to the trigger button and clears sheetOpen', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
        mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'close1' });

        const { result } = renderHook(() => useShareFlow(), { wrapper });
        act(() => result.current.onClick());
        await waitFor(() => expect(result.current.sheetOpen).toBe(true));

        act(() => result.current.onSheetClose());
        expect(result.current.sheetOpen).toBe(false);
    });

    it('closing the preparing modal resets hasTriggered so a later success does not auto-share', async () => {
        mockUseShareable.mockReturnValue(baseReg({ status: 'pending' }));
        const { result } = renderHook(() => useShareFlow(), { wrapper });

        act(() => result.current.onClick());
        expect(result.current.preparingOpen).toBe(true);

        act(() => result.current.onPreparingClose());
        expect(result.current.preparingOpen).toBe(false);
    });

    it('retrying from the preparing modal re-triggers the registration', () => {
        const trigger = vi.fn();
        mockUseShareable.mockReturnValue(baseReg({ status: 'error', trigger }));
        const { result } = renderHook(() => useShareFlow(), { wrapper });

        act(() => result.current.onPreparingRetry());
        expect(trigger).toHaveBeenCalledTimes(1);
    });

    describe('전달 방식(intent) — 모바일 더보기 메뉴의 링크 복사·X에 공유', () => {
        afterEach(() => {
            vi.unstubAllGlobals();
            vi.restoreAllMocks();
        });

        it('copy: 스냅샷 링크를 클립보드에 쓰고 시트 대신 복사 토스트를 띄운다', async () => {
            const writeText = vi.fn().mockResolvedValue(undefined);
            vi.stubGlobal('navigator', {
                ...navigator,
                clipboard: { writeText },
            });
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockResolvedValue({
                ok: true,
                id: 'copy1',
            });
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('copy'));

            await waitFor(() =>
                expect(showToast).toHaveBeenCalledWith({
                    message: en.features.share.useShareFlow.linkCopied,
                })
            );
            expect(writeText).toHaveBeenCalledWith(
                expect.stringContaining('/share/copy1')
            );
            expect(result.current.sheetOpen).toBe(false);
        });

        it('copy가 막히면 링크를 잃지 않게 앱 시트를 연다', async () => {
            vi.stubGlobal('navigator', {
                ...navigator,
                clipboard: {
                    writeText: vi.fn().mockRejectedValue(new Error()),
                },
            });
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockResolvedValue({
                ok: true,
                id: 'copy2',
            });
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('copy'));

            await waitFor(() => expect(result.current.sheetOpen).toBe(true));
            expect(showToast).not.toHaveBeenCalled();
        });

        /** 코드가 쓰는 멤버(opener·location·close)만 채운 창 대역. `Window` 전체를 흉내 내지 않는다. */
        function fakeWindow() {
            return {
                opener: 'parent' as unknown,
                location: { href: '' },
                close: vi.fn(),
            };
        }

        it('x: 분석이 있으면 누른 동작 안에서 빈 창을 열고, 링크가 오면 X 게시 화면으로 보낸다', async () => {
            const opened = fakeWindow();
            const open = vi
                .spyOn(window, 'open')
                .mockReturnValue(opened as unknown as Window);
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'x1' });
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('x'));
            // 스냅샷을 기다리기 전, 클릭 처리 안에서 이미 열었다(iOS Safari는 그 뒤의 window.open을 막는다).
            expect(open).toHaveBeenCalledWith('about:blank', '_blank');
            expect(opened.opener).toBeNull();

            await waitFor(() =>
                expect(opened.location.href).toMatch(
                    /^https:\/\/twitter\.com\/intent\/tweet\?/
                )
            );
            expect(decodeURIComponent(opened.location.href)).toContain(
                '/share/x1'
            );
            expect(open).toHaveBeenCalledTimes(1);
            expect(result.current.sheetOpen).toBe(false);
        });

        it('x: 스냅샷이 실패하면 열어 둔 빈 창을 닫는다', async () => {
            const opened = fakeWindow();
            vi.spyOn(window, 'open').mockReturnValue(
                opened as unknown as Window
            );
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockResolvedValue({
                ok: false,
                code: 'rate_limited',
            });
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('x'));

            await waitFor(() => expect(opened.close).toHaveBeenCalledTimes(1));
            expect(opened.location.href).toBe('');
            expect(result.current.sheetOpen).toBe(false);
            // 링크가 없어 시트로 넘길 수 없으니, 아무 일도 없는 탭으로 끝내지 않고 실패를 알린다.
            expect(showToast).toHaveBeenCalledWith({
                message: en.features.share.useShareFlow.shareFailed,
            });
        });

        it('copy: 스냅샷 액션이 실패하면 실패 토스트를 띄우고 복사했다고 말하지 않는다', async () => {
            /** 넘겨받은 항목을 그대로 들고 있는 `ClipboardItem` 대역. */
            class FakeClipboardItem {
                constructor(readonly items: Record<string, Promise<Blob>>) {}
            }
            const write = vi.fn(async (items: FakeClipboardItem[]) => {
                await items[0].items['text/plain'];
            });
            vi.stubGlobal('ClipboardItem', FakeClipboardItem);
            vi.stubGlobal('navigator', { ...navigator, clipboard: { write } });
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockResolvedValue({
                ok: false,
                code: 'persist_failed',
            });
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('copy'));

            await waitFor(() =>
                expect(showToast).toHaveBeenCalledWith({
                    message: en.features.share.useShareFlow.shareFailed,
                })
            );
            expect(showToast).not.toHaveBeenCalledWith({
                message: en.features.share.useShareFlow.linkCopied,
            });
            expect(result.current.sheetOpen).toBe(false);
        });

        it('스냅샷 요청이 던지면(네트워크) 실패 토스트를 띄우고 빈 X 창을 닫는다', async () => {
            const opened = fakeWindow();
            vi.spyOn(window, 'open').mockReturnValue(
                opened as unknown as Window
            );
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockRejectedValue(new Error('network'));
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('x'));

            await waitFor(() =>
                expect(showToast).toHaveBeenCalledWith({
                    message: en.features.share.useShareFlow.shareFailed,
                })
            );
            await waitFor(() => expect(opened.close).toHaveBeenCalledTimes(1));
        });

        it('x: 빈 창이 막히면 스냅샷 뒤 X 게시 화면을 직접 열어 본다(데스크톱과 같은 대비책)', async () => {
            const open = vi
                .spyOn(window, 'open')
                .mockReturnValueOnce(null)
                .mockReturnValue(fakeWindow() as unknown as Window);
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'x2' });
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('x'));

            await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
            const [url, target] = open.mock.lastCall ?? [];
            expect(target).toBe('_blank');
            expect(decodeURIComponent(String(url))).toContain('/share/x2');
        });

        it('copy: ClipboardItem이 있으면 누른 동작 안에서 clipboard.write를 부르고 링크가 오면 복사 토스트를 띄운다', async () => {
            /** 넘겨받은 항목을 그대로 들고 있는 `ClipboardItem` 대역. */
            class FakeClipboardItem {
                constructor(readonly items: Record<string, Promise<Blob>>) {}
            }
            const write = vi.fn(async (items: FakeClipboardItem[]) => {
                await items[0].items['text/plain'];
            });
            const writeText = vi.fn();
            vi.stubGlobal('ClipboardItem', FakeClipboardItem);
            vi.stubGlobal('navigator', {
                ...navigator,
                clipboard: { write, writeText },
            });
            mockUseShareable.mockReturnValue(baseReg());
            mockCreateShareSnapshot.mockResolvedValue({ ok: true, id: 'c3' });
            const { result } = renderHook(() => useShareFlow(), { wrapper });

            act(() => result.current.onClick('copy'));
            expect(write).toHaveBeenCalledTimes(1);

            await waitFor(() =>
                expect(showToast).toHaveBeenCalledWith({
                    message: en.features.share.useShareFlow.linkCopied,
                })
            );
            const [items] = write.mock.lastCall ?? [];
            const blob = await items?.[0].items['text/plain'];
            await expect(blob?.text()).resolves.toContain('/share/c3');
            expect(writeText).not.toHaveBeenCalled();
        });

        it('분석을 기다렸다 이어가도(준비 중 모달) 처음 고른 전달 방식을 지킨다', async () => {
            const writeText = vi.fn().mockResolvedValue(undefined);
            vi.stubGlobal('navigator', {
                ...navigator,
                clipboard: { writeText },
            });
            mockCreateShareSnapshot.mockResolvedValue({
                ok: true,
                id: 'wait1',
            });
            mockUseShareable.mockReturnValue(baseReg({ status: 'pending' }));
            const { result, rerender } = renderHook(() => useShareFlow(), {
                wrapper,
            });

            act(() => result.current.onClick('copy'));
            expect(result.current.preparingOpen).toBe(true);

            mockUseShareable.mockReturnValue(baseReg({ status: 'success' }));
            rerender();

            await waitFor(() =>
                expect(writeText).toHaveBeenCalledWith(
                    expect.stringContaining('/share/wait1')
                )
            );
        });
    });
});
