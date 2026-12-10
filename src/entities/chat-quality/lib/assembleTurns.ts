import type {
    AnswerStatus,
    QualityRow,
    QualityToolCall,
    QualityTurn,
} from '../model';

const ANSWER_STATUSES: readonly string[] = ['complete', 'aborted', 'error'];

const isAnswerStatus = (
    status: string
): status is Exclude<AnswerStatus, 'none'> => ANSWER_STATUSES.includes(status);

function readNumber(usage: QualityRow['usage'], key: string): number | null {
    const value = usage?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readString(usage: QualityRow['usage'], key: string): string | null {
    const value = usage?.[key];
    return typeof value === 'string' && value !== '' ? value : null;
}

/** 한 질문과 이어진 행들(`rows[0]`은 user 행)을 턴 하나로 모은다. */
function toTurn(rows: readonly QualityRow[]): QualityTurn {
    const [first] = rows;
    const toolRows = rows.filter(row => row.role === 'tool');
    const tools = toolRows
        .map(row => row.tool)
        .filter((tool): tool is QualityToolCall => tool !== null);
    const answerRow = rows.findLast(
        row => row.role === 'assistant' && !row.hasToolCalls
    );
    return {
        conversationRef: first.conversationRef,
        question: first.content,
        answer: answerRow?.content ?? '',
        answerStatus:
            answerRow !== undefined && isAnswerStatus(answerRow.status)
                ? answerRow.status
                : 'none',
        errorCode: readString(answerRow?.usage ?? null, 'error'),
        ms: readNumber(answerRow?.usage ?? null, 'ms'),
        tools,
    };
}

/**
 * 대화 안 순서로 정렬된 행들을 질문 단위 턴으로 묶는다. user 행이 새 턴을 연다.
 * 첫 user 행 앞의 행(기간 경계에서 잘린 앞부분)은 질문이 없으므로 버린다.
 */
export function assembleTurns(rows: readonly QualityRow[]): QualityTurn[] {
    const byConversation = Map.groupBy(rows, row => row.conversationRef);
    return [...byConversation.values()].flatMap(conversation => {
        const ordered = conversation.toSorted((a, b) => a.seq - b.seq);
        const starts = ordered.flatMap((row, index) =>
            row.role === 'user' ? [index] : []
        );
        return starts.map((start, i) =>
            toTurn(ordered.slice(start, starts[i + 1] ?? ordered.length))
        );
    });
}
