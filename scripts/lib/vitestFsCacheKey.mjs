/**
 * vitest 모듈 변환 캐시(`fsModuleCache`)의 키에 **import 해석 결과**와 **설치 지문**을 섞는 플러그인.
 *
 * vitest의 캐시 키는 `모듈 id + 그 모듈의 소스 + 설정 해시`다. 그런데 저장되는 값은 Vite가 import 지정자를
 * 이미 해석한 경로로 바꿔 놓은 변환 결과다:
 *
 *   import { x } from './lib/x';   →   await __vite_ssr_import__("/…/src/…/lib/x.ts")
 *
 * 값은 다른 파일의 배치에 기대는데 키는 그것을 담지 않는다. 그래서 import하는 쪽 소스는 그대로 두고 import
 * 되는 파일만 옮기면(`x.ts` → `x/index.ts`) 키가 같아 낡은 해석 결과가 재사용된다. 그 자리에 파일이 없으면
 * "Cannot find module"로 죽고, 우연히 다른 파일이 있으면 조용히 엉뚱한 모듈로 돈다. 캐시를 실행 사이에
 * 이어 쓰기(CI의 Actions cache) 시작하면 생기는 문제라, 이어 쓰는 것과 함께 막는다.
 *
 * - 저장소 파일: 모든 import 지정자와 그 해석 결과(`moduleClosure.mjs`, verdict cache와 같은 해석기)를 키에 넣는다.
 * - 모든 모듈: 설치 지문(`node_modules/.yarn-state.yml` 내용 해시)을 넣는다. 변환 결과에는 패키지의 설치
 *   경로가 박히는데, vitest 자체는 이것을 lockfile 해시 메타데이터 하나로만 지킨다.
 * - 키를 건전하게 만들 수 없으면(지문을 못 읽음, 예외) 그 모듈을 캐시하지 않는다. 느린 쪽이 틀린 쪽보다 낫다.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
    createResolver,
    extractSpecifiers,
    hasOpaqueLoad,
} from './moduleClosure.mjs';

/** 키 생성기가 이 값을 돌려주면 vitest는 그 모듈을 캐시하지 않는다. */
export const CACHE_KEY_BAILOUT = false;

/** 저장소 루트 기준 posix 경로. 가상 모듈·node_modules·저장소 밖이면 `null`. */
export function toRepoModulePath(moduleId, root) {
    if (
        typeof moduleId !== 'string' ||
        moduleId === '' ||
        moduleId.includes('\0')
    )
        return null;
    const file = moduleId.replace(/[?#].*$/, '');
    if (!path.isAbsolute(file)) return null;
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (relative === '' || relative === '..' || relative.startsWith('../'))
        return null;
    return relative.split('/').includes('node_modules') ? null : relative;
}

/** 지정자와 해석 결과를 정렬된 문자열로. 해석 실패(`null`)·외부(`undefined`)도 그 자체로 키의 일부다. */
export function importResolutionKey(rel, source, resolve) {
    return extractSpecifiers(source)
        .map(specifier => `\n${specifier}=${String(resolve(specifier, rel))}`)
        .join('');
}

export function readInstallFingerprint(root) {
    try {
        return createHash('sha256')
            .update(
                readFileSync(path.join(root, 'node_modules/.yarn-state.yml'))
            )
            .digest('hex')
            .slice(0, 16);
    } catch {
        return null;
    }
}

export function createFsModuleCacheKeyPlugin({ root }) {
    const resolve = createResolver(root);
    let fingerprint;
    const generateCacheKey = ({ id, sourceCode }) => {
        try {
            if (fingerprint === undefined)
                fingerprint = readInstallFingerprint(root);
            if (fingerprint === null) return CACHE_KEY_BAILOUT;
            const installKey = `install:${fingerprint}`;
            const rel = toRepoModulePath(id, root);
            if (rel === null) return installKey;
            // 경로를 정할 수 없는 동적 import가 있으면 의존을 키에 다 담을 수 없다. 캐시하지 않는다.
            if (hasOpaqueLoad(sourceCode)) return CACHE_KEY_BAILOUT;
            return installKey + importResolutionKey(rel, sourceCode, resolve);
        } catch {
            return CACHE_KEY_BAILOUT;
        }
    };
    return {
        name: 'siglens:vitest-fs-cache-key',
        configureVitest(context) {
            context.defineCacheKeyGenerator(generateCacheKey);
        },
    };
}
