import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCAN_TIMEOUT_MS } from './support/controlUsage';
import {
    buildImportGraph,
    cycleEdges,
    extractImports,
    type ImportEdge,
    isProductionSource,
    SRC,
    stronglyConnectedComponents,
} from './support/importGraph';

/**
 * **순환 import 회귀 가드.**
 *
 * 레이어 방향 규칙(oxlint `no-restricted-imports`)은 서로 다른 레이어 사이의
 * 순환만 막는다. 같은 레이어 안에서는 entities끼리·features끼리 cross-import를
 * 허용하므로(CLAUDE.md "Layer Dependency Rules") 순환이 생길 수 있는데, 지금까지
 * 그것을 보는 장치가 없었다.
 *
 * 두 단위로 본다.
 *
 * - **파일 단위 런타임 순환**: `import type`과 동적 `import()`를 뺀 그래프. 모듈
 *   평가 순서가 꼬여 TDZ·`undefined` import가 날 수 있는 순환이다.
 * - **슬라이스 단위 순환**(entities·features): 파일로는 순환이 아니어도 슬라이스끼리
 *   서로를 참조하면 둘을 따로 고치거나 옮길 수 없다. `import type`만 뺀다.
 *   cross-import를 허용하는 두 레이어만 본다. `shared`는 내부 슬라이스 간 import가
 *   허용되고 `shared → entities`는 문서화된 예외라(src/shared/CLAUDE.md) 여기서 다루지 않는다.
 *
 * 위 두 가드에 더해 더 엄격한 세 단위를 같이 본다.
 *
 * - **슬라이스 단위 순환, `import type` 포함**: 타입만 오가도 슬라이스끼리 서로를
 *   알아야 하므로 둘 중 하나만 옮기거나 바꿀 수 없다. 런타임에 사라진다고 결합이
 *   사라지지 않는다.
 * - **파일 단위 순환, 동적 `import()`·`require()` 포함**(`import type`만 뺌): 지연 로드라
 *   평가 순서 문제는 없지만 파일끼리 서로를 알아야 한다는 점은 같다. 정말 필요한
 *   곳만 `ALLOWED_DYNAMIC_CYCLE_EDGES`에 사유와 함께 적는다.
 * - **파일 단위 순환, `import type` 포함**: 모든 엣지. 타입 순환도 둘을 함께 읽어야 하고,
 *   한쪽 타입을 바꾸면 반대쪽이 연쇄로 깨진다. 공유 타입은 양쪽이 import하는 별도
 *   파일(`types.ts`·`model.ts`)로 내려 끊는다.
 *
 * 전부 **0건**이어야 통과한다. 런타임 정적 순환·타입 포함 순환에는 허용 목록이 없다 —
 * 순환이 생기면 그 자리에서 끊는다(공용 코드를 아래 레이어나 별도 파일로 내리는 것이
 * 보통의 해법이다).
 */

const runtimeStatic = (edge: ImportEdge): boolean =>
    !edge.typeOnly && !edge.dynamic;
const runtime = (edge: ImportEdge): boolean => !edge.typeOnly;

const fileKey = (file: string): string => file;

interface AllowedDynamicCycleEdge {
    from: string;
    to: string;
    /** 왜 이 지연 로드 순환을 끊지 못하는가. */
    reason: string;
}

/**
 * 동적 `import()`·`require()`가 만드는 파일 순환 중 의도적으로 남겨 두는 엣지.
 * 지금은 없다. 항목은 그래프에 **동적 엣지로** 실제 존재해야 한다 — 사라졌거나 정적
 * import로 바뀌었으면 {@link staleDynamicAllowances}가 잡아 목록을 줄이게 한다.
 */
const ALLOWED_DYNAMIC_CYCLE_EDGES: readonly AllowedDynamicCycleEdge[] = [];

const sameEdge = (
    edge: ImportEdge,
    allowed: Pick<AllowedDynamicCycleEdge, 'from' | 'to'>
): boolean => edge.from === allowed.from && edge.to === allowed.to;

