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

    /**
     * 시간 창 자체를 숫자로 고정한다 — 캐시 히트(보통 1초 안)는 알리지 않고 2초가 넘으면 생성 중으로 보며,
     * "방금"은 6초만 보인다. 상수를 그대로 쓰면 상수가 틀려도 테스트가 따라 틀린다.
     */
    describe('시간 창', () => {
        it('받는 중 알림은 정확히 2초에 뜬다', () => {
            const { result } = renderNotice({
                inFlight: true,
                replacedAt: null,
            });

            act(() => {
                vi.advanceTimersByTime(1_999);
            });
            expect(result.current).toBeNull();
            act(() => {
                vi.advanceTimersByTime(1);
            });
            expect(result.current).toBe('receiving');
        });

        it('방금 새로 분석했다는 알림은 6초 동안 보이고 내려간다', () => {
            const { result } = renderNotice({
                inFlight: false,
                replacedAt: REPLACED_AT,
            });

            act(() => {
                vi.advanceTimersByTime(5_999);
            });
            expect(result.current).toBe('replaced');
            act(() => {
                vi.advanceTimersByTime(1);
            });
            expect(result.current).toBeNull();
        });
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

        it('알린 뒤 바뀐 분석이 비면(null) 다시 알리지 않는다', () => {
            const { result, rerender } = renderNotice({
                inFlight: false,
                replacedAt: REPLACED_AT,
            });
            act(() => {
                vi.advanceTimersByTime(SEED_REPLACED_NOTICE_MS);
            });

            rerender({ inFlight: false, replacedAt: null });

            expect(result.current).toBeNull();
        });

        it('같은 분석 시각은 비었다가 다시 와도 다시 알리지 않는다', () => {
            const { result, rerender } = renderNotice({
                inFlight: false,
                replacedAt: REPLACED_AT,
            });
            act(() => {
                vi.advanceTimersByTime(SEED_REPLACED_NOTICE_MS);
            });
            rerender({ inFlight: false, replacedAt: null });
            act(() => {
                vi.advanceTimersByTime(SEED_REPLACED_NOTICE_MS);
            });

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
