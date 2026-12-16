import { describe, expect, it } from 'vitest';
import { MS_PER_HOUR } from '@/shared/config/time';
import { selectSnapshotNews } from '../selectSnapshotNews';

const UNTIL_MS = Date.parse('2026-12-14T22:30:00Z');

type NewsCandidate = Parameters<typeof selectSnapshotNews>[0][number];

/** 모듈의 매체 상한·분류 상한. 동작으로 고정하려고 값을 여기에 적는다. */
const NEWS_PER_OUTLET_SOFT_CAP = 4;
const NEWS_PER_CATEGORY_SOFT_CAP = 8;
/** 중복 제거만 보는 테스트에서 고르기가 끼지 않게 넉넉히 준다. */
const NO_LIMIT = 100;

function keepDistinctTitles(
    candidates: readonly NewsCandidate[]
): NewsCandidate[] {
    return selectSnapshotNews(candidates, UNTIL_MS, NO_LIMIT);
}

function candidate(
    title: string,
    hoursAgo: number,
    overrides: Partial<NewsCandidate> = {}
): NewsCandidate {
    return {
        title,
        publishedMs: UNTIL_MS - hoursAgo * MS_PER_HOUR,
        outlet: 'Reuters',
        category: 'macro',
        ...overrides,
    };
}

describe('selectSnapshotNews: 같은 소식 지우기', () => {
    it('같은 소식을 받아쓴 기사는 최신 한 건만 남긴다', () => {
        const kept = keepDistinctTitles([
            candidate('[속보] 코스피 외국인 매도에 2% 하락 마감', 1),
            candidate('코스피, 외국인 매도에 2% 하락 마감', 2, {
                outlet: '연합뉴스',
            }),
            candidate('삼성전자 4분기 영업이익 시장 예상 웃돌아', 3),
        ]);

        expect(kept.map(item => item.title)).toEqual([
            '[속보] 코스피 외국인 매도에 2% 하락 마감',
            '삼성전자 4분기 영업이익 시장 예상 웃돌아',
        ]);
    });

    it('짧은 제목은 같은 소식인지 가릴 수 없어 지우지 않는다', () => {
        const kept = keepDistinctTitles([
            candidate('헤드라인 1', 1),
            candidate('헤드라인 10', 2),
        ]);

        expect(kept).toHaveLength(2);
    });

    it('글자가 딱 하한(10자)인 제목도 같은 소식이면 지운다', () => {
        const kept = keepDistinctTitles([
            candidate('코스피외국인매도마감', 1),
            candidate('코스피 외국인 매도 마감', 2, { outlet: '연합뉴스' }),
        ]);

        expect(kept.map(item => item.title)).toEqual(['코스피외국인매도마감']);
    });
});