/** 허용 항목 중 그래프에 동적(비타입) 엣지로 존재하지 않는 것. */
const staleDynamicAllowances = (
    edges: readonly ImportEdge[],
    allowances: readonly AllowedDynamicCycleEdge[]
): string[] =>
    allowances
        .filter(
            allowed =>
                !edges.some(
                    edge =>
                        edge.dynamic &&
                        !edge.typeOnly &&
                        sameEdge(edge, allowed)
                )
        )
        .map(allowed => `${allowed.from} -> ${allowed.to}`);

/** 허용된 동적 엣지를 뺀다(같은 쌍의 정적 엣지는 남긴다). */
const withoutAllowedDynamicEdges = (
    edges: readonly ImportEdge[],
    allowances: readonly AllowedDynamicCycleEdge[]
): ImportEdge[] =>
    edges.filter(
        edge =>
            !(
                edge.dynamic &&
                allowances.some(allowed => sameEdge(edge, allowed))
            )
    );

/** `git ls-files`가 아는 `src/` 프로덕션 소스(추적 + 아직 추적 전인 새 파일, 삭제된 파일 제외). */
const gitProductionSources = (): string[] => {
    const out = execFileSync(
        'git',
        [
            'ls-files',
            '--cached',
            '--others',
            '--exclude-standard',
            '-z',
            '--',
            'src',
        ],
        { cwd: path.resolve(SRC, '..'), encoding: 'utf8', maxBuffer: 1 << 26 }
    );
    return [
        ...new Set(
            out
                .split('\0')
                .filter(Boolean)
                .filter(file => existsSync(path.resolve(SRC, '..', file)))
                .map(file => file.slice('src/'.length))
                .filter(isProductionSource)
        ),
    ].sort();
};

/**
 * `src/` 기준 경로 중 `.gitignore`가 무시하는 것. 로컬 전용 디렉터리(`src/app/dev/` 등)는 순회에는
 * 잡히지만 git 목록에는 없으므로, 대조 전에 순회 쪽에서 뺀다. CI 체크아웃에는 이런 파일이 없다.
 */
const gitIgnoredSources = (files: readonly string[]): Set<string> => {
    // check-ignore는 무시된 경로가 하나도 없으면 종료 코드 1로 끝난다(오류가 아니다).
    const result = spawnSync('git', ['check-ignore', '--stdin', '-z'], {
        cwd: path.resolve(SRC, '..'),
        input: files.map(file => `src/${file}`).join('\0'),
        encoding: 'utf8',
        maxBuffer: 1 << 26,
    });
    if (result.status !== 0 && result.status !== 1)
        throw new Error(`git check-ignore 실패: ${result.stderr}`);
    return new Set(
        result.stdout
            .split('\0')
            .filter(Boolean)
            .map(file => file.slice('src/'.length))
    );
};

/** `entities/<slice>/…`·`features/<slice>/…` → `entities/<slice>`. 그 밖은 버린다. */
const sliceKey = (file: string): string | null => {
    const [layer, slice, rest] = file.split('/');
    if ((layer === 'entities' || layer === 'features') && slice && rest)
        return `${layer}/${slice}`;
    return null;
};

