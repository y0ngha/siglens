import { describe, expect, it } from 'vitest';
import {
    buildOverrides,
    buildSiteOverride,
    collapseWhitespace,
    documentTitleOf,
} from '@/app/_components/notFoundOverrides';

describe('collapseWhitespace', () => {
    it('줄바꿈·연속 공백을 한 칸으로 접고 양끝을 자른다', () => {
        expect(
            collapseWhitespace('  주소가\n            바뀌었거나   없어요 ')
        ).toBe('주소가 바뀌었거나 없어요');
    });
});

describe('documentTitleOf', () => {
    it('`제목 | 브랜드`로 조립한다', () => {
        expect(documentTitleOf('페이지를 찾을 수 없어요', '시그렌즈')).toBe(
            '페이지를 찾을 수 없어요 | 시그렌즈'
        );
    });
});

describe('buildSiteOverride', () => {
    it('ko 메인 호스트 문구: 제목에 브랜드를 붙이고 안내 문구를 한 줄로 쓴다', async () => {
        await expect(buildSiteOverride('ko')).resolves.toEqual({
            documentTitle: '페이지를 찾을 수 없어요 | 시그렌즈',
            headline: '페이지를 찾을 수 없어요',
            body: '주소가 바뀌었거나 없는 페이지예요.',
            homeLabel: '시그렌즈 홈으로 돌아가기',
        });
    });
});

describe('buildOverrides', () => {
    it('메인 호스트 최소 문구에는 기본 로케일(ko)이 없다 — 서버가 전체 마크업으로 그린다', async () => {
        const overrides = await buildOverrides();

        expect(Object.keys(overrides.site).sort()).toEqual(['en', 'ja', 'zh']);
        expect(Object.keys(overrides.ai).sort()).toEqual([
            'en',
            'ja',
            'ko',
            'zh',
        ]);
    });
});
