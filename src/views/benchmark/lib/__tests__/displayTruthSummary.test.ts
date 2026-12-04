import { describe, expect, it } from 'vitest';
import { displayTruthSummary } from '../displayTruthSummary';

describe('displayTruthSummary', () => {
    it('이름과 설명을 잇는 줄표를 쌍점으로 바꾼다', () => {
        expect(
            displayTruthSummary(
                '해석 문항 — 수치 주장은 일봉 정답 시트와 대조하고, 나머지는 중립 심사위원이 채점'
            )
        ).toBe(
            '해석 문항: 수치 주장은 일봉 정답 시트와 대조하고, 나머지는 중립 심사위원이 채점'
        );
    });

    it('정답 값 표기는 그대로 둔다', () => {
        expect(
            displayTruthSummary('close=237.32, session_date=2026-10-23')
        ).toBe('close=237.32, session_date=2026-10-23');
    });
});
