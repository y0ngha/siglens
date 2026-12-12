import {
    earningsDetail,
    earningsLabel,
} from '@/entities/market-article/lib/earningsDetail';
import type { SnapshotRemark } from '@/entities/market-article/model';
import type { EarningsOutcome } from '@/entities/market-calendar/model';

/*
 * core `MarketWrapInput`·`MarketWrapPreopenInput`의 `todayEarnings`(`{ label, detail }[]`)·`remarks`(`{ speaker, role, event, items }[]`)로
 * 옮긴 값. core 타입과 같은 모양이다. 한국어는 모델이 읽는 입력이다(I18N.md: AI 프롬프트·모델 입력).
 */
interface WrapEarningsItem {
    label: string;
    detail: string;
}

interface WrapRemark {
    speaker: string;
    role: string;
    event: string | null;
    items: { summary: string; outlet: string; sourceId: string }[];
}

/** 쓸 값이 하나도 없는 행(`detail` 없음)은 빼서 "발표됐다"고 쓸 근거가 없는 줄을 막는다. 비었으면 `undefined`(필드 생략). */
export function toWrapEarnings(
    outcomes: readonly EarningsOutcome[] | undefined
): WrapEarningsItem[] | undefined {
    const items = (outcomes ?? []).flatMap(item => {
        const detail = earningsDetail(item);
        return detail === null ? [] : [{ label: earningsLabel(item), detail }];
    });
    return items.length === 0 ? undefined : items;
}

/** 발행 시각을 읽는 시계: 한국 글은 KST, 미국 글은 미국 동부 시간. */
export type RemarkClock = 'kst' | 'et';

const CLOCK_ZONE: Readonly<Record<RemarkClock, string>> = {
    kst: 'Asia/Seoul',
    et: 'America/New_York',
};

/**
 * 기사 발행 시각 꼬리표(`12월 11일 16시 보도: `). 장 시작 전 글의 발언 창은 전 거래일 마감 뒤부터라 주말·휴일 뒤에는 금요일
 * 낮 기사가 들어온다. core 입력의 발언 항목에는 시각 필드가 없어 요약 앞에 날짜와 시를 붙이고, 모델이 낮 발언을 "간밤"이라
 * 쓰지 않게 한다. 시각이 없거나 읽을 수 없으면 꼬리표 없이 둔다.
 */
function publishedPrefix(
    publishedAt: string | undefined,
    clock: RemarkClock
): string {
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — `new Date(undefined)`는 Invalid Date라 아래 NaN 검사가 같은 빈 문자열을 낸다(이 분기는 문자열로 좁히기용이다)
    if (publishedAt === undefined) return '';
    const at = new Date(publishedAt);
    if (Number.isNaN(at.getTime())) return '';
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: CLOCK_ZONE[clock],
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        hourCycle: 'h23',
    }).formatToParts(at);
    const get = (type: Intl.DateTimeFormatPartTypes): string =>
        parts.find(part => part.type === type)?.value ?? '';
    const zone = clock === 'et' ? '(미국 동부 시간)' : '';
    return `${get('month')}월 ${get('day')}일 ${Number(get('hour'))}시${zone} 보도: `;
}

/**
 * 옛 스냅샷에는 필드가 없다(`undefined`). 비었으면 `undefined`로 필드를 생략한다. `clock`을 주면(장 시작 전 글) 항목 요약 앞에
 * 기사 발행 시각을 붙인다. 마감 글은 같은 날 기사만이라 붙이지 않는다.
 */
export function toWrapRemarks(
    remarks: readonly SnapshotRemark[] | undefined,
    clock?: RemarkClock
): WrapRemark[] | undefined {
    if (remarks === undefined || remarks.length === 0) return undefined;
    return remarks.map(remark => ({
        speaker: remark.speaker,
        role: remark.role,
        event: remark.event,
        items: remark.items.map(item => ({
            summary:
                (clock === undefined
                    ? ''
                    : publishedPrefix(item.publishedAt, clock)) + item.summary,
            outlet: item.outlet,
            sourceId: item.sourceId,
        })),
    }));
}
