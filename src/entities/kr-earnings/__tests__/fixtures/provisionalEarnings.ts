import type { KrProvisionalEarning } from '@/entities/kr-earnings/model';

/** 연결 기준 잠정 실적 한 건(매출·영업이익은 수치, 순이익은 흑자 전환). 금액은 원 단위다. */
export const KR_FIXTURE_PROVISIONAL_EARNING: KrProvisionalEarning = {
    symbol: '005930.KS',
    nameKo: '삼성전자',
    rceptNo: '20261211800123',
    rceptDate: '2026-12-11',
    basis: 'consolidated',
    periodLabel: '2026년 4분기',
    revenue: { value: 79_140_000_000_000, yoyPct: 4.4, yoyTurn: null },
    operatingIncome: {
        value: 10_510_000_000_000,
        yoyPct: -12.35,
        yoyTurn: null,
    },
    netIncome: { value: 8_000_000_000_000, yoyPct: null, yoyTurn: 'to_profit' },
};

/** 별도 기준, 영업손실(적자 지속)이고 매출·순이익 칸이 빈 공시. */
export const KR_FIXTURE_PROVISIONAL_LOSS: KrProvisionalEarning = {
    symbol: '035720.KQ',
    nameKo: '카카오',
    rceptNo: '20261211900456',
    rceptDate: '2026-12-11',
    basis: 'separate',
    periodLabel: null,
    revenue: null,
    operatingIncome: {
        value: -5_000_000,
        yoyPct: null,
        yoyTurn: 'loss_continued',
    },
    netIncome: { value: null, yoyPct: null, yoyTurn: null },
};
