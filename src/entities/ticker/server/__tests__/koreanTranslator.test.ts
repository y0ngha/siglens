const { callGeminiMock } = vi.hoisted(() => ({
    callGeminiMock: vi.fn(),
}));

vi.mock('@/entities/llm-provider/api/gemini', () => ({
    callGeminiChat: (...args: unknown[]) => callGeminiMock(...args),
}));

// 실제 core에서 사고를 완전히 끄는 Gemini 모델은 기본값(gemini-3.5-flash-lite) 하나뿐이라,
// "기본값과 다른 유효 모델이 env로 그대로 통과한다"는 경로를 실제 스펙으로는 만들 수 없다.
// gemini-3.8-flash를 hardOff 지원으로 취급해 그 경로를 재현하고, 나머지 모델은 실제 판정을 쓴다.
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    return {
        ...actual,
        supportsHardOff: (id: Parameters<typeof actual.supportsHardOff>[0]) =>
            id === 'gemini-3.8-flash' || actual.supportsHardOff(id),
    };
});

import { MODEL_SPECS } from '@y0ngha/siglens-core';
import { runWithoutServerLlm } from '@/shared/lib/serverLlmPolicy';
import {
    translateCompanyDescription,
    translateCompanyNames,
} from '../koreanTranslator';

// GEMINI_API_KEY는 분석·챗과 공유하는 서버 키라 `delete process.env`로
// 지우면 같은 worker process의 sibling suite로 "키 없음"이 leak된다.
// `vi.stubEnv` + config의 `unstubEnvs: true` 조합으로 케이스마다 자동 복원.
function stubTranslatorEnv(): void {
    vi.stubEnv('GEMINI_API_KEY', 'server-api-key');
    // 기본값(gemini-3.5-flash-lite)과 다른 유효 모델을 써서 env pass-through가
    // 실제로 일어나는지 검증한다 — config.ts의 TRANSLATE_MODEL 검증이 알 수
    // 없는 값이나 타 provider 모델을 기본 모델로 폴백시키므로, 임의 문자열은
    // 그대로 통과하지 않는다.
    vi.stubEnv('TRANSLATE_MODEL', 'gemini-3.8-flash');
}

