import { describe, expect, it } from 'vitest';
import {
    ARTICLE_KEY_MOVES_LIMIT,
    articleKeyMoves,
} from '../lib/articleKeyMoves';
import { FLAT_CHANGE_THRESHOLD_PCT } from '../lib/buildArticleTitle';
import type { QuoteRow } from '../model';
import {
    KR_FIXTURE_FUTURES,
    KR_FIXTURE_US_OVERNIGHT,
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from './fixtures/krSnapshots';
import { buildUsCloseSnapshot } from './fixtures/usCloseSnapshot';
import { buildUsPreopenSnapshot } from './fixtures/usPreopenSnapshot';

const quote = (
    symbol: string,
    nameKo: string,
    changePct: number
): QuoteRow => ({ symbol, nameKo, price: 100, changePct, asOf: null });

describe('articleKeyMoves', () => {
    it('미국 마감은 S&P 500, 나스닥, 다우를 표의 이름과 부호 붙은 등락률로 싣는다', () => {
        const moves = articleKeyMoves(
            buildUsCloseSnapshot({
                indices: [
                    quote('^GSPC', 'S&P 500', 0.159999),
                    quote('^IXIC', '나스닥', -1.2),
                    quote('^DJI', '다우', 0),
                    quote('^VIX', 'VIX', 5),
                ],
            })
        );

        expect(moves).toEqual([
            { label: 'S&P 500', value: '+0.16%', direction: 'up' },
            { label: '나스닥', value: '-1.20%', direction: 'down' },
            { label: '다우', value: '0.00%', direction: 'flat' },
        ]);
    });

    it('보합 문턱(0.05) 미만은 부호 없이 flat이다', () => {
        const [move] = articleKeyMoves(
            buildUsCloseSnapshot({
                indices: [quote('GSPC', 'S&P 500', -0.04)],
            })
        );

        expect(move).toEqual({
            label: 'S&P 500',
            value: '0.04%',
            direction: 'flat',
        });
    });

    it('보합 문턱과 정확히 같은 등락률은 flat이 아니라 부호가 붙는다', () => {
        const moves = articleKeyMoves(
            buildUsCloseSnapshot({
                indices: [
                    quote('GSPC', 'S&P 500', FLAT_CHANGE_THRESHOLD_PCT),
                    quote('IXIC', '나스닥', -FLAT_CHANGE_THRESHOLD_PCT),
                ],
            })
        );

        expect(moves).toEqual([
            { label: 'S&P 500', value: '+0.05%', direction: 'up' },
            { label: '나스닥', value: '-0.05%', direction: 'down' },
        ]);
    });

    it('미국 개장 전은 지수 선물을 싣고 시세가 없는 선물은 건너뛴다', () => {
        const moves = articleKeyMoves(
            buildUsPreopenSnapshot({
                futures: [
                    quote('NQ=F', '나스닥 100 선물', 0.45),
                    quote('YM=F', '다우 선물', 0.1),
                ],
            })
        );

        expect(moves.map(move => move.label)).toEqual([
            '나스닥 100 선물',
            '다우 선물',
        ]);
    });

    it('한국 마감은 코스피, 코스닥, 원/달러 순이다', () => {
        const moves = articleKeyMoves(buildKrCloseSnapshot());

        expect(moves.map(move => move.label)).toEqual([
            '코스피',
            '코스닥',
            expect.stringContaining('원'),
        ]);
    });

    it('한국 개장 전은 코스피 200 선물을 맨 앞에, 환율, 간밤 S&P 500 순으로 한국 지표를 앞세운다', () => {
        const moves = articleKeyMoves(
            buildKrPreopenSnapshot({ futures: KR_FIXTURE_FUTURES })
        );

        expect(moves[0]).toMatchObject({
            label: '코스피 200 선물',
            value: '-5.52%',
            direction: 'down',
        });
        expect(moves).toHaveLength(ARTICLE_KEY_MOVES_LIMIT);
        expect(moves[2]?.label).toBe(
            KR_FIXTURE_US_OVERNIGHT.rows.find(row =>
                row.symbol.includes('GSPC')
            )?.nameKo
        );
    });

    it('한국 개장 전 선물 배열 앞에 다른 선물이 있어도 코스피 200 선물을 골라 맨 앞에 둔다', () => {
        const moves = articleKeyMoves(
            buildKrPreopenSnapshot({
                futures: [
                    quote('ES=F', 'S&P 500 선물', 0.9),
                    quote('KS200FUT', '코스피 200 선물', -0.3),
                ],
            })
        );

        expect(moves.map(move => move.label)).not.toContain('S&P 500 선물');
        expect(moves[0]).toEqual({
            label: '코스피 200 선물',
            value: '-0.30%',
            direction: 'down',
        });
        expect(moves[1]?.label).toContain('원');
    });

    it('한국 개장 전 선물이 없으면 환율이 맨 앞이다', () => {
        const [first] = articleKeyMoves(buildKrPreopenSnapshot());

        expect(first?.label).toContain('원');
    });

    it('시세가 하나도 없으면 빈 배열이다', () => {
        expect(articleKeyMoves(buildUsCloseSnapshot({ indices: [] }))).toEqual(
            []
        );
    });
});