describe('selectSnapshotNews', () => {
    it('주말을 낀 창에서는 날마다 고르게 싣는다', () => {
        const monday = Array.from({ length: 10 }, (_, i) =>
            candidate(`월요일 ${i}`, i * 0.5, {
                outlet: `매체${i}`,
                category: null,
            })
        );
        const sunday = candidate('일요일 중국 수출 지표 발표 소식 정리', 30, {
            outlet: '매체A',
        });
        const saturday = candidate('토요일 미국 관세 발표 소식 정리 요약', 54, {
            outlet: '매체B',
        });

        const picked = selectSnapshotNews(
            [...monday, sunday, saturday],
            UNTIL_MS,
            5
        );

        expect(picked.map(item => item.title)).toEqual([
            monday[0].title,
            monday[1].title,
            monday[2].title,
            sunday.title,
            saturday.title,
        ]);
    });

    it('한 매체가 상한을 넘기면 다른 매체 기사를 먼저 싣는다', () => {
        const reuters = Array.from({ length: 8 }, (_, i) =>
            candidate(`로이터 ${i}`, i * 0.1)
        );
        const others = [
            candidate('블룸버그 기사 제목 연준 발언 정리', 2, {
                outlet: 'Bloomberg',
            }),
            candidate('CNBC 기사 제목 빅테크 실적 정리', 3, { outlet: 'CNBC' }),
        ];

        const picked = selectSnapshotNews(
            [...reuters, ...others],
            UNTIL_MS,
            NEWS_PER_OUTLET_SOFT_CAP + 2
        );

        expect(picked.map(item => item.outlet)).toEqual([
            ...Array.from(
                { length: NEWS_PER_OUTLET_SOFT_CAP },
                () => 'Reuters'
            ),
            'Bloomberg',
            'CNBC',
        ]);
    });

    it('한 매체가 상한까지 차면 다음 차례는 다른 매체 기사다', () => {
        const reuters = Array.from({ length: 8 }, (_, i) =>
            candidate(`로이터 ${i}`, i * 0.1)
        );
        const others = [
            candidate('블룸버그 기사 제목 연준 발언 정리', 2, {
                outlet: 'Bloomberg',
            }),
            candidate('CNBC 기사 제목 빅테크 실적 정리', 3, { outlet: 'CNBC' }),
        ];

        const picked = selectSnapshotNews(
            [...reuters, ...others],
            UNTIL_MS,
            NEWS_PER_OUTLET_SOFT_CAP + 1
        );

        expect(picked).toEqual([
            ...reuters.slice(0, NEWS_PER_OUTLET_SOFT_CAP),
            others[0],
        ]);
    });

    it('한 분류가 상한을 넘기면 다른 분류 기사를 먼저 싣는다', () => {
        const earnings = Array.from({ length: 10 }, (_, i) =>
            candidate(`실적 ${i}`, i * 0.1, {
                outlet: `매체${i}`,
                category: 'earnings',
            })
        );
        const regulation = candidate('규제 발표 기사 제목 정리 요약', 5, {
            outlet: '매체R',
            category: 'regulation',
        });

        const picked = selectSnapshotNews(
            [...earnings, regulation],
            UNTIL_MS,
            9
        );

        expect(picked.map(item => item.title)).toContain(regulation.title);
    });

    it('분류가 없는 기사는 분류 상한을 받지 않는다', () => {
        const uncategorized = Array.from(
            { length: NEWS_PER_CATEGORY_SOFT_CAP + 1 },
            (_, i) =>
                candidate(`분류 없음 ${i}`, i * 0.1, {
                    outlet: `매체${i}`,
                    category: null,
                })
        );
        const macro = candidate('거시 지표 발표 기사 제목 정리 요약', 5, {
            outlet: '매체M',
        });

        const picked = selectSnapshotNews(
            [...uncategorized, macro],
            UNTIL_MS,
            NEWS_PER_CATEGORY_SOFT_CAP + 1
        );

        expect(picked).toEqual(uncategorized);
    });

    it('고를 자리가 구간 수보다 적으면 최신 구간부터 채운다', () => {
        const today = candidate('오늘 연준 발언 기사 제목 정리', 1, {
            outlet: '매체A',
        });
        const yesterday = candidate('어제 고용 지표 기사 제목 정리', 25, {
            outlet: '매체B',
        });
        const twoDaysAgo = candidate('그제 유가 급등 기사 제목 정리', 49, {
            outlet: '매체C',
        });

        const picked = selectSnapshotNews(
            [today, yesterday, twoDaysAgo],
            UNTIL_MS,
            2
        );

        expect(picked).toEqual([today, yesterday]);
    });

    it('상한 안에서 다 못 채우면 남은 기사를 최신순으로 채운다', () => {
        const reuters = Array.from({ length: 10 }, (_, i) =>
            candidate(`로이터 ${i}`, i * 0.1)
        );

        const picked = selectSnapshotNews(reuters, UNTIL_MS, 7);

        expect(picked).toEqual(reuters.slice(0, 7));
    });
});
