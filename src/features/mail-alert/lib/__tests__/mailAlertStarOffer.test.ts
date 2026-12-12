import type { EmailReportSettingsView } from '@/entities/email-report/model';
import type { SymbolMailAlertState } from '@/entities/mail-alert/model';
import { shouldOfferMailAlert } from '@/features/mail-alert/lib/mailAlertStarOffer';

const REPORT_OFF: EmailReportSettingsView = {
    enabled: false,
    daysOfWeek: [1],
    sendHour: 7,
    timezone: 'Asia/Seoul',
    isSaved: true,
};
const ALL_OFF: SymbolMailAlertState = {
    status: 'ready',
    owner: 'member',
    maskedEmail: 'm***@example.com',
    signals: false,
    fearGreed: false,
    categories: [],
    fearGreedZones: [],
    portfolio: false,
};

describe('shouldOfferMailAlert', () => {
    it('정기 리포트도 이 종목을 덮는 알림도 없으면 권한다', () => {
        expect(shouldOfferMailAlert(REPORT_OFF, ALL_OFF)).toBe(true);
    });

    it('이메일 인증 전 회원(new)도 권한다 — 패널이 인증부터 안내한다', () => {
        expect(
            shouldOfferMailAlert(REPORT_OFF, {
                status: 'new',
                accountEmail: 'a@b.c',
            })
        ).toBe(true);
    });

    it.each([
        [
            '정기 리포트가 켜져 있으면',
            { ...REPORT_OFF, enabled: true },
            ALL_OFF,
        ],
        [
            '이 종목 추세·신호 알림이 있으면',
            REPORT_OFF,
            { ...ALL_OFF, signals: true },
        ],
        [
            '이 종목 공포 탐욕 알림이 있으면',
            REPORT_OFF,
            { ...ALL_OFF, fearGreed: true },
        ],
        [
            '"보유종목과 관심종목 전체"가 켜져 있으면',
            REPORT_OFF,
            { ...ALL_OFF, portfolio: true },
        ],
        ['알림을 받을 수 없으면', REPORT_OFF, { status: 'unavailable' }],
        ['회원이 아니면(설정 null)', null, ALL_OFF],
    ] as const)('%s 권하지 않는다', (_label, report, alert) => {
        expect(
            shouldOfferMailAlert(report, alert as SymbolMailAlertState)
        ).toBe(false);
    });
});
