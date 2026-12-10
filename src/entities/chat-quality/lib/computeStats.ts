import {
    EMPTY_TOOL_LIST_MAX,
    type QualityStats,
    type QualityToolCall,
    type QualityTurn,
} from '../model';
import { hasComplaint, hasProfanity, normalizeQuestion } from './signals';

/** 쿼터·한도로 막힌 실패 턴의 core 오류 코드(`features/agent-chat/lib/errorCodes.ts`의 한도 계열). */
export const QUOTA_ERROR_CODES: readonly string[] = [
    'turn_limit',
    'premium_turn_limit',
    'rate_limited',
];

const P90 = 0.9;

/** 가장 가까운 순위(nearest-rank) p90. 값이 없으면 `null`. */
export function percentile90(values: readonly number[]): number | null {
    if (values.length === 0) return null;
    const sorted = values.toSorted((a, b) => a - b);
    return sorted[Math.max(0, Math.ceil(P90 * sorted.length) - 1)];
}

/** 같은 대화 안에서 앞서 한 질문을 다시 한 턴의 수. */
function countRepeatedQuestions(turns: readonly QualityTurn[]): number {
    const seen = new Set<string>();
    return turns.filter(turn => {
        const key = `${turn.conversationRef}\u0000${normalizeQuestion(turn.question)}`;
        if (normalizeQuestion(turn.question) === '') return false;
        const repeated = seen.has(key);
        seen.add(key);
        return repeated;
    }).length;
}

/** 빈 결과를 낸 도구 호출을 도구 이름별로 센다. */
export function countEmptyByTool(
    tools: readonly QualityToolCall[]
): Map<string, number> {
    const empties = Map.groupBy(
        tools.filter(tool => tool.outcome === 'empty'),
        tool => tool.name
    );
    return new Map(
        [...empties].map(([name, calls]): [string, number] => [
            name,
            calls.length,
        ])
    );
}

function tallyEmptyByTool(
    turns: readonly QualityTurn[]
): QualityStats['emptyByTool'] {
    return [...countEmptyByTool(turns.flatMap(turn => turn.tools))]
        .map(([name, count]) => ({ name, count }))
        .toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name))
        .slice(0, EMPTY_TOOL_LIST_MAX);
}

interface StatsExtras {
    readonly dislikes: number;
    readonly truncated: boolean;
}

/** 한 기간의 턴들을 규칙으로 센다. */
export function computeStats(
    turns: readonly QualityTurn[],
    extras: StatsExtras
): QualityStats {
    const tools = turns.flatMap(turn => turn.tools);
    const answeredMs = turns
        .filter(turn => turn.answerStatus === 'complete' && turn.ms !== null)
        .map(turn => turn.ms ?? 0);
    return {
        turns: turns.length,
        conversations: new Set(turns.map(turn => turn.conversationRef)).size,
        toolCalls: tools.length,
        toolErrors: tools.filter(tool => tool.outcome === 'error').length,
        emptyByTool: tallyEmptyByTool(turns),
        emptyTotal: tools.filter(tool => tool.outcome === 'empty').length,
        substituteCount: tools.filter(tool => tool.substitute).length,
        quotaBlocked: turns.filter(
            turn =>
                turn.errorCode !== null &&
                QUOTA_ERROR_CODES.includes(turn.errorCode)
        ).length,
        p90Ms: percentile90(answeredMs),
        repeatedQuestions: countRepeatedQuestions(turns),
        profanityTurns: turns.filter(turn => hasProfanity(turn.question))
            .length,
        complaintTurns: turns.filter(turn => hasComplaint(turn.question))
            .length,
        dislikes: extras.dislikes,
        truncated: extras.truncated,
    };
}
