import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { ChatSymbolChanges } from '@/entities/chat-conversation/types';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { useChangesSinceLastAnalysis } from '@/widgets/analysis/hooks/useChangesSinceLastAnalysis';

const fetchChanges = vi.fn();
const humanInteracted = vi.fn<() => boolean>();

vi.mock('@/widgets/analysis/utils/fetchChangesSinceLastAnalysis', () => ({
    fetchChangesSinceLastAnalysis: (...args: unknown[]) =>
        fetchChanges(...args),
}));
vi.mock('@/shared/hooks/useHumanInteracted', () => ({
    useHumanInteracted: () => humanInteracted(),
}));
// 서버 액션 경로로 되돌아가지 않았음을 가른다 — 이 모듈이 불리면 실패한다.
vi.mock('@/entities/chat-conversation/server/peekChangesSinceForCaller', () => {
    throw new Error('the hook must not reach server code');
});

const CHANGES = {
    status: 'changes',
    symbol: 'AAPL',
    items: [{ kind: 'trend' }],
} as unknown as ChatSymbolChanges;
const ANALYZED_AT = '2026-12-18T15:00:00.000Z';

function setup(enabled = true, analyzedAt: string | null = ANALYZED_AT) {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const hook = renderHook(
        () =>
            useChangesSinceLastAnalysis(
                'AAPL',
                analyzedAt ?? undefined,
                enabled
            ),
        { wrapper }
    );
    return { client, ...hook };
}

describe('useChangesSinceLastAnalysis', () => {
    beforeEach(() => {
        fetchChanges.mockReset();
        humanInteracted.mockReturnValue(true);
    });

    it('사람 입력이 있기 전에는 묻지 않는다', () => {
        humanInteracted.mockReturnValue(false);
        const { result } = setup();

        expect(result.current).toBeNull();
        expect(fetchChanges).not.toHaveBeenCalled();
    });

    it('꺼져 있거나 분석 시각이 없으면 묻지 않는다', () => {
        setup(false);
        setup(true, null);

        expect(fetchChanges).not.toHaveBeenCalled();
    });

    it('사람 입력이 있으면 GET 읽기로 묻고 결과를 돌려준다(중단 신호와 함께)', async () => {
        fetchChanges.mockResolvedValue(CHANGES);
        const { result } = setup();

        await waitFor(() => expect(result.current).toEqual(CHANGES));
        expect(fetchChanges).toHaveBeenCalledWith(
            'AAPL',
            ANALYZED_AT,
            expect.any(AbortSignal)
        );
    });

    it('줄이 없으면(null) null이다', async () => {
        fetchChanges.mockResolvedValue(null);
        const { result, client } = setup();

        await waitFor(() =>
            expect(
                client.getQueryState(
                    QUERY_KEYS.changesSinceLastAnalysis('AAPL', ANALYZED_AT)
                )?.status
            ).toBe('success')
        );
        expect(result.current).toBeNull();
    });

    it('실패해도 오류 대신 null이고 다시 묻지 않는다', async () => {
        fetchChanges.mockRejectedValue(new Error('changes failed: 500'));
        const { result, client } = setup();

        await waitFor(() =>
            expect(
                client.getQueryState(
                    QUERY_KEYS.changesSinceLastAnalysis('AAPL', ANALYZED_AT)
                )?.status
            ).toBe('error')
        );
        expect(result.current).toBeNull();
        expect(fetchChanges).toHaveBeenCalledTimes(1);
    });
});
