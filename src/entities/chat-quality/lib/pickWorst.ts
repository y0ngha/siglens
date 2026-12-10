import type {
    QualityTurn,
    WorstConversation,
    WorstConversationSignals,
} from '../model';
import { countEmptyByTool, QUOTA_ERROR_CODES } from './computeStats';
import { hasComplaint, hasProfanity, normalizeQuestion } from './signals';

export const WORST_CONVERSATION_COUNT = 3;

const WEIGHT = {
    failedAnswer: 3,
    quota: 2,
    toolError: 2,
    empty: 1,
    substitute: 1,
    repeat: 2,
    profanity: 3,
    complaint: 3,
} as const;

interface Tally {
    failedAnswers: number;
    quota: number;
    toolErrors: number;
    empties: Map<string, number>;
    substitutes: number;
    repeats: number;
    profanity: number;
    complaints: number;
}

function tallyConversation(turns: readonly QualityTurn[]): Tally {
    const seen = new Set<string>();
    const tools = turns.flatMap(turn => turn.tools);
    const empties = countEmptyByTool(tools);
    return {
        failedAnswers: turns.filter(
            turn =>
                turn.answerStatus === 'error' || turn.answerStatus === 'aborted'
        ).length,
        quota: turns.filter(
            turn =>
                turn.errorCode !== null &&
                QUOTA_ERROR_CODES.includes(turn.errorCode)
        ).length,
        toolErrors: tools.filter(tool => tool.outcome === 'error').length,
        empties,
        substitutes: tools.filter(tool => tool.substitute).length,
        repeats: turns.filter(turn => {
            const key = normalizeQuestion(turn.question);
            if (key === '') return false;
            const repeated = seen.has(key);
            seen.add(key);
            return repeated;
        }).length,
        profanity: turns.filter(turn => hasProfanity(turn.question)).length,
        complaints: turns.filter(turn => hasComplaint(turn.question)).length,
    };
}

function scoreOf(tally: Tally): number {
    const emptyTotal = [...tally.empties.values()].reduce((a, b) => a + b, 0);
    return (
        tally.failedAnswers * WEIGHT.failedAnswer +
        tally.quota * WEIGHT.quota +
        tally.toolErrors * WEIGHT.toolError +
        emptyTotal * WEIGHT.empty +
        tally.substitutes * WEIGHT.substitute +
        tally.repeats * WEIGHT.repeat +
        tally.profanity * WEIGHT.profanity +
        tally.complaints * WEIGHT.complaint
    );
}

function toSignals(tally: Tally): WorstConversationSignals {
    return {
        failedAnswers: tally.failedAnswers,
        quota: tally.quota,
        toolErrors: tally.toolErrors,
        emptyTotal: [...tally.empties.values()].reduce((a, b) => a + b, 0),
        emptyTools: [...tally.empties.keys()].toSorted(),
        substitutes: tally.substitutes,
        repeats: tally.repeats,
        profanity: tally.profanity,
        complaints: tally.complaints,
    };
}

/**
 * 규칙 신호 점수가 가장 높은 대화 {@link WORST_CONVERSATION_COUNT}개. 점수가 0인 대화는 싣지 않고, 같은 점수면 턴이 많은
 * 쪽이 앞이다. 대화 식별자는 결과에 담지 않는다.
 */
export function pickWorstConversations(
    turns: readonly QualityTurn[]
): WorstConversation[] {
    return [...Map.groupBy(turns, turn => turn.conversationRef).values()]
        .map(conversation => {
            const tally = tallyConversation(conversation);
            return {
                turns: conversation.length,
                score: scoreOf(tally),
                signals: toSignals(tally),
            };
        })
        .filter(item => item.score > 0)
        .toSorted((a, b) => b.score - a.score || b.turns - a.turns)
        .slice(0, WORST_CONVERSATION_COUNT);
}
