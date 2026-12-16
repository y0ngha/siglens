import { splitAgentFollowUps } from '@y0ngha/siglens-core';

/** 화면에 보일 본문과 칩 항목. */
export interface FollowUpSplit {
    body: string;
    followUps: string[];
}

/** 마커의 흔한 변형(대소문자, `follow-ups`, 괄호 안 공백)까지 받는다. */
const MARKER_RE = /\[\[\s*follow[\s_-]?ups?\s*\]\]/i;
/**
 * 마커 앞에 붙는 마크다운 꾸밈과 공백뿐인 조각(빈 문자열 포함). 이것만 남은 조각은 내용이 없다. 스트림 필터
 * (`app/api/ai/chat/followUps.ts`)도 같은 판정을 써서, 스트리밍 중 보류한 꾸밈과 최종 본문에서 뺀 꾸밈이 같다.
 */
export const DECORATION_ONLY_RE = /^[\s>*_`#-]*$/;
const EDGE_DECORATION_RE = /^[\s*_`]+|[\s*_`]+$/g;
/**
 * 칩 항목 수와 항목 하나의 길이(코드 포인트) 상한. core `parseFollowUpItems`는 이 값을 export하지 않아 같은 값을
 * 둔다. `followUpMarker.test.ts`가 core 판정과 같은지 확인한다.
 */
export const MAX_FOLLOW_UPS = 3;
export const MAX_FOLLOW_UP_CHARS = 60;

function parseItems(rest: string): string[] {
    return rest
        .replace(EDGE_DECORATION_RE, '')
        .split('|')
        .map(item => item.replace(EDGE_DECORATION_RE, ''))
        .filter(item => item.length > 0)
        .slice(0, MAX_FOLLOW_UPS)
        .map(item => Array.from(item).slice(0, MAX_FOLLOW_UP_CHARS).join(''));
}

interface LineResult {
    /** 본문에 남길 줄. `null`이면 줄째로 뺀다. */
    kept: string | null;
    items: string[];
}

function splitLine(line: string): LineResult | null {
    const match = MARKER_RE.exec(line);
    if (match === null) return null;
    const before = line.slice(0, match.index).trimEnd();
    return {
        kept: DECORATION_ONLY_RE.test(before) ? null : before,
        items: parseItems(line.slice(match.index + match[0].length)),
    };
}

/**
 * 답변에서 후속 질문 마커 줄을 떼어 낸다. core `splitAgentFollowUps`는 마지막 비어 있지 않은 줄이 정확히
 * `[[followups]]`로 시작할 때만 마커로 본다. 모델은 그 형식을 자주 어긴다: 마커 뒤에 출처 줄이나 주의 문구를
 * 한 줄 더 쓰거나, 마지막 문장과 같은 줄에 이어 쓰거나, 목록 기호·굵게(`- `, `**`)를 앞에 붙인다. 그러면 core는
 * 마커를 본문으로 남기고 화면에 `[[followups]] A | B`가 그대로 보인다.
 *
 * 그래서 마커가 들어 있는 줄은 위치와 상관없이 모두 본문에서 뺀다. 마커 앞에 실제 글이 있으면 그 글은 남기고,
 * 꾸밈 기호뿐이면 줄째로 뺀다. 칩 항목은 항목이 하나 이상 있는 마지막 마커에서 고르고, core와 같은 상한(3개,
 * 60자)을 건다. 마커가 하나도 없으면 core 판정을 그대로 돌려준다(스트리밍 중 반쯤 온 끝줄 처리 포함).
 */
export function splitFollowUps(text: string): FollowUpSplit {
    const lines = text.split('\n');
    const results = lines.map(splitLine);
    if (results.every(r => r === null)) {
        const { body, followUps } = splitAgentFollowUps(text);
        return { body, followUps: [...followUps] };
    }
    const kept = lines.flatMap((line, i) => {
        const r = results[i];
        if (r === null) return [line];
        return r.kept === null ? [] : [r.kept];
    });
    const followUps = results.reduce<string[]>(
        (last, r) => (r !== null && r.items.length > 0 ? r.items : last),
        []
    );
    // 남은 본문의 끝줄이 반쯤 온 마커일 수도 있다 — core가 그 줄을 걷어 낸다.
    return {
        body: splitAgentFollowUps(kept.join('\n')).body.trimEnd(),
        followUps,
    };
}
