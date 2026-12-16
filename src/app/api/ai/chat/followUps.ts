import 'server-only';
import { AGENT_FOLLOW_UP_MARKER } from '@y0ngha/siglens-core';

/**
 * 후속 질문 마커(`[[followups]] A | B`)를 **서버에서** 걷어 내는 스트림 필터. 칩 항목과 마커를 뺀 최종 본문은
 * 턴이 끝날 때 `done` 프레임이 싣고(`splitFollowUps`), 클라이언트는 그 본문으로 스트리밍한 글을 덮는다. 이 필터는
 * 그 전까지 마커가 화면에 한 글자도 비치지 않게 한다.
 *
 * 모델은 마커를 끝줄에만 쓰지 않는다. 마커 뒤에 출처 줄을 한 줄 더 쓰거나, 마지막 문장과 같은 줄에 이어 쓰거나,
 * 목록 기호를 앞에 붙인다. 그래서 줄 위치와 상관없이:
 * - 마커가 들어 있는 줄은 마커부터 줄 끝까지 보내지 않고, 마커 앞이 꾸밈 기호(`- `, `**`, 공백)뿐이면 줄째로 뺀다.
 * - 쓰는 중인 줄의 끝이 마커의 앞부분(`[`, `[[foll`)이면 이어지는 글자를 볼 때까지 그 부분을 보류한다.
 * - 쓰는 중인 줄이 아직 꾸밈 기호뿐이면 보류한다. 마커가 붙으면 줄째로 빠져야 하기 때문이다.
 * - 줄 전체를 보류하는 동안에는 앞 줄들의 끝 공백도 보류한다(마커 줄 앞의 빈 줄).
 *
 * 마커는 core 상수와 대소문자만 무시하고 같은 글자일 때만 걷는다. 앞부분 보류가 그 글자만 알아보기 때문이다.
 * 변형된 마커(`[[follow-ups]]`)는 스트리밍 중엔 보일 수 있고, `done`의 본문이 덮는다.
 *
 * 보내는 글은 늘 "마커 부분을 뺀 원문"(`committed` + 쓰는 중인 줄)의 접두사다. 빼는 부분은 처음 보이는 글자부터
 * 보류되므로 이미 보낸 글이 빠지는 일은 없다. 그래서 길이만 비교해 늘어난 만큼만 내보낸다. 완성된 줄은 한 번만
 * 처리하고, 판정은 쓰는 중인 줄만 본다(답변 길이에 비례).
 */
export interface FollowUpTextFilter {
    /** 원문 조각을 받아 지금 클라이언트에 보내도 되는 조각을 돌려준다(없으면 `''`). */
    push(delta: string): string;
    /** 도구 호출이 시작되면 클라이언트가 그때까지의 글을 버린다 — 필터도 같이 비운다. */
    reset(): void;
}

const MARKER = AGENT_FOLLOW_UP_MARKER.toLowerCase();
/** 마크다운 꾸밈과 공백뿐인 조각(빈 문자열 포함). */
const DECORATION_ONLY_RE = /^[\s>*_`#-]*$/;
/** `String.prototype.trim`이 걷어 내는 공백과 같은 집합. */
const WHITESPACE_RE = /\s/;

/** `text.trimEnd().length` — 끝의 공백 구간만 거꾸로 훑는다. */
function trimmedEndLength(text: string): number {
    let length = text.length;
    while (length > 0 && WHITESPACE_RE.test(text.charAt(length - 1)))
        length -= 1;
    return length;
}

/** 완성된 줄을 본문에 넣을 모양으로 바꾼다(마커 부분을 빼고 줄바꿈을 붙인다, 뺄 줄이면 `''`). */
export function commitFollowUpLine(line: string): string {
    const at = line.toLowerCase().indexOf(MARKER);
    if (at === -1) return `${line}\n`;
    const before = line.slice(0, at);
    return DECORATION_ONLY_RE.test(before) ? '' : `${before}\n`;
}

/** 줄 끝에서 마커의 앞부분으로 읽힐 수 있는 가장 이른 위치(`[`). 없으면 -1. */
function partialMarkerStart(lower: string): number {
    const from = Math.max(0, lower.length - MARKER.length + 1);
    for (let at = from; at < lower.length; at++) {
        if (lower.charAt(at) === '[' && MARKER.startsWith(lower.slice(at)))
            return at;
    }
    return -1;
}

/** 쓰는 중인 줄에서 지금 보여 줘도 되는 길이. 줄 전체를 보류하면 -1. */
export function shownLineLength(line: string): number {
    const lower = line.toLowerCase();
    const full = lower.indexOf(MARKER);
    const cut = full !== -1 ? full : partialMarkerStart(lower);
    if (cut !== -1)
        return DECORATION_ONLY_RE.test(line.slice(0, cut)) ? -1 : cut;
    return line.length > 0 && DECORATION_ONLY_RE.test(line) ? -1 : line.length;
}

/** 필터의 증분 상태. */
interface FilterState {
    /** 완성된 줄들(마커 부분을 뺀 모양). */
    committed: string;
    /** 아직 줄바꿈이 오지 않은 줄. */
    current: string;
    sentLength: number;
}

const initialState = (): FilterState => ({
    committed: '',
    current: '',
    sentLength: 0,
});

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
            state.committed += lines.map(commitFollowUpLine).join('');
            const shown = shownLineLength(state.current);
            const visible =
                shown === -1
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

/** 칩 하나에 들어갈 수 있는 항목 수 — core `parseFollowUpItems`의 상한과 같다. */
const MAX_FOLLOW_UPS = 3;
/** 항목 하나의 최대 길이(코드 포인트) — core `parseFollowUpItems`의 상한과 같다. */
const MAX_FOLLOW_UP_CHARS = 60;

/**
 * 게스트 대화 기록의 답변 끝에 붙일 후속 질문 줄(`\n\n[[followups]] A | B`). 항목이
 * 하나도 남지 않으면 `''`.
 *
 * 클라이언트는 이제 마커 줄이 빠진 본문과 항목만 들고 있다. 게스트는 대화 기록을
 * 브라우저가 매 턴 보내는데, 그대로 넘기면 모델이 읽는 지난 답변에서 마커 줄이 사라져
 * (회원은 DB 원문이라 그대로 남는다) 모델이 후속 질문을 내지 않는 쪽으로 흉내 낼 수 있다.
 *
 * 항목은 게스트가 보낸 값이라 core가 파싱 때 거는 상한을 그대로 건다 — **먼저 3개로
 * 자르고**(긴 배열을 다 훑지 않는다) 항목마다 60자로 자른다. 구분자(`|`)와 줄바꿈은
 * 공백으로 바꿔 줄 형식이 깨지지 않게 한다. 길이가 이렇게 묶여 있어서 호출부가 본문
 * 상한 안에 이 줄 자리를 미리 비워 둘 수 있다.
 */
export function followUpLine(followUps: readonly string[]): string {
    const items = followUps
        .slice(0, MAX_FOLLOW_UPS)
        .map(item =>
            Array.from(
                item
                    .replace(/[|\r\n]+/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim()
            )
                .slice(0, MAX_FOLLOW_UP_CHARS)
                .join('')
                .trim()
        )
        .filter(item => item.length > 0);
    if (items.length === 0) return '';
    return `\n\n${AGENT_FOLLOW_UP_MARKER} ${items.join(' | ')}`;
}

/** 본문 뒤에 {@link followUpLine}을 붙인다. */
export function withFollowUpLine(
    content: string,
    followUps: readonly string[]
): string {
    return `${content}${followUpLine(followUps)}`;
}
