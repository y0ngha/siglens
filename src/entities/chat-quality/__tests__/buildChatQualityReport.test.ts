import { buildChatQualityReport } from '../lib/buildChatQualityReport';
import type { QualityWindowData } from '../model';
import { okTool, turnRows } from './fixtures';

const NOW = new Date('2026-12-14T00:05:00Z');

const week = (
    rows: QualityWindowData['rows'],
    extra: Partial<QualityWindowData> = {}
): QualityWindowData => ({
    rows,
    truncated: false,
    dislikes: 0,
    ...extra,
});

describe('buildChatQualityReport', () => {
    it('이번 주와 지난주를 따로 집계하고 7일 창을 기록한다', () => {
        const report = buildChatQualityReport({
            now: NOW,
            current: week(
                [
                    ...turnRows({ ref: 'a', question: 'q1' }),
                    ...turnRows({ ref: 'b', question: 'q2' }),
                ],
                { dislikes: 3 }
            ),
            previous: week(turnRows({ ref: 'c', question: 'q3' }), {
                dislikes: 1,
            }),
            random: () => 0,
        });

        expect(report.current).toMatchObject({ turns: 2, dislikes: 3 });
        expect(report.previous).toMatchObject({ turns: 1, dislikes: 1 });
        expect(report.windowEnd).toEqual(NOW);
        expect(report.windowStart).toEqual(new Date('2026-12-07T00:05:00Z'));
    });

    it('표본과 최악 대화는 이번 주 데이터에서만 만든다', () => {
        const report = buildChatQualityReport({
            now: NOW,
            current: week(turnRows({ ref: 'a', question: '전망' })),
            previous: week(
                turnRows({
                    ref: 'old',
                    question: '씨발',
                    tools: [okTool('x')],
                })
            ),
            random: () => 0,
        });

        expect(report.sample.sampled).toBe(1);
        expect(report.worst).toEqual([]);
    });

    it('두 기간이 비어도 던지지 않는다', () => {
        const report = buildChatQualityReport({
            now: NOW,
            current: week([]),
            previous: week([]),
            random: () => 0,
        });

        expect(report.current.turns).toBe(0);
        expect(report.sample.sampled).toBe(0);
    });
});
