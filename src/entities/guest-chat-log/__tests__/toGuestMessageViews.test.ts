import { AGENT_FOLLOW_UP_MARKER } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { toGuestMessageViews } from '../lib/toGuestMessageViews';
import type { GuestChatTurnRecord } from '../model';

const AT = new Date('2026-12-19T01:00:00.000Z');

const rec = (
    overrides: Partial<GuestChatTurnRecord> & Pick<GuestChatTurnRecord, 'role'>
): GuestChatTurnRecord => ({
    id: 'r1',
    seq: 0,
    content: '',
    toolCalls: null,
    status: 'complete',
    createdAt: AT,
    ...overrides,
});

describe('toGuestMessageViews', () => {
    it('질문은 그대로, 도구 호출은 행 id로 만든 id를 단 칩으로 바꾼다', () => {
        expect(
            toGuestMessageViews([
                rec({ role: 'user', content: '삼성전자 어때?' }),
                rec({
                    id: 'r2',
                    seq: 1,
                    role: 'assistant',
                    toolCalls: [
                        { name: 'get_quote', args: { symbol: '005930' } },
                    ],
                }),
            ])
        ).toEqual([
            {
                id: 'r1',
                seq: 0,
                role: 'user',
                content: '삼성전자 어때?',
                toolCalls: null,
                toolName: null,
                status: 'complete',
                createdAt: AT.toISOString(),
            },
            {
                id: 'r2',
                seq: 1,
                role: 'assistant',
                content: '',
                toolCalls: [
                    {
                        id: 'r2-0',
                        name: 'get_quote',
                        args: { symbol: '005930' },
                    },
                ],
                toolName: null,
                status: 'complete',
                createdAt: AT.toISOString(),
            },
        ]);
    });

    it('답의 후속 질문 마커 줄을 떼어 칩 항목으로 옮긴다', () => {
        const [view] = toGuestMessageViews([
            rec({
                role: 'assistant',
                content: `본문\n${AGENT_FOLLOW_UP_MARKER} 다음 질문`,
                status: 'aborted',
            }),
        ]);
        expect(view?.content).not.toContain(AGENT_FOLLOW_UP_MARKER);
        expect(view?.followUps?.length ?? 0).toBeGreaterThan(0);
        expect(view?.status).toBe('aborted');
    });

    it('앞선 답이 낸 칩은 다시 싣지 않는다', () => {
        const views = toGuestMessageViews(
            ['실적은?', '실적은? | 뉴스는?'].map((chips, seq) =>
                rec({
                    id: `r${seq}`,
                    seq,
                    role: 'assistant',
                    content: `본문\n${AGENT_FOLLOW_UP_MARKER} ${chips}`,
                })
            )
        );
        expect(views.map(v => v.followUps)).toEqual([['실적은?'], ['뉴스는?']]);
    });

    it('다시 생성한 답은 대체된 답의 칩과 비교하지 않고, 그 앞의 답과는 비교한다', () => {
        const turn = (id: string, question: string, chips: string) => [
            rec({ id: `${id}q`, role: 'user', content: question }),
            rec({
                id: `${id}step`,
                role: 'assistant',
                toolCalls: [{ name: 'get_quote', args: {} }],
            }),
            rec({
                id: `${id}a`,
                role: 'assistant',
                content: `본문\n${AGENT_FOLLOW_UP_MARKER} ${chips}`,
            }),
        ];
        const chipsOf = (rows: GuestChatTurnRecord[]) =>
            toGuestMessageViews(rows)
                .filter(v => v.content === '본문')
                .map(v => v.followUps);
        expect(
            chipsOf([
                ...turn('1', '첫 질문', '실적은?'),
                ...turn('2', '둘째 질문', '뉴스는?'),
                ...turn('3', '둘째 질문', '뉴스는? | 실적은?'),
            ])
        ).toEqual([['실적은?'], undefined, ['뉴스는?']]);
        // 다른 질문 뒤에 같은 질문이 다시 온 것은 다시 생성이 아니다.
        expect(
            chipsOf([
                ...turn('1', '첫 질문', '실적은?'),
                ...turn('2', '둘째 질문', '뉴스는?'),
                ...turn('3', '첫 질문', '실적은?'),
            ])
        ).toEqual([['실적은?'], ['뉴스는?'], undefined]);
    });

    it('빈 도구 목록은 칩 없음(null)이고, 질문의 마커 모양 줄은 떼지 않는다', () => {
        const [question, answer] = toGuestMessageViews([
            rec({
                role: 'user',
                content: `내 질문\n${AGENT_FOLLOW_UP_MARKER} 그대로`,
            }),
            rec({ id: 'r2', seq: 1, role: 'assistant', toolCalls: [] }),
        ]);
        expect(question?.content).toBe(
            `내 질문\n${AGENT_FOLLOW_UP_MARKER} 그대로`
        );
        expect(question).not.toHaveProperty('followUps');
        expect(answer?.toolCalls).toBeNull();
    });
});
