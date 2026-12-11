import 'server-only';
import { MODEL_SPECS } from '@y0ngha/siglens-core';
import type {
    MacroExplainerAuditResult,
    MacroExplainerDraft,
    MacroExplainerSource,
} from '@y0ngha/siglens-core';
import { callDeepseekChat } from '@/entities/llm-provider/api/deepseek';
import { MS_PER_SECOND } from '@/shared/config/time';
import {
    AUDIT_SYSTEM_INSTRUCTION,
    buildAuditPrompt,
    parseAuditReply,
} from '../lib/auditPrompt';

/**
 * 읽기 감사 모델. 쓰기·검증(`deepseek-v4.1-pro`)과 **다른 모델**이어야 한다 — 같은 모델이 쓴 글을 같은 모델이 읽으면
 * 같은 맹점을 공유한다(코어 `RunMacroExplainerOptions.audit` 설명). 제공사는 같은 DeepSeek이고 모델만 다르다.
 */
export const EXPLAINER_AUDIT_MODEL = 'deepseek-v4.1-flash';

/** 감사 호출 한 번의 시간 상한. 글과 근거 문서를 통째로 읽는 호출이라 번역보다 길다. */
const AUDIT_CALL_TIMEOUT_MS = 120 * MS_PER_SECOND;

/** 사고 토큰을 포함한 출력 상한. */
const AUDIT_MAX_OUTPUT_TOKENS = 8_000;

export interface ExplainerAuditDeps {
    /** 테스트가 모델 호출을 대신한다. 기본은 DeepSeek. */
    readonly callModel?: (input: {
        readonly system: string;
        readonly prompt: string;
    }) => Promise<string>;
    /** 테스트가 키를 고정한다. 기본은 `DEEPSEEK_API_KEY`. */
    readonly apiKey?: string | undefined;
}

export type ExplainerAudit = (
    draft: MacroExplainerDraft
) => Promise<MacroExplainerAuditResult>;

/**
 * 다른 모델의 읽기 감사 훅을 만든다. 서버 키(`DEEPSEEK_API_KEY`)가 없으면 호출하지 않고 **실패**로 답한다(fail closed):
 * 그러면 글은 `audit_failed`가 되어 공개되지 않고 운영자 메일이 간다. 호출이 던지면(네트워크·5xx·시간 초과)
 * 그대로 던진다 — 코어가 "다시 시도"로 다루고 호출부가 시도 횟수를 센다.
 */
export function createExplainerAudit(
    sources: readonly MacroExplainerSource[],
    deps: ExplainerAuditDeps = {}
): ExplainerAudit {
    const apiKey =
        'apiKey' in deps ? deps.apiKey : process.env.DEEPSEEK_API_KEY;
    return async draft => {
        if (apiKey === undefined || apiKey === '') {
            return {
                ok: false,
                notes: '다른 모델의 읽기 감사를 돌릴 수 없어요(DEEPSEEK_API_KEY 없음).',
            };
        }
        const prompt = buildAuditPrompt(draft, sources);
        const callModel =
            deps.callModel ??
            (input =>
                callDeepseekChat({
                    apiKey,
                    model: MODEL_SPECS[EXPLAINER_AUDIT_MODEL].apiModelId,
                    contents: input.prompt,
                    systemInstruction: input.system,
                    jobId: 'explainer-audit',
                    limits: {
                        timeoutMs: AUDIT_CALL_TIMEOUT_MS,
                        maxRetries: 0,
                        maxOutputTokens: AUDIT_MAX_OUTPUT_TOKENS,
                    },
                }));
        const reply = await callModel({
            system: AUDIT_SYSTEM_INSTRUCTION,
            prompt,
        });
        return parseAuditReply(reply);
    };
}
