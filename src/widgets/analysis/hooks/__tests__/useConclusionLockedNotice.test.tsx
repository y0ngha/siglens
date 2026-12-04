import { renderHook } from '@testing-library/react';
import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { useConclusionLockedNotice } from '../useConclusionLockedNotice';

const ANALYSIS = { trend: 'bearish' } as AnalysisResponse;
const LEVELS: ClusteredKeyLevels = {
    support: [{ price: 90, reason: 'r', count: 1, sources: [] }],
    resistance: [{ price: 110, reason: 'r', count: 1, sources: [] }],
};
const LOCKED: readonly TierInfoDepth[] = ['partial_detail'];
const OPEN: readonly TierInfoDepth[] = [];

interface Props {
    pending: boolean;
    shown?: boolean;
    lockedInfoDepth: readonly TierInfoDepth[];
    assumeWhilePending: boolean;
}

function render(initial: Props) {
    return renderHook(
        ({
            pending,
            shown = true,
            lockedInfoDepth,
            assumeWhilePending,
        }: Props) =>
            useConclusionLockedNotice({
                pending,
                shown,
                analysis: ANALYSIS,
                keyLevels: LEVELS,
                lockedInfoDepth,
                assumeWhilePending,
            }),
        { initialProps: initial }
    );
}

describe('useConclusionLockedNotice', () => {
    it('결과에 잠긴 행이 있으면(비회원의 가격대 잠금) 가입 버튼이 있다', () => {
        const { result } = render({
            pending: false,
            lockedInfoDepth: LOCKED,
            assumeWhilePending: true,
        });
        expect(result.current).toBe(true);
    });

    /** 비회원도 오늘의 무료 공개로 가격이 열리면 잠긴 행이 없다 — 다른 채움 버튼을 물릴 이유가 없다. */
    it('오늘의 무료 공개(잠긴 행 없음)면 비회원이어도 false다', () => {
        const { result } = render({
            pending: false,
            lockedInfoDepth: OPEN,
            assumeWhilePending: true,
        });
        expect(result.current).toBe(false);
    });

    it('서버가 그린 결과가 있으면 tier 확정 전에도 그 결과로 바로 정한다', () => {
        const { result } = render({
            pending: false,
            lockedInfoDepth: LOCKED,
            assumeWhilePending: false,
        });
        expect(result.current).toBe(true);
    });

    it('결과가 오기 전에는 카드가 잠금 자리를 잡는 조건을 따르고, tier가 늦게 확정돼도 따라간다', () => {
        const { result, rerender } = render({
            pending: true,
            lockedInfoDepth: OPEN,
            assumeWhilePending: false,
        });
        expect(result.current).toBe(false);
        rerender({
            pending: true,
            lockedInfoDepth: OPEN,
            assumeWhilePending: true,
        });
        expect(result.current).toBe(true);
    });

    it('다시 pending이 되면 마지막 결과의 판단을 유지한다', () => {
        const { result, rerender } = render({
            pending: false,
            lockedInfoDepth: OPEN,
            assumeWhilePending: true,
        });
        expect(result.current).toBe(false);
        rerender({
            pending: true,
            lockedInfoDepth: OPEN,
            assumeWhilePending: true,
        });
        expect(result.current).toBe(false);
    });

    it('카드가 없으면(입력 대기·오류) false다', () => {
        const { result } = render({
            pending: false,
            shown: false,
            lockedInfoDepth: LOCKED,
            assumeWhilePending: true,
        });
        expect(result.current).toBe(false);
    });
});
