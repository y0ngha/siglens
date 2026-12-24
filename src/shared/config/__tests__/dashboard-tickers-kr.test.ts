import { describe, expect, it } from 'vitest';
import {
    KR_ARTICLE_SECTOR_GROUPS,
    KR_SECTOR_GROUPS,
} from '../dashboard-tickers-kr';

describe('KR_ARTICLE_SECTOR_GROUPS', () => {
    it('화면 이름이 경기/방어인 묶음만 두 이름을 풀어 부른다', () => {
        expect(KR_SECTOR_GROUPS.map(group => group.label)).toEqual([
            '성장/기술',
            '경기/방어',
        ]);
        expect(KR_ARTICLE_SECTOR_GROUPS.map(group => group.label)).toEqual([
            '성장/기술',
            '경기민감과 방어',
        ]);
    });

    it('묶음의 구성 종목은 화면과 같다', () => {
        expect(KR_ARTICLE_SECTOR_GROUPS.map(group => group.symbols)).toEqual(
            KR_SECTOR_GROUPS.map(group => group.symbols)
        );
    });
});
