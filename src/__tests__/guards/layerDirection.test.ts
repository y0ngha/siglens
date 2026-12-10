import { describe, expect, it } from 'vitest';
import { SCAN_TIMEOUT_MS } from './support/controlUsage';
import { buildImportGraph, type ImportEdge } from './support/importGraph';

/**
 * **레이어 방향 가드.**
 *
 * `shared < entities < features < widgets < views < app` — 아래 레이어만 import할 수 있다
 * (CLAUDE.md "Layer Dependency Rules"). oxlint `no-restricted-imports`는 `@/features/…`
 * 같은 `@/` 패턴만 보므로 `../../features/x`처럼 상대 경로로 올라가는 import는 지나친다.
 * 이 가드는 import를 **해석한 파일 경로**로 레이어를 판정해 그 틈을 막는다.
 *
 * 모든 엣지 종류(`import type`·동적 `import()` 포함)를 본다. 타입만 가져와도 아래 레이어가
 * 위 레이어의 모양을 알게 되어 의존 방향이 뒤집힌다.
 *
 * `src/` 루트의 `instrumentation*.ts`·`proxy.ts`는 Next.js 진입점이라 app 레이어로 센다.
 *
 * 위로 향하는 엣지는 `SHARED_TO_ENTITIES_EXCEPTIONS`의 정확한 목록만 허용한다
 * (`src/shared/CLAUDE.md` "의도적 예외"). 새 위반은 물론 목록에서 이미 사라진 항목도
 * 실패시켜 목록이 줄기만 하게 한다.
 */

const LAYERS = [
    'shared',
    'entities',
    'features',
    'widgets',
    'views',
    'app',
] as const;
type Layer = (typeof LAYERS)[number];

const isLayer = (segment: string | undefined): segment is Layer =>
    LAYERS.some(layer => layer === segment);

/** `src/` 기준 경로의 레이어. 레이어 디렉터리 밖(루트 진입점)은 app이다. */
const layerOf = (file: string): Layer => {
    const [first] = file.split('/');
    return isLayer(first) ? first : 'app';
};

const rank = (layer: Layer): number => LAYERS.indexOf(layer);

const isUpward = (edge: ImportEdge): boolean =>
    rank(layerOf(edge.to)) > rank(layerOf(edge.from));

interface UpwardException {
    from: string;
    to: string;
    reason: string;
}

const BYOK_GATE_REASON =
    'Tier 확인 + BYOK 검증 cross-cutting utility. 7개 entity action에서 호출되므로 entities로 옮기면 역방향 의존이 생긴다(src/shared/CLAUDE.md "의도적 예외").';

/** 문서화된 shared → entities 예외의 전부. 줄이기만 한다. */
const SHARED_TO_ENTITIES_EXCEPTIONS: readonly UpwardException[] = [
    {
        from: 'shared/lib/byokGate.ts',
        to: 'entities/api-key/api.ts',
        reason: BYOK_GATE_REASON,
    },
    {
        from: 'shared/lib/byokGate.ts',
        to: 'entities/auth/api.ts',
        reason: BYOK_GATE_REASON,
    },
    {
        from: 'shared/lib/byokGate.ts',
        to: 'entities/user-tier/lib/getUserTier.ts',
        reason: BYOK_GATE_REASON,
    },
];

const edgeKey = (edge: Pick<ImportEdge, 'from' | 'to'>): string =>
    `${edge.from} -> ${edge.to}`;

/** 위로 향하는 엣지 중 예외 목록에 없는 것. */
const unexpectedUpwardEdges = (
    edges: readonly ImportEdge[],
    exceptions: readonly UpwardException[]
): string[] => {
    const allowed = new Set(exceptions.map(edgeKey));
    return [
        ...new Set(
            edges
                .filter(isUpward)
                .map(edgeKey)
                .filter(key => !allowed.has(key))
        ),
    ].sort();
};

/** 예외 목록 항목 중 그래프에서 더는 위로 향하지 않는(사라진) 것. */
const staleExceptions = (
    edges: readonly ImportEdge[],
    exceptions: readonly UpwardException[]
): string[] => {
    const upward = new Set(edges.filter(isUpward).map(edgeKey));
    return exceptions.map(edgeKey).filter(key => !upward.has(key));
};

