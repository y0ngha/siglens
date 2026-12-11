import { describe, expect, it } from 'vitest';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { ISSUE_KEY_MOVES_LIMIT, issueKeyMoves } from '../lib/issueKeyMoves';
import type { IssueLabelTranslator } from '../lib/issueReactionLabels';

const t = catalogTranslator(
    'entities.market-issue.labels'
) as IssueLabelTranslator;

describe('issueKeyMoves', () => {
    it('화면 표와 같은 이름·값을 쓰고 부호로 방향을 정한다', () => {
        const moves = issueKeyMoves(
            [
                { metric: 'index_futures', value: -0.8923417 },
                { metric: 'us10y', value: 8.299999 },
                { metric: 'vix', value: -0.04 },
            ],
            t
        );

        expect(moves).toEqual([
            {
                label: t('metric.index_futures'),
                value: '-0.9%',
                direction: 'down',
            },
            { label: t('metric.vix'), value: '0.0%', direction: 'flat' },
            { label: t('metric.us10y'), value: '+8bp', direction: 'up' },
        ]);
    });

    it('최대 3줄만 싣는다', () => {
        const moves = issueKeyMoves(
            [
                { metric: 'index_futures', value: 1 },
                { metric: 'vix', value: 1 },
                { metric: 'us10y', value: 1 },
                { metric: 'dxy', value: 1 },
            ],
            t
        );

        expect(moves).toHaveLength(ISSUE_KEY_MOVES_LIMIT);
    });

    it('모르는 지표는 건너뛰고 반응이 없으면 빈 배열이다', () => {
        expect(issueKeyMoves([{ metric: 'unknown', value: 1 }], t)).toEqual([]);
        expect(issueKeyMoves([], t)).toEqual([]);
    });
});
