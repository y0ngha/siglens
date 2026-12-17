import {
    KR_FIXTURE_PROVISIONAL_EARNING,
    KR_FIXTURE_PROVISIONAL_LOSS,
} from '@/entities/kr-earnings/__tests__/fixtures/provisionalEarnings';
import {
    formatWonAmount,
    krEarningsDetail,
    toKrWrapEarnings,
} from '../krEarningsDetail';

describe('formatWonAmount', () => {
    it.each([
        [79_140_000_000_000, '79조 1,400억 원'],
        [1_234_567_890, '12억 원'],
        [-1_250_000_000, '13억 원'],
        [100_000_000, '1억 원'],
        [99_994_999, '9,999만 원'],
        [5_000_000, '500만 원'],
        [4_999, '0원'],
        [0, '0원'],
    ])('%d원 → %s', (won, expected) => {
        expect(formatWonAmount(won)).toBe(expected);
    });
});

describe('krEarningsDetail', () => {
    it('기준·기간과 항목마다 금액·전년 동기 대비를 쓴다', () => {
        expect(krEarningsDetail(KR_FIXTURE_PROVISIONAL_EARNING)).toBe(
            '연결 기준 2026년 4분기 잠정 실적: 매출 79조 1,400억 원(전년 동기 대비 +4.4%), 영업이익 10조 5,100억 원(전년 동기 대비 -12.35%), 순이익 8조 원(전년 동기 대비 흑자 전환)'
        );
    });

    it('손실은 손실 이름과 절댓값으로 쓰고, 값이 빈 항목과 기간은 뺀다', () => {
        expect(krEarningsDetail(KR_FIXTURE_PROVISIONAL_LOSS)).toBe(
            '별도 기준 잠정 실적: 영업손실 500만 원(전년 동기 대비 적자 지속)'
        );
    });

    it('순손실·적자 전환과 증감이 없는 항목을 쓴다', () => {
        expect(
            krEarningsDetail({
                ...KR_FIXTURE_PROVISIONAL_LOSS,
                operatingIncome: null,
                revenue: { value: 300_000_000, yoyPct: 0, yoyTurn: null },
                netIncome: {
                    value: -200_000_000,
                    yoyPct: null,
                    yoyTurn: 'to_loss',
                },
            })
        ).toBe(
            '별도 기준 잠정 실적: 매출 3억 원(전년 동기 대비 0%), 순손실 2억 원(전년 동기 대비 적자 전환)'
        );
        expect(
            krEarningsDetail({
                ...KR_FIXTURE_PROVISIONAL_LOSS,
                operatingIncome: null,
                revenue: { value: 300_000_000, yoyPct: null, yoyTurn: null },
            })
        ).toBe('별도 기준 잠정 실적: 매출 3억 원');
    });

    it('장 마감 글은 그날 정규장 등락을 마지막에 단다', () => {
        expect(
            krEarningsDetail({
                ...KR_FIXTURE_PROVISIONAL_LOSS,
                sessionChangePct: 2.1,
            })
        ).toBe(
            '별도 기준 잠정 실적: 영업손실 500만 원(전년 동기 대비 적자 지속), 정규장 +2.10%'
        );
    });

    it('금액 항목이 하나도 없으면 null이다', () => {
        expect(
            krEarningsDetail({
                ...KR_FIXTURE_PROVISIONAL_LOSS,
                operatingIncome: {
                    value: null,
                    yoyPct: null,
                    yoyTurn: 'to_profit',
                },
            })
        ).toBeNull();
    });
});

describe('toKrWrapEarnings', () => {
    it('종목명을 라벨로, 쓸 줄이 없는 공시는 빼고 옮긴다', () => {
        expect(
            toKrWrapEarnings([
                KR_FIXTURE_PROVISIONAL_EARNING,
                { ...KR_FIXTURE_PROVISIONAL_LOSS, operatingIncome: null },
            ])
        ).toEqual([
            {
                label: '삼성전자',
                detail: krEarningsDetail(KR_FIXTURE_PROVISIONAL_EARNING),
            },
        ]);
    });

    it.each([undefined, []])('%j이면 필드를 생략한다(undefined)', items => {
        expect(toKrWrapEarnings(items)).toBeUndefined();
    });
});
