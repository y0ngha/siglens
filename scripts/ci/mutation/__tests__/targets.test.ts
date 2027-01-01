import { describe, expect, it } from 'vitest';
import {
    escapeGlob,
    isMutationTarget,
    isRepositoryGuard,
    planMutationRun,
    readsTargetSource,
} from '../targets.mjs';

describe('isMutationTarget', () => {
    it.each([
        'src/shared/lib/clamp.ts',
        'src/widgets/chart/Chart.tsx',
        'src/app/[locale]/[symbol]/page.tsx',
    ])('제품 코드 %s는 대상이다', rel => {
        expect(isMutationTarget(rel)).toBe(true);
    });

    it.each([
        'src/shared/lib/__tests__/clamp.test.ts',
        'src/shared/lib/clamp.test.ts',
        'src/shared/lib/clamp.spec.tsx',
        'src/entities/x/__tests__/repo.db.test.ts',
        'src/__tests__/guards/noBarrelFiles.test.ts',
        'src/__tests__/server-only-stub.ts',
        'src/__integration__/flow.test.tsx',
        'src/shared/types.d.ts',
        'src/widgets/Card.stories.tsx',
        'src/shared/__mocks__/next.ts',
        'src/shared/__fixtures__/bars.ts',
        'src/shared/test-utils/render.tsx',
    ])('테스트·타입 선언·스토리·보조 경로 %s는 대상이 아니다', rel => {
        expect(isMutationTarget(rel)).toBe(false);
    });

    it.each([
        'scripts/lib/moduleClosure.mjs',
        'e2e/fixtures/bars.ts',
        'cache-handler/index.mjs',
        'src/messages/ko.json',
        'vitest.config.ts',
    ])('src 밖이거나 ts(x)가 아닌 %s는 대상이 아니다', rel => {
        expect(isMutationTarget(rel)).toBe(false);
    });
});

describe('escapeGlob', () => {
    it('glob 문법으로 읽히는 문자를 문자 클래스로 감싼다', () => {
        expect(escapeGlob('src/app/[locale]/(group)/{a}*?.ts')).toBe(
            'src/app/[[]locale]/[(]group[)]/[{]a[}][*][?].ts'
        );
    });

    it('평범한 경로는 그대로 둔다', () => {
        expect(escapeGlob('src/shared/lib/clamp.ts')).toBe(
            'src/shared/lib/clamp.ts'
        );
    });
});

describe('readsTargetSource', () => {
    const readsFs = "import { readFileSync } from 'node:fs';\n";

    it('fs로 대상 파일 이름을 읽는 테스트를 알아본다', () => {
        const source = `${readsFs}readFileSync(path.join(root, 'src/shared/lib/clamp.ts'));`;
        expect(readsTargetSource(source, 'src/shared/lib/clamp.ts')).toBe(true);
    });

    it('fs를 읽어도 대상 이름이 안 나오면 아니다', () => {
        const source = `${readsFs}readFileSync('data.json');`;
        expect(readsTargetSource(source, 'src/shared/lib/clamp.ts')).toBe(
            false
        );
    });

    it('대상 이름이 나와도 fs를 읽지 않으면 아니다', () => {
        const source = "import { x } from '../clamp.ts';";
        expect(readsTargetSource(source, 'src/shared/lib/clamp.ts')).toBe(
            false
        );
    });

    it('이름의 일부만 겹치는 다른 파일은 대상으로 보지 않는다', () => {
        const source = `${readsFs}readFileSync('token.ts');`;
        expect(readsTargetSource(source, 'src/shared/en.ts')).toBe(false);
    });

    it('이름의 점을 아무 글자로 보지 않는다', () => {
        const source = `${readsFs}readFileSync('src/axb.ts');`;
        expect(readsTargetSource(source, 'src/a.b.ts')).toBe(false);
        expect(
            readsTargetSource(
                `${readsFs}readFileSync('src/a.b.ts');`,
                'src/a.b.ts'
            )
        ).toBe(true);
    });
});

describe('isRepositoryGuard', () => {
    it.each([
        'src/__tests__/guards/codeRules.test.ts',
        'src/__tests__/guards/support/__tests__/x.test.ts',
    ])('가드 디렉터리 아래 %s는 저장소 가드다', test => {
        expect(isRepositoryGuard(test)).toBe(true);
    });

    it.each([
        'src/__tests__/instrumentation.test.ts',
        'src/__tests__/guardsExtra.test.ts',
        'src/shared/lib/guards/__tests__/x.test.ts',
        'e2e/src/__tests__/guards/x.test.ts',
    ])('가드 디렉터리 밖 %s는 저장소 가드가 아니다', test => {
        expect(isRepositoryGuard(test)).toBe(false);
    });
});

describe('planMutationRun', () => {
    const sources: Record<string, string> = {
        'a.test.ts': 'expect(1)',
        'b.test.ts': 'expect(2)',
        'reads-a.test.ts': "readFileSync('src/a.ts')",
    };
    const readTest = (test: string): string => sources[test];

    it('대상별 테스트를 모아 합집합을 정렬해 돌려준다', () => {
        const plan = planMutationRun(
            new Map([
                ['src/a.ts', ['b.test.ts', 'a.test.ts']],
                ['src/b.ts', ['b.test.ts']],
            ]),
            readTest
        );
        expect(plan.mutate).toEqual(['src/a.ts', 'src/b.ts']);
        expect(plan.testFiles).toEqual(['a.test.ts', 'b.test.ts']);
        expect(plan.untested).toEqual([]);
    });

    it('테스트가 하나도 없는 대상은 untested로 돌린다', () => {
        const plan = planMutationRun(
            new Map([
                ['src/a.ts', ['a.test.ts']],
                ['src/c.ts', []],
            ]),
            readTest
        );
        expect(plan.mutate).toEqual(['src/a.ts']);
        expect(plan.untested).toEqual(['src/c.ts']);
    });

    it('대상 소스를 읽는 테스트는 그 대상뿐 아니라 다른 대상의 목록에서도 뺀다', () => {
        const plan = planMutationRun(
            new Map([
                ['src/a.ts', ['reads-a.test.ts', 'a.test.ts']],
                ['src/b.ts', ['reads-a.test.ts', 'b.test.ts']],
            ]),
            readTest
        );
        expect(plan.testsByTarget.get('src/b.ts')).toEqual(['b.test.ts']);
        expect(plan.testFiles).toEqual(['a.test.ts', 'b.test.ts']);
        expect(plan.sourceReadingTests).toEqual(['reads-a.test.ts']);
    });

    it('소스를 읽는 테스트만 남았던 대상은 untested가 된다', () => {
        const plan = planMutationRun(
            new Map([['src/a.ts', ['reads-a.test.ts']]]),
            readTest
        );
        expect(plan.mutate).toEqual([]);
        expect(plan.untested).toEqual(['src/a.ts']);
    });
});