describe('순환 import', () => {
    it(
        '측정이 무너지지 않았다 — 내부 import가 전부 파일로 해석된다',
        () => {
            // 해석기가 깨지면 엣지가 사라지고 순환도 함께 사라져, 아래 가드가
            // "순환 없음"으로 통과한다. 해석 실패를 0으로 고정해 그 경로를 막는다.
            const { files, edges, unresolved } = buildImportGraph();
            expect(unresolved).toEqual([]);
            expect(files.length).toBeGreaterThan(0);
            expect(edges.length).toBeGreaterThan(files.length);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '모든 파일이 오류 없이 파싱된다',
        () => {
            // 오류를 복구한 AST에서는 import 노드가 빠질 수 있다.
            expect(buildImportGraph().parseErrors).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '그래프의 파일 목록이 git이 아는 프로덕션 소스와 같다',
        () => {
            // 디렉터리 순회가 일부를 놓치면 그 파일의 엣지와 순환이 통째로 사라진다.
            // 순회와 무관한 출처(`git ls-files`)와 대조해 그래프가 줄어드는 경로를 막는다.
            const git = gitProductionSources();
            expect(git.length).toBeGreaterThan(1000);
            const walked = buildImportGraph().files;
            const ignored = gitIgnoredSources(walked);
            expect(walked.filter(file => !ignored.has(file))).toEqual(git);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '파일 단위 런타임 순환이 없다',
        () => {
            const current = cycleEdges(
                buildImportGraph().edges.filter(runtimeStatic),
                fileKey
            );
            expect(current).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '슬라이스 단위 순환(entities·features)이 없다',
        () => {
            const current = cycleEdges(
                buildImportGraph().edges.filter(runtime),
                sliceKey
            );
            expect(current).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );
});

describe('엄격한 순환 가드', () => {
    it(
        '슬라이스 단위 순환(entities·features)이 type-only 엣지를 포함해도 없다',
        () => {
            expect(cycleEdges(buildImportGraph().edges, sliceKey)).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '허용 목록의 동적 엣지가 그래프에 그대로 남아 있다',
        () => {
            expect(
                staleDynamicAllowances(
                    buildImportGraph().edges,
                    ALLOWED_DYNAMIC_CYCLE_EDGES
                )
            ).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '파일 단위 순환이 동적 import를 포함해도 없다(허용 목록 제외)',
        () => {
            const edges = withoutAllowedDynamicEdges(
                buildImportGraph().edges.filter(runtime),
                ALLOWED_DYNAMIC_CYCLE_EDGES
            );
            expect(cycleEdges(edges, fileKey)).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '파일 단위 순환이 type-only 엣지를 포함해도 없다',
        () => {
            expect(cycleEdges(buildImportGraph().edges, fileKey)).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );
});

describe('순환 검출기', () => {
    it('require()를 지연 엣지로 센다', () => {
        expect(
            extractImports('a.ts', "const x = () => require('./fake');").records
        ).toEqual([
            {
                specifier: './fake',
                typeOnly: false,
                dynamic: true,
                lazyChunk: false,
                names: ['*'],
                line: 1,
            },
        ]);
    });

    it('복구한 파싱 오류를 돌려준다', () => {
        expect(
            extractImports('a.ts', 'let a = 1;\nlet a = 2;').errors
        ).not.toEqual([]);
    });

    const edge = (
        from: string,
        to: string,
        extra: Partial<ImportEdge> = {}
    ): ImportEdge => ({ from, to, typeOnly: false, dynamic: false, ...extra });

    it('세 파일 순환의 엣지를 모두 찾고, 순환 밖 엣지는 뺀다', () => {
        const edges = [
            edge('a.ts', 'b.ts'),
            edge('b.ts', 'c.ts'),
            edge('c.ts', 'a.ts'),
            edge('c.ts', 'd.ts'),
        ];
        expect(cycleEdges(edges, fileKey)).toEqual([
            'a.ts -> b.ts',
            'b.ts -> c.ts',
            'c.ts -> a.ts',
        ]);
    });

    it('type-only·동적 엣지를 걸러 낸 그래프에서는 순환이 사라진다', () => {
        const edges = [
            edge('a.ts', 'b.ts'),
            edge('b.ts', 'a.ts', { typeOnly: true }),
            edge('c.ts', 'd.ts'),
            edge('d.ts', 'c.ts', { dynamic: true }),
        ];
        expect(cycleEdges(edges.filter(runtimeStatic), fileKey)).toEqual([]);
        expect(cycleEdges(edges, fileKey)).toHaveLength(4);
    });

    it('슬라이스 단위로 묶으면 파일로는 순환이 아닌 상호 참조도 잡는다', () => {
        const edges = [
            edge('features/a/ui/A.tsx', 'features/b/lib/b.ts'),
            edge('features/b/ui/B.tsx', 'features/a/lib/a.ts'),
        ];
        expect(cycleEdges(edges, fileKey)).toEqual([]);
        expect(cycleEdges(edges, sliceKey)).toEqual([
            'features/a -> features/b',
            'features/b -> features/a',
        ]);
    });

    it('type-only 순환은 타입 포함 그래프에서만 잡힌다', () => {
        const edges = [
            edge('a.ts', 'b.ts'),
            edge('b.ts', 'a.ts', { typeOnly: true }),
        ];
        expect(cycleEdges(edges.filter(runtime), fileKey)).toEqual([]);
        expect(cycleEdges(edges, fileKey)).toEqual([
            'a.ts -> b.ts',
            'b.ts -> a.ts',
        ]);
    });

    it('슬라이스 단위로는 type-only 엣지만으로 이룬 상호 참조도 잡는다', () => {
        const edges = [
            edge('entities/a/lib/a.ts', 'entities/b/model.ts'),
            edge('entities/b/lib/b.ts', 'entities/a/model.ts', {
                typeOnly: true,
            }),
        ];
        expect(cycleEdges(edges.filter(runtime), sliceKey)).toEqual([]);
        expect(cycleEdges(edges, sliceKey)).toEqual([
            'entities/a -> entities/b',
            'entities/b -> entities/a',
        ]);
    });

    describe('동적 순환 허용 목록', () => {
        const allowed = [{ from: 'c.ts', to: 'd.ts', reason: '시험용' }];

        it('허용한 동적 엣지는 순환 검사에서 빠진다', () => {
            const edges = [
                edge('c.ts', 'd.ts', { dynamic: true }),
                edge('d.ts', 'c.ts'),
            ];
            expect(cycleEdges(edges, fileKey)).toHaveLength(2);
            expect(
                cycleEdges(withoutAllowedDynamicEdges(edges, allowed), fileKey)
            ).toEqual([]);
            expect(staleDynamicAllowances(edges, allowed)).toEqual([]);
        });

        it('허용 목록에 없는 동적 엣지는 계속 순환으로 잡힌다', () => {
            const edges = [
                edge('x.ts', 'y.ts', { dynamic: true }),
                edge('y.ts', 'x.ts'),
            ];
            expect(
                cycleEdges(withoutAllowedDynamicEdges(edges, allowed), fileKey)
            ).toHaveLength(2);
        });

        it('같은 쌍의 정적 엣지는 허용으로 가려지지 않는다', () => {
            const edges = [edge('c.ts', 'd.ts'), edge('d.ts', 'c.ts')];
            expect(
                cycleEdges(withoutAllowedDynamicEdges(edges, allowed), fileKey)
            ).toHaveLength(2);
        });

        it('엣지가 사라졌거나 정적 import로 바뀐 항목은 낡은 항목으로 보고한다', () => {
            expect(staleDynamicAllowances([], allowed)).toEqual([
                'c.ts -> d.ts',
            ]);
            expect(
                staleDynamicAllowances([edge('c.ts', 'd.ts')], allowed)
            ).toEqual(['c.ts -> d.ts']);
            expect(
                staleDynamicAllowances(
                    [edge('c.ts', 'd.ts', { typeOnly: true, dynamic: true })],
                    allowed
                )
            ).toEqual(['c.ts -> d.ts']);
        });
    });

    it('SCC는 크기 2 이상만 돌려준다(자기 자신만 있는 노드는 순환이 아니다)', () => {
        const adjacency = new Map([
            ['a', ['b']],
            ['b', ['a']],
            ['c', ['d']],
        ]);
        expect(stronglyConnectedComponents(adjacency)).toEqual([['a', 'b']]);
    });
});
