import { SIGNAL_HUBS } from '@/entities/signal-history/lib/signalHubs';
import {
    MAIL_ALERT_CHANGE_SIGNAL_TYPES,
    MAIL_ALERT_LAUNCHED,
    MAIL_ALERT_SIGNAL_TYPES,
    isMailAlertLaunched,
} from '../mailAlertConstants';

describe('mailAlertConstants', () => {
    it('알림 신호 유형은 신호별 페이지가 여는 유형과 같은 목록이다', () => {
        expect([...MAIL_ALERT_SIGNAL_TYPES]).toEqual(
            SIGNAL_HUBS.map(hub => hub.signalType)
        );
        expect(MAIL_ALERT_SIGNAL_TYPES).toHaveLength(8);
    });

    it('달라진 점의 신호 유형은 허브 유형에서 MACD 교차 둘만 뺀 여섯 개다', () => {
        expect([...MAIL_ALERT_CHANGE_SIGNAL_TYPES]).toEqual(
            MAIL_ALERT_SIGNAL_TYPES.filter(
                type =>
                    type !== 'macd_bullish_cross' &&
                    type !== 'macd_bearish_cross'
            )
        );
        expect(MAIL_ALERT_CHANGE_SIGNAL_TYPES).toHaveLength(6);
    });

    it('공개되어 켜져 있다', () => {
        expect(MAIL_ALERT_LAUNCHED).toBe(true);
        expect(isMailAlertLaunched()).toBe(true);
    });
});
