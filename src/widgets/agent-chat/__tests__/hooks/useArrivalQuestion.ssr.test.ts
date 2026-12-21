import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useArrivalQuestion } from '@/widgets/agent-chat/hooks/useSendOnArrival';

/**
 * 서버 렌더(`window`·`document` 없음)에서 도착 질문을 정하지 않는다. 노드 환경에서 실제로 렌더해 본다 —
 * 브라우저 전용 값을 읽으면 첫 HTML이 통째로 실패한다. (이 탐침만 값을 글자로 그린다. 실제 화면은 그 값을
 * 그리지 않는다.)
 */
describe('useArrivalQuestion (서버 렌더)', () => {
    it('브라우저 값 없이 null로 정하고 렌더가 실패하지 않는다', () => {
        expect(typeof window).toBe('undefined');
        function Probe() {
            const question = useArrivalQuestion({
                question: '애플 지금 어때?',
                siteUrl: 'https://siglens.io',
                emptyConversation: true,
            });
            return createElement('output', null, String(question));
        }

        expect(renderToString(createElement(Probe))).toBe(
            '<output>null</output>'
        );
    });
});
