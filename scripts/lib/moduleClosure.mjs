/**
 * 저장소 파일의 import 지정자를 뽑아 파일로 해석하고, 한 파일에서 닿는 파일 전체(closure)를 계산한다.
 *
 * 두 곳이 같은 규칙을 쓴다. 해석기를 따로 두면 한쪽만 고쳐져 판정이 갈린다.
 *  - vitest 모듈 변환 캐시의 키(`vitestFsCacheKey.mjs`): 모듈이 import하는 파일의 **해석 결과**를 키에 섞는다.
 *  - 단위 테스트 판정 캐시(`scripts/ci/test-verdicts.mjs`): 테스트 파일의 closure 내용을 키로 삼는다.
 *
 * 파서가 아니라 정규식으로 뽑는다. 의존성 없이 Node만으로 돌아야 하고(CI의 계획 잡), 빨라야 한다
 * (3천여 개 테스트의 closure를 2~3초에 계산한다). 주석·문자열 속 import까지 세는 **과포함**은 키를 넓혀
 * 캐시 적중만 줄일 뿐 판정을 틀리게 하지 않는다. 빠뜨리는 쪽이 위험하므로, 경로를 정할 수 없는 동적
 * import처럼 애매한 형태는 사유(`reasons`)로 드러내 호출 측이 캐시하지 않게 한다.
 *
 * (src/__tests__/guards/support/importGraph.ts는 babel로 정확한 그래프를 만든다 — 순환·레이어 가드가
 * 쓰는 것이고, 여기는 키 계산용이라 목적이 다르다.)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const RESOLVE_SUFFIXES = [
    '',
    '.ts',
    '.tsx',
    '.mts',
    '.mjs',
    '.cts',
    '.cjs',
    '.js',
    '.jsx',
    '.json',
    '/index.ts',
    '/index.tsx',
    '/index.mts',
    '/index.mjs',
    '/index.js',
];

/**
 * vitest.config.ts의 alias 중 저장소 파일을 가리키는 것. 바꾸면 vitest.config.ts와 함께 바꾼다
 * (moduleClosure 단위 테스트가 두 곳이 같은지 확인한다).
 */
export const TEST_ALIASES = {
    'next-intl/config': 'src/shared/test-utils/nextIntlTestConfig.ts',
    'server-only': 'src/__tests__/server-only-stub.ts',
};

const SPECIFIER_PATTERNS = [
    // import … from 'x' / export … from 'x' (여러 줄 포함)
    // 목록 안 주석의 따옴표(`// it's`)에 끊기지 않게 세미콜론 전까지 본다.
    /\b(?:import|export)\s[^;]*?\bfrom\s*['"]([^'"]+)['"]/g,
    // 부수효과 import 'x'
    /\bimport\s*['"]([^'"]+)['"]/g,
    // import('x'), require('x')
    // 인자 앞 주석(`import(/* webpackChunkName: "x" */ './x')`)을 건너뛴다.
    /\bimport\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)*['"]([^'"]+)['"]\s*[,)]/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    // vi.mock('x') 등: 목 factory가 importOriginal로 원본을 읽는다.
    // 타입 인자(`vi.importActual<typeof X>('…')`)도 허용한다.
    /\bvi\s*\.\s*(?:mock|doMock|unmock|importActual|importMock)\s*(?:<[^()]*>)?\s*\(\s*['"]([^'"]+)['"]/g,
    // new URL('./x', import.meta.url)
    /\bnew\s+URL\s*\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g,
];

/** 템플릿 문자열 import: `import(\`./dir/${x}.json\`)`. */
const TEMPLATE_IMPORT = /\bimport\s*\(\s*`([^`]*)`/g;
/** 문자열 리터럴이 아닌 인자를 받는 import()·require(). */
const OPAQUE_LOAD =
    /\b(?:import|require)\s*\(\s*(?:\/\*[\s\S]*?\*\/\s*)*(?![\s'"`)]|\/\*)/;

