vi.mock('server-only', () => ({}));
const { callDeepseekChatMock } = vi.hoisted(() => ({
    callDeepseekChatMock: vi.fn(),
}));
vi.mock('@/entities/llm-provider/api/deepseek', () => ({
    callDeepseekChat: callDeepseekChatMock,
}));

import type {
    MacroExplainerDraft,
    MacroExplainerSource,
} from '@y0ngha/siglens-core';
import { MODEL_SPECS } from '@y0ngha/siglens-core';
import {
    createExplainerAudit,
    EXPLAINER_AUDIT_MODEL,
} from '../api/deepseekExplainerAudit';
import { AUDIT_SYSTEM_INSTRUCTION } from '../lib/auditPrompt';

const DRAFT: MacroExplainerDraft = {
    titleKo: '제목',
    summaryKo: '요약이에요.',
    sections: [{ heading: '소제목', body: '본문이에요.', sourceIds: ['s1'] }],
    sourcesUsed: ['s1'],
};
const SOURCES: MacroExplainerSource[] = [
    {
        id: 's1',
        publisher: 'p',
        url: 'https://www.bls.gov/cpi/',
        title: 't',
        text: '근거',
    },
];

describe('createExplainerAudit', () => {
    beforeEach(() => {
        callDeepseekChatMock.mockReset();
    });

    it('키가 없으면 모델을 부르지 않고 실패로 답한다(fail closed)', async () => {
        const callModel = vi.fn();

        const result = await createExplainerAudit(SOURCES, {
            apiKey: undefined,
            callModel,
        })(DRAFT);

        expect(result.ok).toBe(false);
        expect(result.notes).toContain('DEEPSEEK_API_KEY');
        expect(callModel).not.toHaveBeenCalled();
        expect(callDeepseekChatMock).not.toHaveBeenCalled();
    });

    it('빈 문자열 키도 없는 것으로 본다', async () => {
        const result = await createExplainerAudit(SOURCES, { apiKey: '' })(
            DRAFT
        );

        expect(result.ok).toBe(false);
        expect(callDeepseekChatMock).not.toHaveBeenCalled();
    });

    it('모델에는 시스템 지시와 글·문서 프롬프트를 보내고, 답을 닫힌 쪽으로 읽는다', async () => {
        const callModel = vi
            .fn()
            .mockResolvedValue('{"verdict":"pass","unsupported":[]}');

        const result = await createExplainerAudit(SOURCES, {
            apiKey: 'k',
            callModel,
        })(DRAFT);

        expect(result).toEqual({ ok: true, notes: '' });
        expect(callModel).toHaveBeenCalledWith({
            system: AUDIT_SYSTEM_INSTRUCTION,
            prompt: expect.stringContaining('<document id="s1"'),
        });
    });

    it('감사가 문제 문장을 짚으면 실패와 그 노트를 돌려준다', async () => {
        const callModel = vi
            .fn()
            .mockResolvedValue(
                '{"verdict":"fail","unsupported":[{"sentence":"가짜 문장","reason":"문서에 없음"}]}'
            );

        const result = await createExplainerAudit(SOURCES, {
            apiKey: 'k',
            callModel,
        })(DRAFT);

        expect(result).toEqual({ ok: false, notes: '가짜 문장 (문서에 없음)' });
    });

    it('답이 JSON이 아니면(잘린 답 포함) 통과시키지 않고 실패로 답한다', async () => {
        const callModel = vi.fn().mockResolvedValue('{"verdict":"pa');

        const result = await createExplainerAudit(SOURCES, {
            apiKey: 'k',
            callModel,
        })(DRAFT);

        expect(result.ok).toBe(false);
    });

    it('모델 호출이 던지면 그대로 던진다(호출부가 재시도로 센다)', async () => {
        const callModel = vi.fn().mockRejectedValue(new Error('network'));

        await expect(
            createExplainerAudit(SOURCES, { apiKey: 'k', callModel })(DRAFT)
        ).rejects.toThrow('network');
    });

    it('기본 호출은 쓰기 모델(v4.1-pro)과 다른 DeepSeek 모델·서버 키·시간 상한으로 간다', async () => {
        callDeepseekChatMock.mockResolvedValue(
            '{"verdict":"pass","unsupported":[]}'
        );

        await createExplainerAudit(SOURCES, { apiKey: 'server-key' })(DRAFT);

        expect(MODEL_SPECS[EXPLAINER_AUDIT_MODEL].provider).toBe('deepseek');
        expect(EXPLAINER_AUDIT_MODEL).not.toBe('deepseek-v4.1-pro');
        expect(callDeepseekChatMock).toHaveBeenCalledWith(
            expect.objectContaining({
                apiKey: 'server-key',
                model: MODEL_SPECS[EXPLAINER_AUDIT_MODEL].apiModelId,
                systemInstruction: AUDIT_SYSTEM_INSTRUCTION,
                jobId: 'explainer-audit',
                limits: expect.objectContaining({ maxRetries: 0 }),
            })
        );
    });

    it('apiKey를 넘기지 않으면 환경의 DEEPSEEK_API_KEY를 쓴다', async () => {
        vi.stubEnv('DEEPSEEK_API_KEY', 'from-env');
        callDeepseekChatMock.mockResolvedValue(
            '{"verdict":"pass","unsupported":[]}'
        );

        await createExplainerAudit(SOURCES)(DRAFT);

        expect(callDeepseekChatMock).toHaveBeenCalledWith(
            expect.objectContaining({ apiKey: 'from-env' })
        );
        vi.unstubAllEnvs();
    });
});
