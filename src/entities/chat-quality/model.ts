/**
 * 주간 대화 품질 점검(`§7-3`)이 읽는 모델. 비회원 대화(`guest_chat_turns`)만 다룬다 — 개인정보처리방침 v17 §3이 점검 대상으로
 * 알린 저장소가 그것뿐이다. 회원 대화는 읽지 않는다.
 */

/** 도구 결과 한 건의 판정. `empty`는 오류는 아니지만 쓸 데이터가 없던 결과다. */
export type ToolOutcome = 'ok' | 'error' | 'empty';

export interface QualityToolCall {
    readonly name: string;
    readonly outcome: ToolOutcome;
    /** 종합 분석 요청에 기술적 분석으로 대신 답한 결과인가(대체 분석). */
    readonly substitute: boolean;
}

/**
 * 저장소가 읽어 온 행 하나. 대화 안 순서(`seq`)로 정렬되어 들어온다.
 * `conversationRef`는 메모리에서 같은 대화를 묶는 데만 쓰는 값이며 메일에 싣지 않는다.
 */
export interface QualityRow {
    readonly conversationRef: string;
    readonly seq: number;
    readonly role: 'user' | 'assistant' | 'tool';
    readonly content: string;
    /** assistant 행이 도구를 불렀는가(중간 행). 도구를 부른 행은 답이 아니다. */
    readonly hasToolCalls: boolean;
    readonly status: string;
    readonly usage: Readonly<Record<string, unknown>> | null;
    /** tool 행에만. */
    readonly tool: QualityToolCall | null;
}

export type AnswerStatus = 'complete' | 'aborted' | 'error' | 'none';

/** 질문 하나와 그 답(도구 호출 포함). */
export interface QualityTurn {
    readonly conversationRef: string;
    readonly question: string;
    readonly answer: string;
    readonly answerStatus: AnswerStatus;
    /** 사용량 칸의 오류 코드(실패 턴만 있다). */
    readonly errorCode: string | null;
    readonly ms: number | null;
    readonly tools: readonly QualityToolCall[];
}

/** 한 기간의 규칙 집계. */
export interface QualityStats {
    readonly turns: number;
    readonly conversations: number;
    readonly toolCalls: number;
    readonly toolErrors: number;
    /** 도구별 빈 결과 수(많은 순, 최대 {@link EMPTY_TOOL_LIST_MAX}개). */
    readonly emptyByTool: readonly {
        readonly name: string;
        readonly count: number;
    }[];
    readonly emptyTotal: number;
    readonly substituteCount: number;
    readonly quotaBlocked: number;
    /** 답을 낸 턴의 응답 시간 p90(ms). 시간이 기록된 턴이 없으면 `null`. */
    readonly p90Ms: number | null;
    readonly repeatedQuestions: number;
    readonly profanityTurns: number;
    readonly complaintTurns: number;
    /** 👎 수(시그렌즈 AI 답변 평가, `feedback` 표의 개수 하나. 대화 내용은 읽지 않는다). */
    readonly dislikes: number;
    /** 행 상한에 닿아 뒤쪽 대화가 빠졌는가. */
    readonly truncated: boolean;
}

export const EMPTY_TOOL_LIST_MAX = 5;

export interface SampleResult {
    /** 표본으로 뽑힌 답 수(최대 {@link SAMPLE_SIZE}). */
    readonly sampled: number;
    /** 답이 사실상 비어 있던(너무 짧은) 표본 수. */
    readonly thinAnswers: number;
}

export const SAMPLE_SIZE = 20;

/** 대화 하나에서 잡힌 규칙 신호 수. 질문·답변 원문은 담지 않는다. */
export interface WorstConversationSignals {
    readonly failedAnswers: number;
    readonly quota: number;
    readonly toolErrors: number;
    readonly emptyTotal: number;
    /** 빈 결과를 낸 도구 이름(이름순, 중복 없음). */
    readonly emptyTools: readonly string[];
    readonly substitutes: number;
    readonly repeats: number;
    readonly profanity: number;
    readonly complaints: number;
}

export interface WorstConversation {
    readonly turns: number;
    readonly score: number;
    readonly signals: WorstConversationSignals;
}

export interface ChatQualityReport {
    readonly windowStart: Date;
    readonly windowEnd: Date;
    readonly current: QualityStats;
    readonly previous: QualityStats;
    readonly sample: SampleResult;
    readonly worst: readonly WorstConversation[];
}

/** 저장소가 한 기간에 대해 돌려주는 것. */
export interface QualityWindowData {
    readonly rows: readonly QualityRow[];
    readonly truncated: boolean;
    readonly dislikes: number;
}
