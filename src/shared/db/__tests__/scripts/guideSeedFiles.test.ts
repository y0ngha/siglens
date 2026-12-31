import path from 'path';
import { loadGuideSeed } from '@/../db/scripts/lib/guideSeed';
import { LOCALES } from '@/shared/i18n/locales';
import { guideNamesOf } from '@/shared/lib/guideSearch';

const loadRealSeed = () =>
    loadGuideSeed(path.resolve(process.cwd(), 'db/seeds/guide'));

describe('db/seeds/guide (real files)', () => {
    it('모든 시드가 파싱·검증을 통과한다 (ko 필수, related·about 유효, 카테고리 일치, howto 규칙)', async () => {
        const seed = await loadRealSeed();

        expect(seed.entries).toHaveLength(107);
    });

    // 이름이 같은 글을 답으로 쓰는 조회(`get_guide`)에서 겹친 이름은 카탈로그에서 앞선 글만 찾는다.
    // 띄어쓰기를 뺀 이름이 똑같은지만 본다. 조회가 함께 받아 주는 영어 단수형과 복수형의 차이는 보지 않는다.
    it.each(LOCALES)(
        '%s: 두 글이 같은 이름(제목, 다른 이름, slug)을 갖지 않는다',
        async locale => {
            const { entries } = await loadRealSeed();
            const contents = entries.flatMap(entry =>
                entry.contents.filter(content => content.locale === locale)
            );
            const owners = Map.groupBy(
                contents.flatMap(content =>
                    [
                        ...new Set(
                            guideNamesOf(content).map(name =>
                                name.replace(/\s+/gu, '')
                            )
                        ),
                    ].map(name => ({ name, slug: content.slug }))
                ),
                ({ name }) => name
            );
            const shared = [...owners]
                .filter(([, named]) => named.length > 1)
                .map(([name, named]) => [name, named.map(({ slug }) => slug)]);
            expect(owners.size).toBeGreaterThan(contents.length);
            expect(shared).toEqual([]);
        }
    );
});
