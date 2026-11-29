import {
    migrateLegacyAnalysisModel,
    migrateRetiredAnalysisModel,
} from '@/features/symbol-model/lib/migrateAnalysisModel';
import {
    LOCAL_STORAGE_ANALYSIS_MODEL_KEY,
    LOCAL_STORAGE_ANALYSIS_MODEL_MIGRATION_KEY,
} from '@/shared/lib/storageKeys';

// 마이그레이션이 겨냥하는 값은 **과거에 저장됐던** ID다. 현재 레지스트리에
// 없는 문자열이라 절대 최신 모델로 바꾸면 안 된다.
const OLD_DEFAULT = 'gemini-2.5-flash-lite';
const NEW_DEFAULT = 'deepseek-v4.1-flash';

function readStored(): string | null {
    return localStorage.getItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY);
}

function isFlagSet(): boolean {
    return (
        localStorage.getItem(LOCAL_STORAGE_ANALYSIS_MODEL_MIGRATION_KEY) !==
        null
    );
}

describe('migrateLegacyAnalysisModel', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('migrates the old default (gemini-2.5-flash-lite) to the new default and sets the flag', () => {
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, OLD_DEFAULT);

        migrateLegacyAnalysisModel();

        expect(readStored()).toBe(NEW_DEFAULT);
        expect(isFlagSet()).toBe(true);
    });

    it('leaves a deliberate post-flip flash-lite choice untouched when the flag is already set', () => {
        // User deliberately picked flash-lite AFTER the flip → flag already set.
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_MIGRATION_KEY, '1');
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, OLD_DEFAULT);

        migrateLegacyAnalysisModel();

        expect(readStored()).toBe(OLD_DEFAULT);
    });

    it('leaves the new default (deepseek-v4.1-flash) unchanged and sets the flag', () => {
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, NEW_DEFAULT);

        migrateLegacyAnalysisModel();

        expect(readStored()).toBe(NEW_DEFAULT);
        expect(isFlagSet()).toBe(true);
    });

    it('leaves an unrelated stored model (gpt-6-luna) unchanged and sets the flag', () => {
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, 'gpt-6-luna');

        migrateLegacyAnalysisModel();

        expect(readStored()).toBe('gpt-6-luna');
        expect(isFlagSet()).toBe(true);
    });

    it('does NOT migrate gemini-2.5-flash (the old CHAT default, not the analysis default)', () => {
        localStorage.setItem(
            LOCAL_STORAGE_ANALYSIS_MODEL_KEY,
            'gemini-2.5-flash'
        );

        migrateLegacyAnalysisModel();

        expect(readStored()).toBe('gemini-2.5-flash');
        expect(isFlagSet()).toBe(true);
    });

    it('does not error when there is no stored value and still sets the flag', () => {
        expect(readStored()).toBeNull();

        expect(() => migrateLegacyAnalysisModel()).not.toThrow();

        expect(readStored()).toBeNull();
        expect(isFlagSet()).toBe(true);
    });

    it('is idempotent — a second call is a no-op', () => {
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, OLD_DEFAULT);

        migrateLegacyAnalysisModel();
        expect(readStored()).toBe(NEW_DEFAULT);

        // Simulate the user deliberately switching back to flash-lite after the
        // migration already ran — the second call must NOT re-migrate it.
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, OLD_DEFAULT);
        migrateLegacyAnalysisModel();

        expect(readStored()).toBe(OLD_DEFAULT);
    });

    it('no-ops under SSR (window undefined) without touching localStorage', () => {
        // The function accesses `localStorage` directly (a global), so if the SSR
        // guard did NOT return early these spies would fire. Assert they never do —
        // proving the `typeof window === 'undefined'` branch short-circuits before
        // any storage access.
        const getItemSpy = vi.spyOn(Storage.prototype, 'getItem');
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

        vi.stubGlobal('window', undefined);

        expect(() => migrateLegacyAnalysisModel()).not.toThrow();

        expect(getItemSpy).not.toHaveBeenCalled();
        expect(setItemSpy).not.toHaveBeenCalled();
    });

    it('silently no-ops when localStorage throws (SecurityError in incognito / storage-blocked browsers)', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new DOMException('Storage disabled', 'SecurityError');
        });
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

        expect(() => migrateLegacyAnalysisModel()).not.toThrow();
        expect(setItemSpy).not.toHaveBeenCalled();
    });
});

describe('migrateRetiredAnalysisModel', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('moves a stored gemini-3.7-flash to its successor gemini-3.8-flash', () => {
        localStorage.setItem(
            LOCAL_STORAGE_ANALYSIS_MODEL_KEY,
            'gemini-3.7-flash'
        );

        migrateRetiredAnalysisModel();

        expect(readStored()).toBe('gemini-3.8-flash');
    });

    it.each([
        ['claude-haiku-4-5', 'claude-haiku-5-5'],
        ['claude-sonnet-5', 'claude-sonnet-5-5'],
        ['gpt-5.6-luna', 'gpt-6-luna'],
        ['gpt-5.6-terra', 'gpt-6.2-sol'],
        ['claude-fable-5-1', 'claude-fable-5-2'],
        ['gpt-6.1-sol', 'gpt-6.2-sol'],
        ['gpt-6-astra', 'gpt-6.2-astra'],
        ['gemini-3.6-flash', 'gemini-3.5-flash-lite'],
        ['claude-opus-4-8', 'claude-opus-5-5'],
        ['claude-opus-5', 'claude-opus-5-5'],
        ['gpt-5.6-sol', 'gpt-6.2-sol'],
        ['gpt-6-sol', 'gpt-6.2-sol'],
        ['gemini-3.1-pro-preview', 'gemini-4-hydrogen'],
    ])('moves the retired %s to its successor %s', (retired, successor) => {
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, retired);

        migrateRetiredAnalysisModel();

        expect(readStored()).toBe(successor);
    });

    it('runs on every call — no one-time flag gates it', () => {
        // The legacy migration's flag must not stop this one.
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_MIGRATION_KEY, '1');
        localStorage.setItem(
            LOCAL_STORAGE_ANALYSIS_MODEL_KEY,
            'gemini-3.7-flash'
        );

        migrateRetiredAnalysisModel();

        expect(readStored()).toBe('gemini-3.8-flash');
    });

    it('leaves a live model and an empty slot untouched', () => {
        migrateRetiredAnalysisModel();
        expect(readStored()).toBeNull();

        localStorage.setItem(
            LOCAL_STORAGE_ANALYSIS_MODEL_KEY,
            'gemini-3.5-flash-lite'
        );
        migrateRetiredAnalysisModel();
        expect(readStored()).toBe('gemini-3.5-flash-lite');
    });

    it('ignores prototype member names instead of treating them as retired ids', () => {
        localStorage.setItem(LOCAL_STORAGE_ANALYSIS_MODEL_KEY, 'toString');

        migrateRetiredAnalysisModel();

        expect(readStored()).toBe('toString');
    });

    it('silently no-ops when localStorage throws', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new DOMException('Storage disabled', 'SecurityError');
        });
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

        expect(() => migrateRetiredAnalysisModel()).not.toThrow();
        expect(setItemSpy).not.toHaveBeenCalled();
    });
});
