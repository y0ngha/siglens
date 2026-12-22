vi.mock('@/entities/bars/actions/getSymbolHeaderSnapshotAction', () => ({
    getSymbolHeaderSnapshotAction: vi.fn(),
}));

import { renderHook, waitFor } from '@testing-library/react';
import type { FearGreedSnapshot } from '@y0ngha/siglens-core';
import { act } from 'react';
import type { Mock } from 'vitest';
import { createQueryClientWrapper } from '@/__tests__/utils/createQueryClientWrapper';
import { getSymbolHeaderSnapshotAction } from '@/entities/bars/actions/getSymbolHeaderSnapshotAction';
import { useFreshSymbolHeader } from '@/entities/bars/hooks/useFreshSymbolHeader';
import type { SymbolHeaderSnapshot } from '@/entities/bars/lib/symbolHeaderSnapshot';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import {
    lastClosedSessionDate,
    previousSessionDate,
} from '@/shared/lib/marketSessionDate';

const mockAction = getSymbolHeaderSnapshotAction as Mock;

function snapshot(
    score: number,
    label: FearGreedSnapshot['label']
): SymbolHeaderSnapshot {
    return {
        fearGreed: {
            score,
            label,
            groups: [],
            confidence: 'normal',
            sampleSize: 500,
            warning: null,
        },
        close: { price: score, changePercent: 1, date: '2026-10-06' },
    };
}

const SERVER_SNAPSHOT = snapshot(22, 'EXTREME_FEAR');
const FRESH_SNAPSHOT = snapshot(34, 'FEAR');

const US_SPEC = sessionSpecFor('us-equity');

function currentSession(): string {
    return lastClosedSessionDate(US_SPEC, new Date());
}

function renderChip(snapshotSessionDate: string) {
    return renderHook(
        () =>
            useFreshSymbolHeader({
                symbol: 'NVDA',
                marketProfile: 'us-equity',
                snapshot: SERVER_SNAPSHOT,
                snapshotSessionDate,
            }),
        { wrapper: createQueryClientWrapper().wrapper }
    );
}

describe('useFreshSymbolHeader', () => {
    beforeEach(() => {
        mockAction.mockReset();
    });

    it('서버 HTML이 지금 세션 값이면 요청 없이 그 값을 쓴다', async () => {
        const { result } = renderChip(currentSession());
        await act(async () => {});

        expect(result.current).toEqual(SERVER_SNAPSHOT);
        expect(mockAction).not.toHaveBeenCalled();
    });

    it('서버 HTML이 지난 세션 값이면 지금 세션 값을 받아 바꾼다', async () => {
        mockAction.mockResolvedValue(FRESH_SNAPSHOT);
        const older = previousSessionDate(US_SPEC, currentSession());

        const { result } = renderChip(older);

        await waitFor(() => expect(result.current).toEqual(FRESH_SNAPSHOT));
        expect(mockAction).toHaveBeenCalledWith('NVDA');
    });

    it('새 값을 받지 못하면(null) 서버 값을 그대로 둔다', async () => {
        mockAction.mockResolvedValue(null);
        const older = previousSessionDate(US_SPEC, currentSession());

        const { result } = renderChip(older);

        await waitFor(() => expect(mockAction).toHaveBeenCalled());
        await act(async () => {});
        expect(result.current).toEqual(SERVER_SNAPSHOT);
    });

    it('새 값에 칩이 없으면(봉 부족) 칩만 서버 값을 두고 종가는 바꾼다', async () => {
        mockAction.mockResolvedValue({ ...FRESH_SNAPSHOT, fearGreed: null });
        const older = previousSessionDate(US_SPEC, currentSession());

        const { result } = renderChip(older);

        await waitFor(() =>
            expect(result.current).toEqual({
                fearGreed: SERVER_SNAPSHOT.fearGreed,
                close: FRESH_SNAPSHOT.close,
            })
        );
    });
});
