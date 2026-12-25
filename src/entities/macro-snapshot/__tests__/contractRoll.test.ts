import { describe, expect, it } from 'vitest';
import { MACRO_SLOT_MS } from '@/shared/config/macroPulse';
import {
    isContractRoll,
    MAX_ROLL_JUDGE_GAP_MS,
    spansContractRoll,
} from '../lib/contractRoll';
import type { MacroPricePoint } from '../model';

const T0 = Date.parse('2026-12-14T10:30:00.000Z');

const point = (
    slot: number,
    price: number,
    changePct: number | null
): MacroPricePoint => ({
    slotAt: new Date(T0 + slot * MACRO_SLOT_MS),
    quoteAt: new Date(T0 + slot * MACRO_SLOT_MS),
    price,
    changePct,
});

const BEFORE = point(0, 6972.25, 0.1);
const AFTER = point(1, 7032.75, 0.12);

describe('isContractRoll', () => {
    it('가격은 크게 뛰었는데 당일 등락률은 거의 그대로면 월물 교체다', () => {
        expect(isContractRoll('ES=F', BEFORE, AFTER)).toBe(true);
    });

    it('아래로 건너뛴 교체도 잡는다', () => {
        expect(
            isContractRoll('NG=F', point(0, 3.543, 0.1), point(1, 3.125, 0.12))
        ).toBe(true);
    });

    it('같은 월물의 1% 움직임은 교체가 아니다', () => {
        expect(
            isContractRoll(
                'ES=F',
                point(0, 7000, 0.1),
                point(1, 7070, (1.001 * 1.01 - 1) * 100)
            )
        ).toBe(false);
    });

    it('등락률이 0에서 멀어도 같은 월물의 큰 움직임은 교체가 아니다', () => {
        expect(
            isContractRoll(
                'ES=F',
                point(0, 7000, -2),
                point(1, 7350, (0.98 * 1.05 - 1) * 100)
            )
        ).toBe(false);
    });

    it('기준 정산가만 바뀌어 가격은 이어지고 등락률이 튄 것은 교체가 아니다', () => {
        expect(
            isContractRoll('ES=F', point(0, 7000, 1.2), point(1, 7001, 0.02))
        ).toBe(false);
    });

    it('어긋남이 0.2%p보다 작으면 교체로 보지 않는다', () => {
        expect(
            isContractRoll('ES=F', point(0, 7000, 0), point(1, 7013.3, 0))
        ).toBe(false);
        expect(
            isContractRoll('ES=F', point(0, 7000, 0), point(1, 7014.7, 0))
        ).toBe(true);
    });

    it('슬롯이 두 번 빠져도 판정하고, 세션 휴식(60분)만큼 벌어지면 판정하지 않는다', () => {
        expect(isContractRoll('ES=F', BEFORE, point(3, 7032.75, 0.12))).toBe(
            true
        );
        expect(isContractRoll('ES=F', BEFORE, point(4, 7032.75, 0.12))).toBe(
            false
        );
    });

    it('시세 시각의 간격이 상한과 같으면 판정하고, 넘으면 판정하지 않는다', () => {
        const after = (ms: number) => ({
            ...AFTER,
            quoteAt: new Date(T0 + ms),
        });
        expect(
            isContractRoll('ES=F', BEFORE, after(MAX_ROLL_JUDGE_GAP_MS))
        ).toBe(true);
        expect(
            isContractRoll('ES=F', BEFORE, after(MAX_ROLL_JUDGE_GAP_MS + 1))
        ).toBe(false);
    });

    it('앞 슬롯의 가격이 0이면 판정하지 않는다', () => {
        expect(isContractRoll('ES=F', { ...BEFORE, price: 0 }, AFTER)).toBe(
            false
        );
    });

    it('시세 시각이 없으면 슬롯 시각으로 잰다', () => {
        expect(
            isContractRoll('ES=F', BEFORE, {
                ...point(4, 7032.75, 0.12),
                quoteAt: null,
            })
        ).toBe(false);
    });

    it('연속 선물이 아니면 판정하지 않는다', () => {
        expect(isContractRoll('^NDX', BEFORE, AFTER)).toBe(false);
    });

    it.each([null, undefined, Number.NaN, -100])(
        '등락률이 %s인 슬롯은 판정하지 않는다',
        changePct => {
            expect(
                isContractRoll('ES=F', { ...BEFORE, changePct }, AFTER)
            ).toBe(false);
            expect(
                isContractRoll('ES=F', BEFORE, { ...AFTER, changePct })
            ).toBe(false);
        }
    );
});

describe('spansContractRoll', () => {
    const points = [point(2, 7033, 0.12), AFTER, BEFORE];
    const ms = (slot: number) => T0 + slot * MACRO_SLOT_MS;

    it('입력 순서와 무관하게 구간 안의 교체를 찾는다(양끝 포함)', () => {
        expect(spansContractRoll('ES=F', points, ms(0), ms(1))).toBe(true);
        expect(spansContractRoll('ES=F', points, ms(0), ms(2))).toBe(true);
    });

    it('순서가 뒤섞인 입력도 시간순으로 견준다', () => {
        // 입력 순서대로 견주면 교체를 사이에 둔 두 슬롯이 60분 벌어져 판정하지 못한다.
        const shuffled = [
            point(1, 6973, 0.11),
            BEFORE,
            point(4, 7034, 0.13),
            point(2, 7032.75, 0.12),
        ];
        expect(spansContractRoll('ES=F', shuffled, ms(0), ms(4))).toBe(true);
    });

    it.each([null, undefined, Number.NaN, -100])(
        '등락률이 %s인 슬롯에 걸친 교체도 찾는다',
        changePct => {
            const withGap = [
                BEFORE,
                { ...AFTER, changePct },
                point(2, 7033, 0.12),
            ];
            expect(spansContractRoll('ES=F', withGap, ms(0), ms(2))).toBe(true);
        }
    );

    it('교체가 구간보다 앞이거나 뒤면 false다', () => {
        expect(spansContractRoll('ES=F', points, ms(1), ms(2))).toBe(false);
        const later = [BEFORE, point(1, 6973, 0.11), point(2, 7032.75, 0.12)];
        expect(spansContractRoll('ES=F', later, ms(0), ms(1))).toBe(false);
    });
});
