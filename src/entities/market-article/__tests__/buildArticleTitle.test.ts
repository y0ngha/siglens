import { describe, expect, it } from 'vitest';
import {
    FLAT_CHANGE_THRESHOLD_PCT,
    buildArticleTitle,
    describeChange,
} from '../lib/buildArticleTitle';
import type { QuoteRow } from '../model';
import { FIXTURE_INDICES } from './fixtures/usCloseSnapshot';

const row = (symbol: string, changePct: number): QuoteRow => ({
    symbol,
    nameKo: symbol,
    price: 1,
    changePct,
    asOf: null,
});

describe('describeChange', () => {
    it('양수는 "N.NN% 상승", 음수는 "N.NN% 하락"으로 쓴다(부호 문자 없음)', () => {
        expect(describeChange(1.234)).toBe('1.23% 상승');
        expect(describeChange(-2.5)).toBe('2.50% 하락');
        expect(describeChange(-2.5)).not.toMatch(/[+-]/);
    });

    it('운영 형태의 반올림 전 부동소수를 소수 둘째 자리로 보인다', () => {
        expect(describeChange(0.159999)).toBe('0.16% 상승');
        expect(describeChange(-0.2143000000000001)).toBe('0.21% 하락');
    });

    it('절댓값이 0.05 미만이면 보합이다', () => {
        expect(FLAT_CHANGE_THRESHOLD_PCT).toBe(0.05);
        expect(describeChange(0)).toBe('보합');
        expect(describeChange(0.0312000000000001)).toBe('보합');
        expect(describeChange(-0.0499999)).toBe('보합');
    });

    it('경계값 0.05 이상은 보합이 아니다(양쪽 부호)', () => {
        expect(describeChange(0.05)).toBe('0.05% 상승');
        expect(describeChange(-0.05)).toBe('0.05% 하락');
    });

    it('음의 0은 "-0.00%"가 아니라 보합이다', () => {
        expect(describeChange(-0)).toBe('보합');
    });
});

describe('buildArticleTitle', () => {
    it('날짜와 두 지수의 등락을 제목에 넣는다(운영 형태 부동소수)', () => {
        expect(
            buildArticleTitle({
                sessionDate: '2026-12-09',
                indices: FIXTURE_INDICES,
            })
        ).toBe('12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승');
    });

    it('월·일의 앞자리 0을 채우지 않는다', () => {
        expect(
            buildArticleTitle({ sessionDate: '2027-01-05', indices: [] })
        ).toBe('1월 5일 미국 증시 마감');
        expect(
            buildArticleTitle({ sessionDate: '2026-11-30', indices: [] })
        ).toBe('11월 30일 미국 증시 마감');
    });

    it('하락과 상승이 섞이면 각 지수의 방향을 따로 쓴다', () => {
        expect(
            buildArticleTitle({
                sessionDate: '2026-12-10',
                indices: [row('GSPC', -1.4567), row('IXIC', 0.5)],
            })
        ).toBe(
            '12월 10일 미국 증시 마감: S&P 500 1.46% 하락, 나스닥 0.50% 상승'
        );
    });

    it('캐럿이 붙은 심볼(^GSPC)도 같은 지수로 읽는다', () => {
        expect(
            buildArticleTitle({
                sessionDate: '2026-12-10',
                indices: [row('^GSPC', 2.0), row('^IXIC', -2.0)],
            })
        ).toContain('S&P 500 2.00% 상승, 나스닥 2.00% 하락');
    });

    it('한 지수만 있으면 그 지수만 쓰고, 둘 다 없으면 날짜만 쓴다', () => {
        expect(
            buildArticleTitle({
                sessionDate: '2026-12-10',
                indices: [row('IXIC', 0.7)],
            })
        ).toBe('12월 10일 미국 증시 마감: 나스닥 0.70% 상승');
        expect(
            buildArticleTitle({
                sessionDate: '2026-12-10',
                indices: [row('DJI', 0.7)],
            })
        ).toBe('12월 10일 미국 증시 마감');
    });

    it('줄표와 가운뎃점을 쓰지 않는다(UW-6)', () => {
        const title = buildArticleTitle({
            sessionDate: '2026-12-09',
            indices: FIXTURE_INDICES,
        });
        expect(title).not.toMatch(/[—–·]/);
    });
});
