import { SIGNAL_HUBS } from '@/entities/signal-history/lib/signalHubs';
import { koMessage } from '@/shared/test-utils/koMessage';
import {
    MAIL_ALERT_CHANGE_SIGNAL_TYPES,
    MAIL_ALERT_LAUNCHED,
    MAIL_ALERT_SIGNAL_TYPES,
    SIGNAL_ALERT_CATEGORY,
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

describe('종목 알림의 신호 방향 범주', () => {
    it('달라진 점에 싣는 신호 여섯이 모두 매수 또는 매도 쪽으로 나뉘고, 그 밖의 유형은 방향이 없다', () => {
        expect(
            MAIL_ALERT_CHANGE_SIGNAL_TYPES.map(
                type => SIGNAL_ALERT_CATEGORY[type]
            )
        ).toEqual([
            'bullish',
            'bearish',
            'bullish',
            'bearish',
            'bullish',
            'bearish',
        ]);
        expect(Object.keys(SIGNAL_ALERT_CATEGORY)).toHaveLength(6);
    });

    it('화면의 매수·매도 보조 문장은 이 표가 가리키는 신호 이름과 같다(이름은 enumLabel 카탈로그)', () => {
        const namesOf = (direction: 'bullish' | 'bearish'): string =>
            MAIL_ALERT_CHANGE_SIGNAL_TYPES.filter(
                type => SIGNAL_ALERT_CATEGORY[type] === direction
            )
                .map(type => koMessage(`shared.enumLabel.signalType.${type}`))
                .join(', ');

        expect(koMessage('features.mail-alert.hintBullish')).toBe(
            namesOf('bullish')
        );
        expect(koMessage('features.mail-alert.hintBearish')).toBe(
            namesOf('bearish')
        );
    });
});
