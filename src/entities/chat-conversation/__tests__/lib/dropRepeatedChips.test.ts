import { dropRepeatedChips } from '@/entities/chat-conversation/lib/dropRepeatedChips';
import type { ChatMessageView } from '@/entities/chat-conversation/model';

const view = (
    id: string,
    followUps?: string[],
    over: Partial<ChatMessageView> = {}
): ChatMessageView => ({
    id,
    seq: 0,
    role: 'assistant',
    content: id,
    toolCalls: null,
    toolName: null,
    status: 'complete',
    createdAt: '2026-10-01T00:00:00.000Z',
    ...(followUps ? { followUps } : {}),
    ...over,
});

describe('dropRepeatedChips', () => {
    it('앞선 모든 답변이 낸 칩을 빼고 순서를 지키며, 남는 칩이 없으면 키도 없다', () => {
        const input = [
            view('a', ['실적은?', '뉴스는?']),
            view('b', ['옵션은?', '실적은']),
            view('c'),
            view('d', ['뉴스는?', '옵션은?']),
        ];
        const result = dropRepeatedChips(input);
        expect(result.map(m => m.followUps)).toEqual([
            ['실적은?', '뉴스는?'],
            ['옵션은?'],
            undefined,
            undefined,
        ]);
        expect(result[3]).not.toHaveProperty('followUps');
        expect(result.map(m => m.content)).toEqual(['a', 'b', 'c', 'd']);
        expect(input[1]?.followUps).toEqual(['옵션은?', '실적은']);
    });

    it.each<[string, Partial<ChatMessageView>]>([
        [
            '도구를 부르는 단계',
            { toolCalls: [{ id: 't', name: 'get_quote', args: {} }] },
        ],
        ['오류로 끝난 답', { status: 'error' }],
        ['대체된 답', { status: 'superseded' }],
    ])('%s의 칩은 싣지도, 뒤 답변과 비교하지도 않는다', (_label, over) => {
        const result = dropRepeatedChips([
            view('a', ['실적은?'], over),
            view('b', ['실적은?', '뉴스는?']),
        ]);
        expect(result.map(m => m.followUps)).toEqual([
            undefined,
            ['실적은?', '뉴스는?'],
        ]);
    });

    it('중지한 답과 빈 도구 목록의 답은 칩을 낸 답으로 센다', () => {
        const result = dropRepeatedChips([
            view('a', ['실적은?'], { status: 'aborted' }),
            view('b', ['뉴스는?'], { toolCalls: [] }),
            view('c', ['실적은?', '뉴스는?', '옵션은?']),
        ]);
        expect(result[2]?.followUps).toEqual(['옵션은?']);
    });

    it('replacedIds의 답은 비교하지 않는다', () => {
        const messages = [view('a', ['실적은?']), view('b', ['실적은?'])];
        expect(
            dropRepeatedChips(messages, new Set(['a'])).map(m => m.followUps)
        ).toEqual([undefined, ['실적은?']]);
    });
});
