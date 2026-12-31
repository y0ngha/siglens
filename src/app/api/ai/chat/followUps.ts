import 'server-only';
import {
    type AgentMessage,
    dropRepeatedFollowUps,
    formatAgentFollowUpLine,
    splitAgentFollowUps,
    stripAgentFollowUpMarker,
    visibleAgentAnswerLineLength,
} from '@y0ngha/siglens-core';
import { isShownAnswer } from '@/entities/chat-conversation/lib/isShownAnswer';

/**
 * 후속 질문 마커(`[[followups]] A | B`)를 **서버에서** 걷어 내는 스트림 필터. 칩 항목과 마커를 뺀 최종 본문은
 * 턴이 끝날 때 `done` 프레임이 싣고(core `splitAgentFollowUps`), 클라이언트는 그 본문으로 스트리밍한 글을 덮는다.
 * 이 필터는 그 전까지 마커가 화면에 한 글자도 비치지 않게 한다.
 *
 * 마커를 무엇으로 보고 줄의 어디까지 보여 줄지는 core가 정한다(`stripAgentFollowUpMarker`는 완성된 줄,
 * `visibleAgentAnswerLineLength`는 쓰는 중인 줄). 그래서 스트리밍 중 걷는 마커와 `done` 본문에서 뺀 마커가 같다
 * — 위치·꾸밈·대소문자·흔한 변형(`[[follow-ups]]`)까지. 이 파일은 조각을 줄로 모으고 늘어난 만큼만 내보내는
 * 증분 상태만 갖는다. 줄 전체를 보류하는 동안에는 앞 줄들의 끝 공백도 보류한다(마커 줄 앞의 빈 줄).
 *
 * 보내는 글은 늘 "마커 부분을 뺀 원문"(`committed` + 쓰는 중인 줄)의 접두사다. 빼는 부분은 처음 보이는 글자부터
 * 보류되므로 이미 보낸 글이 빠지는 일은 없다. 그래서 길이만 비교해 늘어난 만큼만 내보낸다. 완성된 줄은 한 번만
 * 처리하지만, 쓰는 중인 줄은 조각이 올 때마다 처음부터 다시 판정한다 — 줄바꿈 없이 아주 긴 줄이 잘게 오면 그
 * 줄 길이 × 조각 수만큼 일한다. 답변 상한이 있어 실제로는 작다.
 */
export interface FollowUpTextFilter {
    /** 원문 조각을 받아 지금 클라이언트에 보내도 되는 조각을 돌려준다(없으면 `''`). */
    push(delta: string): string;
    /** 도구 호출이 시작되면 클라이언트가 그때까지의 글을 버린다 — 필터도 같이 비운다. */
    reset(): void;
}

/** 필터의 증분 상태. */
interface FilterState {
    /** 완성된 줄들(마커 부분을 뺀 모양, 줄바꿈 포함). */
    committed: string;
    /** 아직 줄바꿈이 오지 않은 줄. */
    current: string;
    sentLength: number;
}

/** `String.prototype.trim`이 걷어 내는 공백과 같은 집합. */
const WHITESPACE_RE = /\s/;

/** `text.trimEnd().length` — 긴 `committed`를 복사하지 않고 끝의 공백 구간만 거꾸로 훑는다. */
function trimmedEndLength(text: string): number {
    let length = text.length;
    while (length > 0 && WHITESPACE_RE.test(text.charAt(length - 1)))
        length -= 1;
    return length;
}

const initialState = (): FilterState => ({
    committed: '',
    current: '',
    sentLength: 0,
});

/** 완성된 줄을 본문에 넣을 모양으로 바꾼다(줄바꿈을 붙이고, 뺄 줄이면 `''`). */
function commitLine(line: string): string {
    const kept = stripAgentFollowUpMarker(line);
    return kept === null ? '' : `${kept}\n`;
}

/** `(committed + current).slice(from, to)` — 긴 `committed`를 다시 이어 붙이지 않는다. */
function sliceJoined(state: FilterState, from: number, to: number): string {
    const split = state.committed.length;
    if (to <= split) return state.committed.slice(from, to);
    return (
        state.committed.slice(Math.min(from, split)) +
        state.current.slice(Math.max(0, from - split), to - split)
    );
}

export function createFollowUpTextFilter(): FollowUpTextFilter {
    let state = initialState();
    return {
        push(delta: string): string {
            const lines = (state.current + delta).split('\n');
            state.current = lines.pop() ?? '';
            state.committed += lines.map(commitLine).join('');
            const shown = visibleAgentAnswerLineLength(state.current);
            const visible =
                shown === null
                    ? trimmedEndLength(state.committed)
                    : state.committed.length + shown;
            if (visible <= state.sentLength) return '';
            const next = sliceJoined(state, state.sentLength, visible);
            state.sentLength = visible;
            return next;
        },
        reset(): void {
            state = initialState();
        },
    };
}

/**
 * 이번 답변의 후속 질문 중 같은 대화의 이전 답변이 이미 낸 것을 뺀다. `history`는 이번 턴을 뺀 기록이라, 다시
 * 생성한 답변이 자기 옛 버전과 비교되지 않는다.
 *
 * - 화면에 보낼 칩만 거르고, 저장하는 답변 원문에는 모델이 쓴 칩이 모두 남는다. 그래서 모델이 읽는 기록에는 사용자가
 *   보지 못한 칩이 있을 수 있다. 이것은 받아들인 동작이다(프롬프트 규칙상 "응" 같은 답은 첫 항목을 고른 것으로 읽힌다).
 * - 비회원 기록은 브라우저가 보낸 최근 메시지만 남긴 것이라(`parseBody.ts`의 `GUEST_HISTORY_MAX_MESSAGES`),
 *   그보다 앞에서 낸 칩은 다시 나올 수 있다.
 */
export function freshFollowUps(
    followUps: readonly string[],
    history: readonly AgentMessage[]
): string[] {
    const earlier = history
        .filter(isShownAnswer)
        .flatMap(message => splitAgentFollowUps(message.content).followUps);
    return dropRepeatedFollowUps(followUps, earlier);
}

/**
 * 게스트 대화 기록의 답변 끝에 붙일 후속 질문 줄(`\n\n[[followups]] A | B`). 항목이
 * 하나도 남지 않으면 `''`.
 *
 * 클라이언트는 마커 줄이 빠진 본문과 항목만 들고 있다. 게스트는 대화 기록을 브라우저가
 * 매 턴 보내는데, 그대로 넘기면 모델이 읽는 지난 답변에서 마커 줄이 사라져(회원은 DB
 * 원문이라 그대로 남는다) 모델이 후속 질문을 내지 않는 쪽으로 흉내 낼 수 있다.
 *
 * 항목은 게스트가 보낸 값이라 core `formatAgentFollowUpLine`이 파싱 때와 같은 상한(앞의
 * 3개, 항목마다 60자)을 걸고 구분자와 줄바꿈을 공백으로 바꾼다. 길이가 이렇게 묶여 있어서
 * 호출부가 본문 상한 안에 이 줄 자리를 미리 비워 둘 수 있다.
 */
export function followUpLine(followUps: readonly string[]): string {
    const line = formatAgentFollowUpLine(followUps);
    return line === '' ? '' : `\n\n${line}`;
}

/** 본문 뒤에 {@link followUpLine}을 붙인다. */
export function withFollowUpLine(
    content: string,
    followUps: readonly string[]
): string {
    return `${content}${followUpLine(followUps)}`;
}
