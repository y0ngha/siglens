'use client';

import { useTranslations } from 'next-intl';
import type {
    ChatChangeItem,
    ChatChangeSignalType,
    ChatChangeTrend,
    ChatSymbolChanges,
} from '@/entities/chat-conversation/types';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import {
    formatMarketPrice,
    formatTradingDate,
} from '../lib/sinceEarlierFormat';

export interface ChangeItemText {
    /** 거래일(`YYYY-MM-DD`)을 "11월 18일"로. */
    readonly date: (value: string) => string;
    /** 그 종목 시장의 가격 표기. */
    readonly money: (value: number) => string;
    /** 항목 한 줄의 문장. */
    readonly lineFor: (item: ChatChangeItem) => string;
}

/**
 * "달라진 점" 항목을 문장으로 옮기는 번역기. AI 대화의 다시 연 대화 카드(`SinceEarlierCard`)와 분석 카드의
 * "지난 분석 이후" 줄이 같은 문장을 쓰도록 한 곳에 둔다(위젯끼리는 import할 수 없다). 문구 키는 처음 쓴 카드의
 * 이름 공간(`widgets.agent-chat.sinceEarlier`)에 그대로 있다.
 *
 * `now`는 "올해가 아니면 연도를 붙인다"의 기준이다 — 호출부가 한 번 고정해 넘긴다(렌더마다 바뀌지 않게).
 */
export function useChangeItemText(
    result: Pick<ChatSymbolChanges, 'marketProfile'>,
    now: Date
): ChangeItemText {
    const t = useTranslations('widgets.agent-chat');
    // 추세·신호 이름은 사이트 어디서나 같은 공용 이름을 쓴다.
    const tTrend = useTranslations('shared.enumLabel.trend');
    const tSignal = useTranslations('shared.enumLabel.signalType');
    const locale = useResolvedLocale();
    const date = (value: string): string =>
        formatTradingDate(value, locale, now);
    const money = (value: number): string =>
        formatMarketPrice(value, result.marketProfile);

    const trendLabel = (trend: ChatChangeTrend): string => {
        switch (trend) {
            case 'bullish':
                return tTrend('bullish');
            case 'bearish':
                return tTrend('bearish');
            case 'neutral':
                return tTrend('neutral');
        }
    };
    const signalName = (type: ChatChangeSignalType): string => {
        switch (type) {
            case 'golden_cross':
                return tSignal('golden_cross');
            case 'death_cross':
                return tSignal('death_cross');
            case 'new_52w_high':
                return tSignal('new_52w_high');
            case 'new_52w_low':
                return tSignal('new_52w_low');
            case 'rsi_oversold':
                return tSignal('rsi_oversold');
            case 'rsi_overbought':
                return tSignal('rsi_overbought');
            case 'macd_bullish_cross':
                return tSignal('macd_bullish_cross');
            case 'macd_bearish_cross':
                return tSignal('macd_bearish_cross');
        }
    };
    const lineFor = (item: ChatChangeItem): string => {
        switch (item.kind) {
            case 'trend':
                return t('sinceEarlier.trend', {
                    from: trendLabel(item.from),
                    to: trendLabel(item.to),
                    date: date(item.date),
                });
            case 'signal':
                return t('sinceEarlier.signal.line', {
                    signal: signalName(item.type),
                    date: date(item.date),
                });
            case 'level': {
                const args = {
                    price: money(item.price),
                    close: money(item.close),
                    date: date(item.date),
                };
                if (item.side === 'support')
                    return item.direction === 'down'
                        ? t('sinceEarlier.supportBroken', args)
                        : t('sinceEarlier.supportRegained', args);
                return item.direction === 'up'
                    ? t('sinceEarlier.resistanceBroken', args)
                    : t('sinceEarlier.resistanceLost', args);
            }
            case 'plan': {
                const args = {
                    low: money(item.zoneLow),
                    high: money(item.zoneHigh),
                    date: date(item.date),
                };
                if (item.position === 'in_zone')
                    return t('sinceEarlier.planInZone', args);
                return item.position === 'above_zone'
                    ? t('sinceEarlier.planAbove', args)
                    : t('sinceEarlier.planBelow', args);
            }
            case 'plan_stopped':
                return t('sinceEarlier.planStopped', {
                    stop: money(item.stop),
                    date: date(item.date),
                });
            case 'plan_stop_recovered':
                return t('sinceEarlier.planStopRecovered', {
                    stop: money(item.stop),
                    close: money(item.close),
                    date: date(item.date),
                });
            case 'plan_no_setup':
                return t('sinceEarlier.planNoSetup', { date: date(item.date) });
        }
    };
    return { date, money, lineFor };
}
