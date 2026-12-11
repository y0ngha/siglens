/** `scripts/explainer/generateAll.ts`의 명령줄 인자를 읽는다. 모르는 인자·키는 던진다(오타로 일부만 도는 일을 막는다). */
export interface GenerateAllArgs {
    /** 이 키의 주제만 돈다. 없으면 목록 전체. */
    readonly only: ReadonlySet<string> | undefined;
    /** 검토 파일을 쓸 디렉터리(`.gitignore`에 올라 있는 곳이 기본이다). */
    readonly reviewDir: string;
    /** 모델도 쓰기도 부르지 않고 계획(쓸 주제·건너뛸 주제, 새 글 뒤 단계)만 찍는다. */
    readonly dryRun: boolean;
    /** 원격 DB에 쓴 뒤의 무효화·퍼지·IndexNow 단계를 건너뛴다. */
    readonly skipPost: boolean;
}

export const DEFAULT_REVIEW_DIR = '.explainer-review';

export function parseGenerateAllArgs(
    argv: readonly string[],
    knownKeys: readonly string[]
): GenerateAllArgs {
    let only: Set<string> | undefined;
    let reviewDir = DEFAULT_REVIEW_DIR;
    let dryRun = false;
    let skipPost = false;
    for (let index = 0; index < argv.length; index += 1) {
        const flag = argv[index];
        if (flag === '--dry-run') {
            dryRun = true;
            continue;
        }
        if (flag === '--skip-post') {
            skipPost = true;
            continue;
        }
        const value = argv[index + 1];
        if (flag === '--only' || flag === '--review-dir') {
            if (value === undefined || value.startsWith('--'))
                throw new Error(`${flag} needs a value`);
            index += 1;
            if (flag === '--only') {
                const keys = value.split(',').filter(key => key !== '');
                const unknown = keys.filter(key => !knownKeys.includes(key));
                if (unknown.length > 0)
                    throw new Error(`unknown topic key: ${unknown.join(', ')}`);
                only = new Set(keys);
            } else reviewDir = value;
            continue;
        }
        throw new Error(`unknown argument: ${flag}`);
    }
    return { only, reviewDir, dryRun, skipPost };
}
