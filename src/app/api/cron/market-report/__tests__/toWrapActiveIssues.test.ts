import { describe, expect, it } from 'vitest';
import {
    FIXTURE_ACTIVE_ISSUES,
    buildUsCloseSnapshotV3,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { buildUsPreopenSnapshot } from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import { MARKET_ISSUE_TOPIC_VALUES } from '@/shared/db/constants';
import { toMarketPreopenInput } from '../toMarketPreopenInput';
import { toMarketWrapInput } from '../toMarketWrapInput';
import { toWrapActiveIssues } from '../toWrapActiveIssues';

describe('toWrapActiveIssues', () => {
    it('제목과 요약은 그대로, 주제는 한국어 이름, 첫 보도 시각은 한국 시간 "M월 D일 HH시"로 옮긴다', () => {
        expect(toWrapActiveIssues(FIXTURE_ACTIVE_ISSUES)).toEqual([
            {
                title: '연준 금리 결정을 앞두고 시장이 숨을 죽이고 있어요',
                summary:
                    '연준이 이번 주 금리를 동결할지 시장이 지켜보고 있어요.',
                topic: '통화정책',
                firstSeenAt: '12월 8일 22시',
            },
            {
                title: '근원 물가가 예상을 웃돌았어요',
                summary: '11월 근원 소비자물가가 시장 예상보다 높게 나왔어요.',
                topic: '경제지표 서프라이즈',
                firstSeenAt: '12월 9일 22시',
            },
            {
                title: '대형 기술주 실적이 시장을 끌고 있어요',
                summary: '대형 기술주의 실적 기대가 지수를 받치고 있어요.',
                topic: '대형 기술주',
                // UTC 20시는 한국에서 다음 날 05시다.
                firstSeenAt: '12월 9일 05시',
            },
        ]);
    });

    it('모든 주제가 영문 키가 아닌 이름을 받는다', () => {
        for (const topic of MARKET_ISSUE_TOPIC_VALUES) {
            const [issue] =
                toWrapActiveIssues([{ ...FIXTURE_ACTIVE_ISSUES[0], topic }]) ??
                [];
            expect(issue?.topic).toMatch(/[가-힣]/);
        }
    });

    it('없거나 비어 있으면 undefined다(호출부가 필드를 생략한다)', () => {
        expect(toWrapActiveIssues(undefined)).toBeUndefined();
        expect(toWrapActiveIssues([])).toBeUndefined();
    });
});

describe('활성 이슈 입력 매핑', () => {
    it('마감 글: v3 스냅샷의 이슈를 core activeIssues로 싣는다', () => {
        const input = toMarketWrapInput(
            buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
        );

        expect(input.activeIssues?.map(issue => issue.topic)).toEqual([
            '통화정책',
            '경제지표 서프라이즈',
            '대형 기술주',
        ]);
    });

    it('마감 글: 이슈가 없는 v3 스냅샷은 필드를 두지 않는다', () => {
        expect(
            'activeIssues' in toMarketWrapInput(buildUsCloseSnapshotV3())
        ).toBe(false);
    });

    it('장 시작 전 글: 스냅샷의 이슈를 core activeIssues로 싣는다', () => {
        const input = toMarketPreopenInput(
            buildUsPreopenSnapshot({ activeIssues: FIXTURE_ACTIVE_ISSUES })
        );

        expect(input.activeIssues).toEqual(
            toWrapActiveIssues(FIXTURE_ACTIVE_ISSUES)
        );
    });

    it('장 시작 전 글: 이슈가 없으면 필드를 두지 않는다', () => {
        expect(
            'activeIssues' in toMarketPreopenInput(buildUsPreopenSnapshot())
        ).toBe(false);
    });
});
