import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    useArrivalQuestion,
    useSendOnArrival,
} from '@/widgets/agent-chat/hooks/useSendOnArrival';

const SITE = 'https://siglens.io';
const QUESTION = '애플 지금 어떤 상황인지 종합적으로 알려줘';
const ARRIVAL_URL = `/?q=${encodeURIComponent(QUESTION)}&ask=1&gclid=G1`;

/** `performance.getEntriesByType('navigation')`가 돌려주는 항목 하나(쓰는 값은 `type`뿐이다). */
function navigationEntry(type: string): PerformanceEntry {
    const entry = {
        name: '',
        entryType: 'navigation',
        startTime: 0,
        duration: 0,
        toJSON: () => ({}),
        type,
    };
    return entry;
}

function stubArrival({
    referrer = `${SITE}/AAPL`,
    navigation = 'navigate',
}: {
    referrer?: string;
    navigation?: string | null;
} = {}): void {
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue(
        navigation === null ? [] : [navigationEntry(navigation)]
    );
}

interface Options {
    question?: string | undefined;
    emptyConversation?: boolean;
}

function decide(overrides: Options = {}) {
    // 기본값 구조 분해가 아니라 펼치기다 — `question: undefined`를 그대로 넘길 수 있어야 한다.
    const { question, emptyConversation } = {
        question: QUESTION,
        emptyConversation: true,
        ...overrides,
    };
    return renderHook(() =>
        useArrivalQuestion({ question, siteUrl: SITE, emptyConversation })
    );
}

describe('useArrivalQuestion', () => {
    beforeEach(() => {
        window.history.replaceState(null, '', ARRIVAL_URL);
    });
    afterEach(() => {
        window.history.replaceState(null, '', '/');
    });

    it('메인 사이트에서 방금 눌러 온 새 이동이고 빈 대화면 그 질문을 정하고 q·ask를 지운다', () => {
        stubArrival();
        const { result } = decide();

        expect(result.current).toBe(QUESTION);
        expect(window.location.search).toBe('?gclid=G1');
    });

    it('다시 마운트되면 정하지 않는다(주소에 ask가 남지 않는다)', () => {
        stubArrival();
        const first = decide();
        first.unmount();
        const second = decide();

        expect(first.result.current).toBe(QUESTION);
        expect(second.result.current).toBeNull();
    });

    it.each([
        ['다른 사이트', 'https://evil.example/'],
        ['referrer 없음(주소창 입력, 북마크)', ''],
        ['ai 호스트 자신', 'https://ai.siglens.io/'],
    ])('출처가 %s이면 정하지 않고 q·ask만 지운다', (_name, referrer) => {
        stubArrival({ referrer });
        const { result } = decide();

        expect(result.current).toBeNull();
        expect(window.location.search).toBe('?gclid=G1');
    });

    it.each([
        ['새로고침', 'reload'],
        ['뒤로·앞으로', 'back_forward'],
    ])('%s(%s)은 정하지 않는다', (_name, navigation) => {
        stubArrival({ navigation });
        const { result } = decide();

        expect(result.current).toBeNull();
        expect(window.location.search).toBe('?gclid=G1');
    });

    it('이동 종류를 알 수 없으면 정하지 않는다', () => {
        stubArrival({ navigation: null });
        expect(decide().result.current).toBeNull();
    });

    it('빈 대화로 시작하지 않으면(저장된 대화) 정하지 않는다', () => {
        stubArrival();
        const { result } = decide({ emptyConversation: false });

        expect(result.current).toBeNull();
        expect(window.location.search).toBe('?gclid=G1');
    });

    it.each([
        ['질문 없음', undefined],
        ['공백뿐인 질문', '   '],
    ])('%s이면 정하지 않는다', (_name, question) => {
        stubArrival();
        expect(decide({ question }).result.current).toBeNull();
    });

    it('ask=1이 없는 진입 링크는 채우기만 하고 주소를 건드리지 않는다', () => {
        window.history.replaceState(
            null,
            '',
            `/?q=${encodeURIComponent(QUESTION)}`
        );
        stubArrival();
        const replaceState = vi.spyOn(window.history, 'replaceState');
        const { result } = decide();

        expect(result.current).toBeNull();
        expect(replaceState).not.toHaveBeenCalled();
    });
});

describe('useSendOnArrival', () => {
    it('정한 질문을 마운트 때 한 번 보낸다(Strict Mode의 effect 두 번 실행에도 한 번)', () => {
        const onSend = vi.fn();
        renderHook(() => useSendOnArrival(QUESTION, onSend), {
            reactStrictMode: true,
        });

        expect(onSend).toHaveBeenCalledTimes(1);
        expect(onSend).toHaveBeenCalledWith(QUESTION);
    });

    it('정한 질문이 없으면 보내지 않는다', () => {
        const onSend = vi.fn();
        renderHook(() => useSendOnArrival(null, onSend));

        expect(onSend).not.toHaveBeenCalled();
    });

    it('다시 그려져도 다시 보내지 않는다', () => {
        const onSend = vi.fn();
        const { rerender } = renderHook(() =>
            useSendOnArrival(QUESTION, onSend)
        );
        rerender();

        expect(onSend).toHaveBeenCalledTimes(1);
    });
});
