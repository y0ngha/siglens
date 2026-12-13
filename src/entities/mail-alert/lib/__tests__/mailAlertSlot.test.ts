import { MAIL_ALERT_SEND_HOURS_KST } from '../mailAlertConstants';
import {
    hasNewSession,
    mailAlertDate,
    mailAlertIdempotencyKey,
    mailAlertRunAt,
    mailAlertScope,
} from '../mailAlertSlot';

/** 2026-11-`day` KST `hour:minute`를 UTC 시각으로(KST = UTC+9). 11/24는 화요일이다. */
function kstOn(day: number, hour: number, minute = 0): Date {
    return new Date(Date.UTC(2026, 10, day, hour - 9, minute));
}

/** 2026-11-24(화) KST `hour:minute`. */
function kst(hour: number, minute = 0): Date {
    return kstOn(24, hour, minute);
}

describe('mailAlertRunAt', () => {
    it.each(['morning', 'kr_close'] as const)(
        '%s 회차의 첫 시각은 first, 마지막 시각은 final이다',
        edition => {
            const [firstHour, finalHour] = MAIL_ALERT_SEND_HOURS_KST[edition];

            expect(mailAlertRunAt(kst(firstHour))).toEqual({
                edition,
                slot: 'first',
            });
            expect(mailAlertRunAt(kst(firstHour, 59))).toEqual({
                edition,
                slot: 'first',
            });
            expect(mailAlertRunAt(kst(finalHour))).toEqual({
                edition,
                slot: 'final',
            });
            expect(mailAlertRunAt(kst(finalHour, 59))).toEqual({
                edition,
                slot: 'final',
            });
        }
    );

    it('아침 회차는 7·8시, 한국 장 회차는 한국 장 신호 기록 뒤 저녁 20·21시에 돈다', () => {
        expect(mailAlertRunAt(kst(7))).toEqual({
            edition: 'morning',
            slot: 'first',
        });
        expect(mailAlertRunAt(kst(8))).toEqual({
            edition: 'morning',
            slot: 'final',
        });
        expect(mailAlertRunAt(kst(20))).toEqual({
            edition: 'kr_close',
            slot: 'first',
        });
        expect(mailAlertRunAt(kst(21))).toEqual({
            edition: 'kr_close',
            slot: 'final',
        });
    });

    it('그 밖의 시각은 null이다', () => {
        expect(mailAlertRunAt(kst(6, 59))).toBeNull();
        expect(mailAlertRunAt(kst(9))).toBeNull();
        expect(mailAlertRunAt(kst(16))).toBeNull();
        expect(mailAlertRunAt(kst(19, 59))).toBeNull();
        expect(mailAlertRunAt(kst(22))).toBeNull();
        expect(mailAlertRunAt(kst(0))).toBeNull();
    });

    it('UTC 자정을 걸친 한국 시각도 한국 시(hour)로 센다', () => {
        // 2026-11-24T22:05Z = 2026-11-25 07:05 KST
        expect(mailAlertRunAt(new Date('2026-11-24T22:05:00Z'))).toEqual({
            edition: 'morning',
            slot: 'first',
        });
        expect(mailAlertRunAt(new Date('2026-11-24T23:05:00Z'))).toEqual({
            edition: 'morning',
            slot: 'final',
        });
    });
});

describe('hasNewSession', () => {
    // 11/24 화 ~ 11/30 월. 11/26(목, 미국 시간) 추수감사절 휴장이라 11/27(금) 아침은 없다.
    it.each([
        [24, true], // 화: 월 세션
        [25, true], // 수: 화 세션
        [26, true], // 목: 수 세션
        [27, false], // 금: 목 휴장
        [28, true], // 토: 금(조기 폐장) 세션
        [29, false], // 일
        [30, false], // 월
    ])('미국 장: 11/%i 아침의 새 세션 여부는 %s다', (day, isNew) => {
        expect(hasNewSession('us', kstOn(day, 7))).toBe(isNew);
    });

    it.each([
        [24, true], // 화
        [27, true], // 금
        [28, false], // 토
        [29, false], // 일
        [30, true], // 월
    ])('한국 장: 11/%i 저녁의 새 세션 여부는 %s다', (day, isNew) => {
        expect(hasNewSession('kr', kstOn(day, 20))).toBe(isNew);
    });

    it('한국 휴장일 저녁에는 새 세션이 없다(2026-12-25 성탄절)', () => {
        expect(
            hasNewSession('kr', new Date(Date.UTC(2026, 11, 25, 20 - 9)))
        ).toBe(false);
        expect(
            hasNewSession('kr', new Date(Date.UTC(2026, 11, 24, 20 - 9)))
        ).toBe(true);
    });
});

describe('mailAlertScope', () => {
    it('아침 회차는 미국 새 세션이 있으면 미국 소스와 크립토 공포 탐욕, 시장 요약을 담는다', () => {
        expect(mailAlertScope('morning', kstOn(24, 7))).toEqual({
            signalMarkets: ['us'],
            fearGreedMarkets: ['us', 'crypto'],
            marketWrap: true,
        });
    });

    it.each([29, 30])(
        '일·월요일(11/%i) 아침에는 미국 소스 없이 크립토 공포 탐욕만 담는다',
        day => {
            expect(mailAlertScope('morning', kstOn(day, 7))).toEqual({
                signalMarkets: [],
                fearGreedMarkets: ['crypto'],
                marketWrap: false,
            });
        }
    );

    it('한국 장 회차는 평일 저녁에 한국 소스만 담는다', () => {
        expect(mailAlertScope('kr_close', kstOn(24, 20))).toEqual({
            signalMarkets: ['kr'],
            fearGreedMarkets: ['kr'],
            marketWrap: false,
        });
    });

    it.each([28, 29])(
        '토·일요일(11/%i) 저녁의 한국 장 회차는 아무것도 담지 않는다',
        day => {
            expect(mailAlertScope('kr_close', kstOn(day, 20))).toEqual({
                signalMarkets: [],
                fearGreedMarkets: [],
                marketWrap: false,
            });
        }
    );
});

describe('mailAlertDate', () => {
    it('발송 시점의 한국 날짜다', () => {
        expect(mailAlertDate(new Date('2026-11-24T22:05:00Z'))).toBe(
            '2026-11-25'
        );
        expect(mailAlertDate(new Date('2026-11-24T14:59:00Z'))).toBe(
            '2026-11-24'
        );
    });
});

describe('mailAlertIdempotencyKey', () => {
    it('아침 회차는 구독자와 알림 날짜가 키이고 슬롯은 키에 없다(두 슬롯이 같은 키)', () => {
        expect(mailAlertIdempotencyKey('sub-1', '2026-11-25', 'morning')).toBe(
            'mail-alert/sub-1/2026-11-25'
        );
    });

    it('한국 장 회차는 같은 날 아침 회차와 다른 키다', () => {
        expect(mailAlertIdempotencyKey('sub-1', '2026-11-25', 'kr_close')).toBe(
            'mail-alert/sub-1/2026-11-25/kr_close'
        );
    });
});