/** 경로를 정할 수 없는 import()·require()가 있는가. 그런 모듈의 의존은 지정자로 다 알 수 없다. */
export const hasOpaqueLoad = source => OPAQUE_LOAD.test(source);

/** closure 안에 있으면 그 파일이 import 그래프 밖의 입력을 읽을 수 있다. */
const UNTRACKED_INPUT_PATTERNS = [
    /\bfrom\s*['"](?:node:)?(?:fs|fs\/promises|child_process)['"]/,
    /\brequire\s*\(\s*['"](?:node:)?(?:fs|fs\/promises|child_process)['"]\s*\)/,
    /\bimport\s*\(\s*['"](?:node:)?(?:fs|fs\/promises|child_process)['"]\s*\)/,
    /\bprocess\.cwd\s*\(/,
    /\bimport\.meta\.glob\b/,
];

const toPosix = p => p.split(path.sep).join('/');

const isExistingFile = absolute => {
    try {
        return statSync(absolute).isFile();
    } catch {
        return false;
    }
};

/** 디렉터리 항목 이름. 없거나 읽을 수 없으면 `null`. */
const readDirNames = dir => {
    try {
        return readdirSync(dir);
    } catch {
        return null;
    }
};

/** 소스에 적힌 리터럴 import 지정자(중복 제거, 정렬). */
export function extractSpecifiers(source) {
    const found = new Set();
    for (const pattern of SPECIFIER_PATTERNS) {
        for (const match of source.matchAll(pattern)) found.add(match[1]);
    }
    for (const match of source.matchAll(TEMPLATE_IMPORT)) {
        if (!match[1].includes('${')) found.add(match[1]);
    }
    return [...found].sort();
}

/**
 * 저장소 루트 기준 경로로 해석하는 함수를 만든다. 외부 패키지면 `undefined`, 내부(`@/`·`@e2e/`·상대경로·
 * 테스트 alias)인데 파일을 못 찾으면 `null`. 파일 존재 확인은 실행 동안 캐시한다.
 */
export function createResolver(root) {
    const fileCache = new Map();
    const isFile = absolute => {
        const hit = fileCache.get(absolute);
        if (hit !== undefined) return hit;
        const exists = isExistingFile(absolute);
        fileCache.set(absolute, exists);
        return exists;
    };
    return function resolve(specifier, fromRel) {
        const clean = specifier.replace(/[?#].*$/, '');
        if (Object.hasOwn(TEST_ALIASES, clean)) return TEST_ALIASES[clean];
        let base;
        if (clean.startsWith('@/'))
            base = path.join(root, 'src', clean.slice(2));
        else if (clean.startsWith('@e2e/'))
            base = path.join(root, 'e2e', clean.slice('@e2e/'.length));
        else if (clean.startsWith('.'))
            base = path.resolve(root, path.dirname(fromRel), clean);
        else return undefined;
        for (const candidate of [base, base.replace(/\.js$/, '')]) {
            for (const suffix of RESOLVE_SUFFIXES) {
                if (isFile(candidate + suffix))
                    return toPosix(path.relative(root, candidate + suffix));
            }
        }
        return null;
    };
}

/** 템플릿 import의 고정 접두사 디렉터리에서 접미사가 맞는 파일 전부. 정할 수 없으면 `null`. */
function expandTemplate(template, fromRel, root) {
    const prefix = template.slice(0, template.indexOf('${'));
    const suffix = template.slice(template.lastIndexOf('}') + 1);
    // 접미사에 확장자가 없으면(`./locales/${x}`) 디렉터리나 확장자 생략 파일을 가리킬 수 있어 정할 수 없다.
    if (
        !prefix.includes('/') ||
        suffix.includes('/') ||
        !/\.[A-Za-z0-9]+$/.test(suffix)
    )
        return null;
    const dirSpecifier = prefix.slice(0, prefix.lastIndexOf('/'));
    const namePrefix = prefix.slice(prefix.lastIndexOf('/') + 1);
    let dir;
    if (dirSpecifier.startsWith('@/'))
        dir = path.join(root, 'src', dirSpecifier.slice(2));
    else if (dirSpecifier.startsWith('.'))
        dir = path.resolve(root, path.dirname(fromRel), dirSpecifier);
    else return null;
    const names = readDirNames(dir);
    if (names === null) return null;
    return names
        .filter(name => name.startsWith(namePrefix) && name.endsWith(suffix))
        .map(name => path.join(dir, name))
        .filter(file => statSync(file).isFile())
        .map(file => toPosix(path.relative(root, file)))
        .sort();
}

/**
 * 파일 하나의 내부 의존 파일, 해석하지 못한 내부 지정자, 키가 담지 못하는 입력(사유)을 돌려준다.
 *
 * 해석하지 못한 지정자는 사유가 아니다. 주석·문자열 속 가짜 import일 수 있고, 진짜 import라면 그 모듈을
 * 불러오는 순간 실패한다. 호출 측은 이것을 키에 표식으로 넣는다 — 나중에 그 파일이 생기면 해석에 성공해
 * 의존 목록이 바뀌므로 키도 바뀐다.
 */
export function scanSource(rel, source, resolve, root) {
    const deps = new Set();
    const unresolved = new Set();
    const reasons = [];
    for (const specifier of extractSpecifiers(source)) {
        const target = resolve(specifier, rel);
        if (target === null) unresolved.add(specifier);
        else if (target !== undefined) deps.add(target);
    }
    for (const match of source.matchAll(TEMPLATE_IMPORT)) {
        if (!match[1].includes('${')) continue;
        const files = expandTemplate(match[1], rel, root);
        if (files === null)
            reasons.push(`opaque template import \`${match[1]}\``);
        else files.forEach(file => deps.add(file));
    }
    if (hasOpaqueLoad(source)) reasons.push('non-literal import()/require()');
    for (const pattern of UNTRACKED_INPUT_PATTERNS) {
        if (pattern.test(source))
            reasons.push(
                `reads input outside the import graph (${pattern.source})`
            );
    }
    return {
        deps: [...deps].sort(),
        unresolved: [...unresolved].sort(),
        reasons,
    };
}

const CODE_FILE = /\.(?:[cm]?[jt]sx?)$/;

/**
 * 파일 단위 그래프를 게으르게 쌓으며 closure를 계산한다. 같은 실행 안에서는 파일이 바뀌지 않는다고 보고
 * 내용·스캔·closure를 캐시한다.
 */
export function createClosureIndex(root) {
    const resolve = createResolver(root);
    const contents = new Map();
    const scans = new Map();
    const closures = new Map();
    const read = rel => {
        let hit = contents.get(rel);
        if (hit === undefined) {
            hit = readFileSync(path.join(root, rel));
            contents.set(rel, hit);
        }
        return hit;
    };
    const scan = rel => {
        let hit = scans.get(rel);
        if (!hit) {
            hit = CODE_FILE.test(rel)
                ? scanSource(rel, read(rel).toString('utf8'), resolve, root)
                : { deps: [], unresolved: [], reasons: [] };
            scans.set(rel, hit);
        }
        return hit;
    };
    /** `rel`(포함)에서 닿는 파일 전부, 해석 실패 표식, 사유. 순환에 안전하다. */
    const closure = rel => {
        const hit = closures.get(rel);
        if (hit) return hit;
        const seen = new Set([rel]);
        const stack = [rel];
        const unresolved = [];
        const reasons = [];
        while (stack.length > 0) {
            const current = stack.pop();
            const result = scan(current);
            result.reasons.forEach(reason =>
                reasons.push(`${current}: ${reason}`)
            );
            result.unresolved.forEach(s =>
                unresolved.push(`${current} -> ${s}`)
            );
            for (const dep of result.deps) {
                if (!seen.has(dep)) {
                    seen.add(dep);
                    stack.push(dep);
                }
            }
        }
        const value = {
            files: [...seen].sort(),
            unresolved: unresolved.sort(),
            reasons: reasons.sort(),
        };
        closures.set(rel, value);
        return value;
    };
    return { resolve, read, scan, closure };
}
