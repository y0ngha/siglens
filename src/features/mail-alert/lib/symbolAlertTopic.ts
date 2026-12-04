import type {
    MailAlertTopic,
    SymbolMailAlertKind,
} from '@/entities/mail-alert/model';

/** 종목 알림 패널의 스위치가 가리키는 항목: 추세·신호는 `symbol`, 공포 탐욕은 `symbol_fear_greed`. */
export function symbolAlertTopic(
    symbol: string,
    kind: SymbolMailAlertKind
): MailAlertTopic {
    return kind === 'signals'
        ? { kind: 'symbol', symbol }
        : { kind: 'symbol_fear_greed', symbol };
}
