#!/usr/bin/env node
/**
 * `yarn build` 전에 이전 빌드 산출물(`.next`)을 지운다.
 *
 * 기본은 `.next` 전체를 지운다(배포 Docker 빌드·로컬 빌드는 지금처럼 깨끗한 상태에서 빌드한다).
 * `SIGLENS_KEEP_NEXT_CACHE=1`이면 Turbopack 컴파일 캐시(`.next/cache/turbopack`)만 남긴다. CI e2e 잡이 Actions
 * cache로 복원한 것을 쓰기 위해서다(.github/workflows/e2e.yml). 이 캐시가 있으면 컴파일·타입 검사가 크게 줄어든다
 * (로컬 측정: 컴파일 35.5초 → 4.0초, 타입 검사 25.9초 → 3.3초). 같은 `.next/cache`의 데이터 캐시(`fetch-cache`)와
 * 이미지 캐시는 지운다 — 이전 빌드가 받은 데이터가 이번 prerender 결과에 섞이면 안 된다.
 *
 * yarn의 내장 셸은 `if`·`find`를 지원하지 않아 Node로 둔다.
 */
import { readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NEXT_DIR = '.next';
/** keepCache일 때 남기는 경로(`.next` 기준). 각 단계의 형제는 지운다: `.next/*` 중 cache만, `.next/cache/*` 중 turbopack만. */
const KEEP_PATH = ['cache', 'turbopack'];

/** 디렉터리 항목 이름. 없으면 빈 목록. */
const entriesOf = dir => {
    try {
        return readdirSync(dir);
    } catch {
        return [];
    }
};

export function clearNextBuild({
    root = process.cwd(),
    keepCache = false,
} = {}) {
    const dir = path.join(root, NEXT_DIR);
    if (!keepCache) {
        rmSync(dir, { recursive: true, force: true });
        return;
    }
    KEEP_PATH.forEach((keep, depth) => {
        const parent = path.join(dir, ...KEEP_PATH.slice(0, depth));
        for (const entry of entriesOf(parent).filter(name => name !== keep))
            rmSync(path.join(parent, entry), { recursive: true, force: true });
    });
}

/** CLI가 환경 변수로 정하는 동작. 값이 정확히 '1'일 때만 남긴다. */
export const keepCacheFromEnv = env => env.SIGLENS_KEEP_NEXT_CACHE === '1';

if (
    process.argv[1] &&
    path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
    clearNextBuild({ keepCache: keepCacheFromEnv(process.env) });
