import { act, renderHook } from '@testing-library/react';
// @vitest-environment jsdom
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIsClosedSessionDate } from '@/shared/hooks/useIsClosedSessionDate';

const SESSION = '2026-12-10';
/** 2026-12-10(목) 15:59 ET — 마감 1분 전. */
const BEFORE_CLOSE = '2026-12-10T20:59:00Z';
const AFTER_CLOSE = '2026-12-10T21:00:00Z';
/** 2026-12-11(금) 09:29 ET / 09:30 ET. */
const BEFORE_OPEN = '2026-12-11T14:29:00Z';
const AT_OPEN = '2026-12-11T14:30:00Z';

describe('useIsClosedSessionDate', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('장중에는 false이고, 마감 경계를 넘으면 열어 둔 탭에서도 true가 된다', () => {
        vi.setSystemTime(new Date(BEFORE_CLOSE));
        const { result } = renderHook(() => useIsClosedSessionDate(SESSION));
        expect(result.current).toBe(false);

        act(() => {
            vi.setSystemTime(new Date(AFTER_CLOSE));
            vi.advanceTimersByTime(30_000);
        });
        expect(result.current).toBe(true);
    });

    it('다음 개장 시각을 넘으면 다시 false로 돌아온다', () => {
        vi.setSystemTime(new Date(BEFORE_OPEN));
        const { result } = renderHook(() => useIsClosedSessionDate(SESSION));
        expect(result.current).toBe(true);

        act(() => {
            vi.setSystemTime(new Date(AT_OPEN));
            vi.advanceTimersByTime(30_000);
        });
        expect(result.current).toBe(false);
    });

    it('구간을 연 세션이 다른 날짜의 글이면(아직 오늘 글이 안 나왔다) 구간 안에서도 false다', () => {
        vi.setSystemTime(new Date(AFTER_CLOSE));
        const { result } = renderHook(() =>
            useIsClosedSessionDate('2026-12-09')
        );
        expect(result.current).toBe(false);
    });

    it('언마운트하면 타이머를 정리한다', () => {
        vi.setSystemTime(new Date(BEFORE_CLOSE));
        const { unmount } = renderHook(() => useIsClosedSessionDate(SESSION));
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('서버 렌더 스냅샷은 serverInitial을 따른다(기본 false)', () => {
        vi.setSystemTime(new Date(AFTER_CLOSE));
        function Probe({ initial }: { initial?: boolean }) {
            return <>{String(useIsClosedSessionDate(SESSION, initial))}</>;
        }

        expect({
            default: renderToString(<Probe />),
            initialTrue: renderToString(<Probe initial />),
        }).toEqual({ default: 'false', initialTrue: 'true' });
    });
});
