import 'server-only';
import type { AgentProviderResult } from '@y0ngha/siglens-core';
import { toOpenAiChatMessages } from './mapMessages';
import {
    streamOpenAiCompatibleAgent,
    type AgentAdapterOptions,
} from './openAiCompatibleStream';

/**
 * OpenAI chat.completions로 agent 폴백 모델(gpt-6-luna)을 부른다. 폴백 상황이라 DeepSeek이 만든
 * 도구 호출 이력이 재생될 수 있으며, OpenAI는 provider 전용 extra 필드가 필요 없다.
 *
 * - gpt-6 추론 모델은 `max_tokens`를 400으로 거절한다(2026-11-29 실측) — `max_completion_tokens`로 보낸다.
 * - 추론은 모델 스펙의 off 강도(`none`)다. 테스트가 core 스펙(`MODEL_SPECS[AGENT_FALLBACK_MODEL].reasoning.off.effort`)에 고정한다.
 * - 샘플링 파라미터(temperature 등)는 싣지 않는다: 추론 모델 계열이라 기본값만 받는다.
 */
export async function callOpenAiAgent(
    o: AgentAdapterOptions
): Promise<AgentProviderResult> {
    return streamOpenAiCompatibleAgent(o, {
        baseURL: 'https://api.openai.com/v1',
        messages: toOpenAiChatMessages(o.messages),
        maxTokensParam: 'max_completion_tokens',
        extraBody: { reasoning_effort: 'none' },
    });
}
