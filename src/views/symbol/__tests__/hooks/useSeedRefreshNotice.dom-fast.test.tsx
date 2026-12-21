import { act, renderHook } from '@testing-library/react';
import {
    SEED_REFRESH_SLOW_MS,
    SEED_REPLACED_NOTICE_MS,
    useSeedRefreshNotice,
} from '@/views/symbol/hooks/useSeedRefreshNotice';

const REPLACED_AT = '2026-12-20T05:00:00.000Z';

interface Props {
    inFlight: boolean;
    replacedAt: string | null;
}

function renderNotice(initialProps: Props) {
    return renderHook(
        ({ inFlight, replacedAt }: Props) =>
            useSeedRefreshNotice(inFlight, replacedAt),
        { initialProps }
    );
}

describe('useSeedRefreshNotice', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    describe('조용한 요청이 진행 중일 때', () => {
        it('느림 기준 시간 전에는 아무것도 알리지 않는다', () => {
            const { result } = renderNotice({
                inFlight: true,
                replacedAt: null,
            });

            act(() => {
                vi.advanceTimersByTime(SEED_REFRESH_SLOW_MS - 1);
            });

            expect(result.current).toBeNull();
        });

        it('느림 기준 시간이 지나면 받는 중이라고 알린다', () => {
            const { result } = renderNotice({
                inFlight: true,
                replacedAt: null,
            });

            act(() => {
                vi.advanceTimersByTime(SEED_REFRESH_SLOW_MS);
            });

            expect(result.current).toBe('receiving');
        });

        it('요청이 끝나면 받는 중 표시를 내리고, 다음 요청은 처음부터 다시 잰다', () => {
            const { result, rerender } = renderNotice({
                inFlight: true,
                replacedAt: null,
            });
            act(() => {
                vi.advanceTimersByTime(SEED_REFRESH_SLOW_MS);
            });

            rerender({ inFlight: false, replacedAt: null });
            expect(result.current).toBeNull();

            rerender({ inFlight: true, replacedAt: null });
            expect(result.current).toBeNull();
        });
    });

    describe('새 분석으로 바꿨을 때', () => {
        it('정해진 시간 동안 방금 새로 분석했다고 알린다', () => {
            const { result } = renderNotice({
                inFlight: false,
                replacedAt: REPLACED_AT,
            });

            act(() => {
                vi.advanceTimersByTime(SEED_REPLACED_NOTICE_MS - 1);
            });

            expect(result.current).toBe('replaced');
        });

        it('시간이 지나면 내리고 같은 분석 시각으로는 다시 알리지 않는다', () => {
            const { result, rerender } = renderNotice({
                inFlight: false,
                replacedAt: REPLACED_AT,
            });
            act(() => {
                vi.advanceTimersByTime(SEED_REPLACED_NOTICE_MS);
            });

            expect(result.current).toBeNull();
            rerender({ inFlight: false, replacedAt: REPLACED_AT });
            expect(result.current).toBeNull();
        });

        it('바뀐 분석이 없으면(null) 알리지 않는다', () => {
            const { result } = renderNotice({
                inFlight: false,
                replacedAt: null,
            });

            expect(result.current).toBeNull();
        });
    });
});
