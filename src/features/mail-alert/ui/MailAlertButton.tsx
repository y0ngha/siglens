'use client';

import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useEffect, useId, useRef, useState } from 'react';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import {
    BUTTON_ICON_GHOST,
    BUTTON_ICON_GHOST_ON,
} from '@/shared/lib/buttonStyles';
import { BellIcon } from '@/shared/ui/StrokeIcons';
import { useSymbolAlertState } from '../hooks/useSymbolAlertState';
import { subscribeSymbolAlertPanelRequests } from '../lib/symbolAlertPanelRequests';

// 패널은 누른 사람만 내려받는다: 폼·서버 액션 호출 코드가 첫 화면 번들에 들어가지 않게 한다.
const SymbolAlertPanel = dynamic(
    () => import('./SymbolAlertPanel').then(m => m.SymbolAlertPanel),
    { ssr: false }
);

interface MailAlertButtonProps {
    /** 대문자 심볼. */
    readonly symbol: string;
    /** 패널 제목에 들어가는 종목 표시명. */
    readonly name: string;
}

/**
 * 종목 헤더 컨트롤 줄의 "알림" 버튼(종 아이콘). 다른 컨트롤(☆·공유·설정)과 같은 `BUTTON_ICON_GHOST`(44px 아이콘형)이고
 * 이름은 `aria-label`이다. 글자를 두지 않는 이유: 로케일마다 글자 폭이 달라 컨트롤 줄이 로케일별로 밀리고, 첫 페인트
 * 폴백이 자리를 정확히 잡지 못한다.
 *
 * 이 종목의 알림(추세·신호, 공포 탐욕)이 하나라도 켜져 있으면 받는 중 모양(`BUTTON_ICON_GHOST_ON`, 채운 종)이 된다
 * (DESIGN.md#DS-22). 상태는 누가 받는지 알 길이 있을 때만 읽는다(`useSymbolAlertState`) — 그 전에는 꺼진 모양이다.
 * 이 버튼은 토글이 아니라 패널을 여는 버튼이라 `aria-pressed`를 두지 않고 이름도 "알림 받기" 하나로 고정한다
 * (REACT.md#AX-3). 받는 중이라는 사실은 화면 밖 설명(`aria-describedby`)으로 알린다.
 * 공개 전(`isMailAlertLaunched`)에는 아무것도 그리지 않는다. 크립토·지수 같은 대상 판정은 호출자가 한다.
 * ☆ 담기 토스트의 "메일로 받기"도 이 버튼의 패널을 연다(`requestSymbolAlertPanel`) — 패널을 따로 만들지 않는다.
 */
export function MailAlertButton({ symbol, name }: MailAlertButtonProps) {
    const t = useTranslations('features.mail-alert');
    const [isOpen, setIsOpen] = useState(false);
    const statusId = useId();
    const { query } = useSymbolAlertState(symbol, { requested: isOpen });
    const buttonRef = useRef<HTMLButtonElement>(null);
    // 다른 곳(☆ 담기 토스트)에서 열어 달라고 하면 먼저 이 버튼에 포커스를 둔다. 패널은 열릴 때 포커스가 있던 곳으로
    // 닫힌 뒤 돌아가는데, 요청한 토스트 버튼은 그 사이 사라져 포커스가 `body`로 떨어졌다. 구독 콜백 안의
    // setState는 EF-1이 허용하는 경로다.
    useEffect(
        () =>
            subscribeSymbolAlertPanelRequests(requested => {
                if (requested !== symbol) return;
                buttonRef.current?.focus({ preventScroll: true });
                setIsOpen(true);
            }),
        [symbol]
    );
    if (!isMailAlertLaunched()) return null;
    const state = query.data;
    const isOn =
        state?.status === 'ready' && (state.signals || state.fearGreed);

    return (
        <>
            <button
                ref={buttonRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={t('button')}
                aria-describedby={isOn ? statusId : undefined}
                onClick={() => setIsOpen(true)}
                className={isOn ? BUTTON_ICON_GHOST_ON : BUTTON_ICON_GHOST}
            >
                <BellIcon filled={isOn} className="size-5 shrink-0" />
            </button>
            {isOn && (
                <span id={statusId} className="sr-only">
                    {t('receiving')}
                </span>
            )}
            {isOpen && (
                <SymbolAlertPanel
                    symbol={symbol}
                    name={name}
                    entry="signals"
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    );
}
