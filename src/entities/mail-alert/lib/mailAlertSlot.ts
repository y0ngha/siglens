import type { SignalHistoryMarket } from '@/entities/signal-history/types';
import {
    HOURS_PER_DAY,
    KST_OFFSET_HOURS,
    MS_PER_DAY,
} from '@/shared/config/time';
import {
    MAIL_ALERT_EDITION_VALUES,
    type MailAlertEditionValue,
} from '@/shared/db/constants';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import type { MailAlertFearGreedMarket } from '../model';
import { MAIL_ALERT_SEND_HOURS_KST } from './mailAlertConstants';
import { priceAlertAsOf } from './priceAlertExpiry';

/**
 * 발송 슬롯. `first`는 첫 시각(소스가 덜 준비됐으면 통째로 미룬다), `final`은 마지막 재시도 시각(준비된
 * 소스만으로 보낸다). 그 밖의 시각은 `null`이다.
 */
export type MailAlertSlot = 'first' | 'final';

/** 지금 도는 회차와 그 회차의 슬롯. */
export interface MailAlertRun {
    readonly edition: MailAlertEditionValue;
    readonly slot: MailAlertSlot;
}

/** KST는 서머타임이 없어 UTC 시각에 고정 오프셋만 더하면 된다. */
function kstHour(now: Date): number {
    return (now.getUTCHours() + KST_OFFSET_HOURS) % HOURS_PER_DAY;
}

/**
 * 지금이 알림 메일 발송 시각이면 그 회차와 슬롯, 아니면 `null`. 시간당 한 번 도는 cron이 매시 이 함수로 거른다 —
 * 시(hour)만 보므로 같은 시간 안의 재실행(수동 포함)도 같은 슬롯이다.
 */
export function mailAlertRunAt(now: Date): MailAlertRun | null {
    const hour = kstHour(now);
    const runs = MAIL_ALERT_EDITION_VALUES.flatMap(
        (edition): MailAlertRun[] => {
            const [firstHour, finalHour] = MAIL_ALERT_SEND_HOURS_KST[edition];
            if (hour === firstHour) return [{ edition, slot: 'first' }];
            if (hour === finalHour) return [{ edition, slot: 'final' }];
            return [];
        }
    );
    return runs[0] ?? null;
}

/**
 * 이 회차가 다루는 소스. 시장마다 **새로 마감한 세션이 있을 때만** 담는다.
 *
 * - `morning`: 미국 신호·담은 종목·가격대 알림·미국 공포 탐욕·아침 시장 요약은 미국 세션이 새로 마감한 날(한국
 *   시간 화~토, 미국 휴장 다음 날 제외)만. 크립토 공포 탐욕은 날마다 마감하는 시장이라 늘 담는다.
 * - `kr_close`: 한국 세션이 그날 마감한 날(평일, 한국 휴장일 제외)만.
 *
 * 미국 공포 탐욕은 판독 자신의 기대 세션이 신호보다 하루 늦어(EOD 발행 버퍼) 그 날짜로 새 세션을 가리면 일요일에
 * 금요일 판독이 나간다. 그래서 미국 신호 세션으로 함께 가른다 — 금요일 판독은 다음 화요일 아침에 나간다.
 */
export interface MailAlertScope {
    /** 신호·담은 종목·가격대 알림·종목 공포 탐욕을 읽는 시장. */
    readonly signalMarkets: readonly SignalHistoryMarket[];
    /** 시장 공포 탐욕을 읽는 시장. */
    readonly fearGreedMarkets: readonly MailAlertFearGreedMarket[];
    /** 아침 시장 요약(미국 장 마감 글)을 싣는가. */
    readonly marketWrap: boolean;
}

/**
 * 이 시장의 기대 세션(`priceAlertAsOf`)이 하루 전 같은 시각보다 앞으로 왔는가 — 그 사이에 세션이 하나 이상
 * 마감했다. 같은 회차는 매일 같은 시각에 돌므로, 어제 이 회차가 이미 다룬 세션을 오늘 다시 판정하지 않는다.
 *
 * 이 검사가 없으면 주말·휴장일에도 지난 세션을 다시 읽는다. 신호·추세 줄은 반복 방지가 걸러도, 가격대·진입 구간
 * 줄의 반복 방지 키에는 분석 시각이 들어가 그 사이 새로 만들어진 분석으로 같은 종가를 "새로 잡힌 변화"처럼 다시
 * 보냈다(2026-12 운영 로그: 일요일 아침 발송).
 */
export function hasNewSession(market: SignalHistoryMarket, now: Date): boolean {
    const today = priceAlertAsOf(now)[market];
    const dayBefore = priceAlertAsOf(new Date(now.getTime() - MS_PER_DAY))[
        market
    ];
    return today !== dayBefore;
}

export function mailAlertScope(
    edition: MailAlertEditionValue,
    now: Date
): MailAlertScope {
    switch (edition) {
        case 'morning': {
            const us = hasNewSession('us', now);
            return {
                signalMarkets: us ? ['us'] : [],
                fearGreedMarkets: us ? ['us', 'crypto'] : ['crypto'],
                marketWrap: us,
            };
        }
        case 'kr_close': {
            const kr = hasNewSession('kr', now);
            return {
                signalMarkets: kr ? ['kr'] : [],
                fearGreedMarkets: kr ? ['kr'] : [],
                marketWrap: false,
            };
        }
    }
}

/** 알림 날짜 = 발송 시점의 KST 날짜. 회차마다 하루 한 통 선점과 반복 방지 창이 이 날짜로 센다. */
export function mailAlertDate(now: Date): string {
    return kstDateKey(now);
}

/**
 * 메일 제공자에 넘기는 멱등 키. 발송 기록 선점이 1차 방어이고, 기록 행이 지워지거나 선점이 겹쳐 같은 구독자·
 * 같은 알림 날짜·같은 회차의 메일이 두 번 시도돼도 제공자가 두 번째를 새 메일로 만들지 않게 하는 2차 방어다.
 * 한 회차의 첫 슬롯과 최종 슬롯은 같은 키를 쓰므로 같은 날 두 슬롯이 겹쳐도 한 통이다. 아침 회차의 키는 회차를
 * 나누기 전과 같다.
 */
export function mailAlertIdempotencyKey(
    subscriberId: string,
    alertDate: string,
    edition: MailAlertEditionValue
): string {
    const base = `mail-alert/${subscriberId}/${alertDate}`;
    return edition === 'morning' ? base : `${base}/${edition}`;
}
