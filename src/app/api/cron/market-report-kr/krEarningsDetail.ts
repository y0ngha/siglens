import type { MarketWrapEarningsResult } from '@y0ngha/siglens-core';
import type {
    KrEarningFigure,
    KrEarningTurn,
    KrProvisionalEarning,
} from '@/entities/kr-earnings/model';
import {
    formatKoreanEokWon,
    formatKoreanUnits,
} from '@/shared/lib/formatKoreanUnits';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';
import { formatSignedPct } from '../market-report/toMarketWrapInput';

/*
 * 이 파일의 한국어는 화면 문구가 아니라 core 글 생성 모델이 읽는 입력이다(I18N.md: AI 프롬프트·모델 입력).
 * 숫자는 모두 공시에서 읽은 값을 단위만 바꿔 쓴 것이고, 모델은 계산하지 않는다.
 */

const WON_PER_EOK = 1e8;
const WON_PER_MAN = 1e4;

const TURN_LABEL: Readonly<Record<KrEarningTurn, string>> = {
    to_profit: '흑자 전환',
    to_loss: '적자 전환',
    loss_continued: '적자 지속',
};

const BASIS_LABEL: Readonly<Record<KrProvisionalEarning['basis'], string>> = {
    consolidated: '연결',
    separate: '별도',
};

/**
 * 원 단위 금액을 `79조 1,400억 원`처럼 쓴다. 1억 원 이상은 억 원 단위로 반올림하고, 그보다 작으면 만 원 단위로 반올림한다.
 * 부호는 붙이지 않는다(손실은 항목 이름이 말한다).
 */
export function formatWonAmount(won: number): string {
    const abs = Math.abs(won);
    if (abs >= WON_PER_EOK)
        return formatKoreanEokWon(Math.round(abs / WON_PER_EOK));
    const body = formatKoreanUnits(Math.round(abs / WON_PER_MAN) * WON_PER_MAN);
    return body === '0' ? '0원' : `${body} 원`;
}

/** 전년 동기 대비: 공시가 말로 적었으면 그 말(`흑자 전환`), 수치면 부호 있는 퍼센트. 둘 다 없으면 `null`. */
function yoyText(figure: KrEarningFigure): string | null {
    if (figure.yoyTurn !== null) return TURN_LABEL[figure.yoyTurn];
    if (figure.yoyPct === null) return null;
    const rounded = roundTo2Decimals(figure.yoyPct);
    return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

/**
 * 항목 하나: `매출 79조 1,400억 원(전년 동기 대비 +4.4%)`. 이익 항목의 값이 음수면 손실 이름(`영업손실`)과 절댓값으로 쓴다.
 * 값이 없으면(`-`로 비운 칸) 그 항목은 뺀다.
 */
function figureText(
    figure: KrEarningFigure | null,
    name: string,
    lossName: string | null
): string | null {
    if (figure === null || figure.value === null) return null;
    const label = lossName !== null && figure.value < 0 ? lossName : name;
    const yoy = yoyText(figure);
    const amount = formatWonAmount(figure.value);
    return yoy === null
        ? `${label} ${amount}`
        : `${label} ${amount}(전년 동기 대비 ${yoy})`;
}

/**
 * 잠정 실적 한 건의 입력 줄. `연결 기준 2026년 4분기 잠정 실적: 매출 …, 영업이익 …, 순이익 …, 정규장 +2.10%`. 금액 항목이 하나도
 * 없으면 `null`(실을 근거가 없다). 정규장 등락은 장 마감 글에만 있다 — 공시 시각을 몰라 core 규칙이 "반응"으로 쓰지 못하게 한다.
 */
export function krEarningsDetail(item: KrProvisionalEarning): string | null {
    const figures = [
        figureText(item.revenue, '매출', null),
        figureText(item.operatingIncome, '영업이익', '영업손실'),
        figureText(item.netIncome, '순이익', '순손실'),
    ].filter((text): text is string => text !== null);
    if (figures.length === 0) return null;
    const period = item.periodLabel === null ? '' : `${item.periodLabel} `;
    const change =
        item.sessionChangePct === undefined
            ? []
            : [`정규장 ${formatSignedPct(item.sessionChangePct)}`];
    return `${BASIS_LABEL[item.basis]} 기준 ${period}잠정 실적: ${[...figures, ...change].join(', ')}`;
}

/** 스냅샷의 잠정 실적을 core `todayEarnings`로. 쓸 줄이 하나도 없으면 `undefined`(필드 생략). */
export function toKrWrapEarnings(
    items: readonly KrProvisionalEarning[] | undefined
): MarketWrapEarningsResult[] | undefined {
    const rows = (items ?? []).flatMap(item => {
        const detail = krEarningsDetail(item);
        return detail === null ? [] : [{ label: item.nameKo, detail }];
    });
    return rows.length === 0 ? undefined : rows;
}
