import { describe, expect, it } from 'vitest';
import { getOverflowEdges } from '../overflowEdges';

describe('getOverflowEdges', () => {
    it('다 들어가면 양쪽 모두 아니다', () => {
        expect(getOverflowEdges(0, 300, 300)).toEqual({
            start: false,
            end: false,
        });
    });

    it('처음 위치에서 넘치면 오른쪽만 가려진다', () => {
        expect(getOverflowEdges(0, 500, 300)).toEqual({
            start: false,
            end: true,
        });
    });

    it('가운데로 밀리면 양쪽이 가려진다', () => {
        expect(getOverflowEdges(100, 500, 300)).toEqual({
            start: true,
            end: true,
        });
    });

    it('끝까지 밀리면 왼쪽만 가려진다', () => {
        expect(getOverflowEdges(200, 500, 300)).toEqual({
            start: true,
            end: false,
        });
    });

    it('1px 이하 오차는 끝에 닿은 것으로 본다', () => {
        expect(getOverflowEdges(1, 301, 300)).toEqual({
            start: false,
            end: false,
        });
        expect(getOverflowEdges(0.6, 500.5, 300)).toMatchObject({
            start: false,
        });
        expect(getOverflowEdges(199.5, 500, 300).end).toBe(false);
        expect(getOverflowEdges(198.9, 500, 300).end).toBe(true);
    });

    it('끝 허용치 경계(남은 폭이 정확히 1px)는 끝에 닿은 것이다', () => {
        expect(getOverflowEdges(0, 301, 300).end).toBe(false);
        expect(getOverflowEdges(0, 301.1, 300).end).toBe(true);
    });
});
