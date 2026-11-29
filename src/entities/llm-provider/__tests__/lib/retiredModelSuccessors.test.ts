import { MODEL_SPECS } from '@y0ngha/siglens-core';
import {
    RETIRED_MODEL_SUCCESSORS,
    resolveRetiredModelId,
} from '@/entities/llm-provider/lib/retiredModelSuccessors';
import { isActiveModelId } from '@/shared/lib/isActiveModelId';

describe('RETIRED_MODEL_SUCCESSORS', () => {
    it.each([...RETIRED_MODEL_SUCCESSORS])(
        '%s의 후속 %s는 활성 모델이다',
        (_retired, successor) => {
            expect(isActiveModelId(successor)).toBe(true);
        }
    );

    it.each([...RETIRED_MODEL_SUCCESSORS.keys()])(
        '키 %s는 활성 모델이 아니다',
        retired => {
            expect(isActiveModelId(retired)).toBe(false);
        }
    );
});

describe('2026-11 roster successors', () => {
    it.each([
        ['claude-fable-5-1', 'claude-fable-5-2'],
        ['gpt-6.1-sol', 'gpt-6.2-sol'],
        ['gpt-6-astra', 'gpt-6.2-astra'],
    ])('maps the retired %s to %s', (retired, successor) => {
        expect(resolveRetiredModelId(retired)).toBe(successor);
    });
});

describe('2026-11-29 roster cleanup successors', () => {
    it.each([
        ['gemini-3.6-flash', 'gemini-3.5-flash-lite'],
        ['claude-opus-4-8', 'claude-opus-5-5'],
        ['claude-opus-5', 'claude-opus-5-5'],
        ['gpt-5.6-sol', 'gpt-6.2-sol'],
        ['gpt-6-sol', 'gpt-6.2-sol'],
        ['gemini-3.1-pro-preview', 'gemini-4-hydrogen'],
        ['gpt-5.6-terra', 'gpt-6.2-sol'],
    ])('maps the retired %s to the active %s', (retired, successor) => {
        expect(isActiveModelId(retired)).toBe(false);
        expect(isActiveModelId(successor)).toBe(true);
        expect(resolveRetiredModelId(retired)).toBe(successor);
    });
});

describe('resolveRetiredModelId', () => {
    it.each([...RETIRED_MODEL_SUCCESSORS])(
        '퇴역 모델 %s를 후속 %s로 바꾼다',
        (retired, successor) => {
            expect(resolveRetiredModelId(retired)).toBe(successor);
        }
    );

    it.each(Object.keys(MODEL_SPECS))('활성 모델 %s는 그대로 둔다', id => {
        expect(resolveRetiredModelId(id)).toBe(id);
    });

    it.each(['', 'not-a-model', 'constructor', '__proto__'])(
        '모르는 값 %j는 그대로 둔다',
        id => {
            expect(resolveRetiredModelId(id)).toBe(id);
        }
    );
});