describe('translateCompanyNames', () => {
    beforeEach(() => {
        callGeminiMock.mockReset();
        stubTranslatorEnv();
    });

    it('빈 입력은 즉시 빈 객체를 반환한다', async () => {
        await expect(translateCompanyNames([])).resolves.toEqual({});
        expect(callGeminiMock).not.toHaveBeenCalled();
    });

    it('서버 키 LLM을 막은 흐름(공개 API)에서는 키가 있어도 Gemini를 부르지 않는다', async () => {
        callGeminiMock.mockResolvedValue('{"AAPL":"애플"}');
        await expect(
            runWithoutServerLlm(() =>
                translateCompanyNames([{ symbol: 'AAPL', name: 'Apple Inc.' }])
            )
        ).resolves.toEqual({});
        await expect(
            runWithoutServerLlm(() => translateCompanyDescription('A company'))
        ).resolves.toBeNull();
        expect(callGeminiMock).not.toHaveBeenCalled();
        // 대조: 감싸지 않은 웹 경로는 같은 입력으로 번역한다.
        await expect(
            translateCompanyNames([{ symbol: 'AAPL', name: 'Apple Inc.' }])
        ).resolves.toEqual({ AAPL: '애플' });
        expect(callGeminiMock).toHaveBeenCalledTimes(1);
    });

    it('GEMINI_API_KEY 가 없으면 빈 객체 반환', async () => {
        vi.stubEnv('GEMINI_API_KEY', undefined);
        await expect(
            translateCompanyNames([{ symbol: 'AAPL', name: 'Apple Inc.' }])
        ).resolves.toEqual({});
        expect(callGeminiMock).not.toHaveBeenCalled();
    });

    it('apiKey로 호출하고 번역 결과를 반환한다', async () => {
        callGeminiMock.mockResolvedValue('{"AAPL":"애플","NVDA":"엔비디아"}');
        const result = await translateCompanyNames([
            { symbol: 'AAPL', name: 'Apple Inc.' },
            { symbol: 'NVDA', name: 'NVIDIA' },
        ]);
        expect(result).toEqual({ AAPL: '애플', NVDA: '엔비디아' });
        expect(callGeminiMock).toHaveBeenCalledTimes(1);
        // 정확 일치로 단언한다 — `thinkingLevel: 0`이 조용히 빠지면 이
        // 케이스가 깨진다. 번역은 결정적 변환이라 추론을 항상 꺼야 하고,
        // config.ts가 리터럴 0을 받는 모델만 통과시킨다.
        expect(callGeminiMock).toHaveBeenCalledWith({
            apiKey: 'server-api-key',
            // 리터럴이 아니라 MODEL_SPECS에서 파생한 값과 비교한다.
            model: MODEL_SPECS['gemini-3.8-flash'].apiModelId,
            contents: expect.stringContaining('AAPL: Apple Inc.'),
            // 번역 비용이 챗 비용과 섞이지 않도록 별도 라벨로 집계된다.
            jobId: 'translate',
            thinkingLevel: 'minimal',
        });
    });

    it('마크다운 코드펜스로 감싼 JSON 응답도 파싱한다', async () => {
        // Gemini chat 어댑터는 챗봇과 공유되어 JSON 응답 모드를 걸지
        // 않는다(산문을 뱉어야 하므로). 스키마 강제가 없으므로 펜스가 붙은
        // 응답이 현실적인 경로 — parseJsonResponse의 fence-stripping이 이
        // 경로를 받아낸다.
        callGeminiMock.mockResolvedValue('```json\n{"AAPL":"애플"}\n```');
        await expect(
            translateCompanyNames([{ symbol: 'AAPL', name: 'Apple Inc.' }])
        ).resolves.toEqual({ AAPL: '애플' });
    });

    it('JSON 파싱 실패 시 빈 객체 반환', async () => {
        callGeminiMock.mockResolvedValue('not-json');
        await expect(
            translateCompanyNames([{ symbol: 'AAPL', name: 'Apple Inc.' }])
        ).resolves.toEqual({});
    });

    it('응답이 string record 가 아니면 빈 객체 반환', async () => {
        callGeminiMock.mockResolvedValue('{"AAPL":123}');
        await expect(
            translateCompanyNames([{ symbol: 'AAPL', name: 'Apple Inc.' }])
        ).resolves.toEqual({});
    });

    it('호출 실패 시 빈 객체 반환 + console.error로 진단 정보를 남긴다', async () => {
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        const boom = new Error('failed');
        callGeminiMock.mockRejectedValue(boom);

        await expect(
            translateCompanyNames([{ symbol: 'AAPL', name: 'Apple Inc.' }])
        ).resolves.toEqual({});

        // 우아한 디그레이드(빈 객체)는 유지하되, 실패가 더 이상 조용히
        // 삼켜지지 않는다는 것이 이 테스트의 핵심.
        expect(errorSpy).toHaveBeenCalledWith(
            '[koreanTranslator] translateCompanyNames failed',
            expect.objectContaining({
                model: MODEL_SPECS['gemini-3.8-flash'].apiModelId,
                entryCount: 1,
                error: boom,
            })
        );

        errorSpy.mockRestore();
    });

    it('TRANSLATE_MODEL 미설정 시 기본 모델을 사용한다', async () => {
        vi.stubEnv('TRANSLATE_MODEL', undefined);
        callGeminiMock.mockResolvedValue('{}');
        await translateCompanyNames([{ symbol: 'AAPL', name: 'Apple' }]);
        expect(callGeminiMock).toHaveBeenCalledWith(
            expect.objectContaining({
                model: MODEL_SPECS['gemini-3.5-flash-lite'].apiModelId,
            })
        );
    });
});

describe('translateCompanyDescription', () => {
    beforeEach(() => {
        callGeminiMock.mockReset();
        stubTranslatorEnv();
    });

    it('GEMINI_API_KEY 가 없으면 null 반환', async () => {
        vi.stubEnv('GEMINI_API_KEY', undefined);
        await expect(
            translateCompanyDescription('Apple designs consumer electronics.')
        ).resolves.toBeNull();
        expect(callGeminiMock).not.toHaveBeenCalled();
    });

    it('apiKey로 번역 후 결과를 반환한다', async () => {
        callGeminiMock.mockResolvedValue(
            '애플은 소비자 가전 제품을 설계합니다.'
        );
        const result = await translateCompanyDescription(
            'Apple designs consumer electronics.'
        );
        expect(result).toBe('애플은 소비자 가전 제품을 설계합니다.');
        expect(callGeminiMock).toHaveBeenCalledTimes(1);
        expect(callGeminiMock).toHaveBeenCalledWith(
            expect.objectContaining({
                apiKey: 'server-api-key',
                contents: expect.stringContaining(
                    'Apple designs consumer electronics.'
                ),
            })
        );
    });

    it('LLM 호출 실패 시 null을 반환 + console.error로 진단 정보를 남긴다', async () => {
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        const boom = new Error('failed');
        callGeminiMock.mockRejectedValue(boom);

        await expect(
            translateCompanyDescription('Description.')
        ).resolves.toBeNull();

        expect(errorSpy).toHaveBeenCalledWith(
            '[koreanTranslator] translateCompanyDescription failed',
            expect.objectContaining({
                model: MODEL_SPECS['gemini-3.8-flash'].apiModelId,
                descriptionLength: 'Description.'.length,
                error: boom,
            })
        );

        errorSpy.mockRestore();
    });

    it('빈 응답은 null로 반환한다', async () => {
        callGeminiMock.mockResolvedValue('   ');
        await expect(
            translateCompanyDescription('Description.')
        ).resolves.toBeNull();
    });
});