describe('레이어 방향', () => {
    it(
        '아래 레이어가 위 레이어를 import하지 않는다(상대 경로·type-only·동적 포함)',
        () => {
            expect(
                unexpectedUpwardEdges(
                    buildImportGraph().edges,
                    SHARED_TO_ENTITIES_EXCEPTIONS
                )
            ).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        '예외 목록의 모든 항목이 아직 위로 향하는 엣지로 남아 있다',
        () => {
            expect(
                staleExceptions(
                    buildImportGraph().edges,
                    SHARED_TO_ENTITIES_EXCEPTIONS
                )
            ).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it('예외는 shared → entities 하나뿐이다', () => {
        expect(
            SHARED_TO_ENTITIES_EXCEPTIONS.filter(
                ({ from, to }) =>
                    layerOf(from) !== 'shared' || layerOf(to) !== 'entities'
            )
        ).toEqual([]);
    });
});

describe('레이어 판정기', () => {
    const edge = (
        from: string,
        to: string,
        extra: Partial<ImportEdge> = {}
    ): ImportEdge => ({ from, to, typeOnly: false, dynamic: false, ...extra });

    it('경로의 첫 구간이 레이어이고, 루트 진입점은 app이다', () => {
        expect(layerOf('entities/a/api.ts')).toBe('entities');
        expect(layerOf('widgets/w/ui/W.tsx')).toBe('widgets');
        expect(layerOf('instrumentation.ts')).toBe('app');
        expect(layerOf('proxy.ts')).toBe('app');
        expect(layerOf('app/api/x/route.ts')).toBe('app');
    });

    it('같은 레이어와 아래 방향 엣지는 위반이 아니다', () => {
        const edges = [
            edge('features/a/x.ts', 'features/b/y.ts'),
            edge('app/page.tsx', 'shared/lib/z.ts'),
            edge('proxy.ts', 'shared/lib/z.ts'),
            edge('widgets/w/W.tsx', 'entities/e/model.ts'),
        ];
        expect(unexpectedUpwardEdges(edges, [])).toEqual([]);
    });

    it('위로 향하는 엣지는 종류와 상관없이 잡는다', () => {
        const edges = [
            edge('entities/e/lib/a.ts', 'features/f/lib/b.ts'),
            edge('shared/lib/c.ts', 'widgets/w/d.ts', { typeOnly: true }),
            edge('features/f/e.ts', 'views/v/f.ts', { dynamic: true }),
            edge('widgets/w/g.ts', 'proxy.ts'),
        ];
        expect(unexpectedUpwardEdges(edges, [])).toEqual([
            'entities/e/lib/a.ts -> features/f/lib/b.ts',
            'features/f/e.ts -> views/v/f.ts',
            'shared/lib/c.ts -> widgets/w/d.ts',
            'widgets/w/g.ts -> proxy.ts',
        ]);
    });

    it('예외 목록에 적힌 엣지만 통과시킨다', () => {
        const edges = [
            edge('shared/lib/a.ts', 'entities/e/api.ts'),
            edge('shared/lib/a.ts', 'entities/e/other.ts'),
        ];
        const exceptions = [
            {
                from: 'shared/lib/a.ts',
                to: 'entities/e/api.ts',
                reason: '시험용',
            },
        ];
        expect(unexpectedUpwardEdges(edges, exceptions)).toEqual([
            'shared/lib/a.ts -> entities/e/other.ts',
        ]);
    });

    it('더는 위로 향하지 않는 예외 항목을 낡은 항목으로 보고한다', () => {
        const exceptions = [
            {
                from: 'shared/lib/a.ts',
                to: 'entities/e/api.ts',
                reason: '시험용',
            },
        ];
        expect(staleExceptions([], exceptions)).toEqual([
            'shared/lib/a.ts -> entities/e/api.ts',
        ]);
        expect(
            staleExceptions(
                [edge('shared/lib/a.ts', 'shared/lib/b.ts')],
                exceptions
            )
        ).toEqual(['shared/lib/a.ts -> entities/e/api.ts']);
        expect(
            staleExceptions(
                [edge('shared/lib/a.ts', 'entities/e/api.ts')],
                exceptions
            )
        ).toEqual([]);
    });
});
