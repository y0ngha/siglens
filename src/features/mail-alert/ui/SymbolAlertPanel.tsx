'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import type { SymbolMailAlertKind } from '@/entities/mail-alert/model';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { ModalShell } from '@/shared/ui/ModalShell';
import { useSymbolAlertPanel } from '../hooks/useSymbolAlertPanel';
import { symbolAlertTopic } from '../lib/symbolAlertTopic';
import { MailAlertGuestForm } from './MailAlertGuestForm';
import { SymbolAlertSwitches } from './SymbolAlertSwitches';

interface SymbolAlertPanelProps {
    readonly symbol: string;
    /** 제목에 들어가는 종목 표시명. */
    readonly name: string;
    /**
     * 패널을 연 자리의 스위치. 처음인 비회원이 주소를 확인하면 이 스위치가 켜진 채로 스위치 화면에 온다(헤더의 알림
     * 버튼은 추세·신호, 공포 탐욕 탭의 카드는 공포 탐욕).
     */
    readonly entry: SymbolMailAlertKind;
    readonly onClose: () => void;
}

/**
 * 종목 알림 패널. 열리면(마운트) 이 종목의 상태를 읽어, 코드 없이 켜고 끌 수 있으면(회원, 같은 브라우저에서
 * 신청한 주소) 스위치 두 개를 바로 보이고, 처음이면 이메일 → 인증 코드 단계를 먼저 거친다. 저장 결과는 패널 안의
 * 상태 줄에 알린다 — 패널은 모달이라 그 위에 토스트가 보이지 않는다.
 */
export function SymbolAlertPanel({
    symbol,
    name,
    entry,
    onClose,
}: SymbolAlertPanelProps) {
    const t = useTranslations('features.mail-alert');
    const titleId = useId();
    const descriptionId = useId();
    const panel = useSymbolAlertPanel(symbol, entry);
    const { state } = panel;
    const isNew = state?.status === 'new' && !panel.isGuestStopped;
    const isReady = state?.status === 'ready' && !panel.isGuestStopped;

    return (
        <ModalShell
            titleId={titleId}
            descriptionId={isNew || isReady ? descriptionId : undefined}
            onClose={onClose}
            focusPanel
            busy={panel.isPending}
            className="max-w-md bg-secondary-900 p-6 shadow-2xl ring-1 ring-secondary-700"
        >
            <h2
                id={titleId}
                className="text-lg font-semibold text-balance text-secondary-50"
            >
                {t('panelTitle', { name })}
            </h2>
            <div className="mt-3">
                {(panel.isError || state?.status === 'unavailable') && (
                    <p role="alert" className="text-sm text-ui-danger-text">
                        {t('errUnavailable')}
                    </p>
                )}
                {panel.isGuestStopped && (
                    <p className="text-sm text-secondary-200">
                        {t('allStopped')}
                    </p>
                )}
                {isNew && (
                    <div className="space-y-4">
                        <p
                            id={descriptionId}
                            className="text-sm leading-relaxed text-secondary-400"
                        >
                            {entry === 'signals'
                                ? t('panelIntroSignals')
                                : t('panelIntroFearGreed')}
                        </p>
                        <MailAlertGuestForm
                            topic={symbolAlertTopic(symbol, entry)}
                            accountEmail={state.accountEmail}
                            onSubscribed={panel.handleSubscribed}
                        />
                    </div>
                )}
                {isReady && (
                    <SymbolAlertSwitches
                        symbol={symbol}
                        state={state}
                        entry={entry}
                        queryKey={panel.queryKey}
                        descriptionId={descriptionId}
                        onNotice={panel.setNotice}
                        onGuestStopped={panel.handleGuestStopped}
                    />
                )}
            </div>
            {/* 상태 줄은 늘 렌더해 두어 내용이 바뀔 때 읽히게 한다(불러오는 중, 켰어요·껐어요, 실패 이유). */}
            <p
                role="status"
                aria-live="polite"
                className={cn(
                    'mt-2 min-h-5 text-sm',
                    panel.notice?.tone === 'error' && !panel.isPending
                        ? 'text-ui-danger-text'
                        : 'text-secondary-300'
                )}
            >
                {panel.isPending ? t('loading') : panel.notice?.text}
            </p>
            <div className="mt-2 flex justify-end">
                <button
                    type="button"
                    onClick={onClose}
                    // 누를 수 있는 것은 채움·테두리·파란 글자+화살표 중 하나로 보인다(DESIGN.md#DS-20). 닫기는 보조 동작이라 테두리다.
                    className={cn(BUTTON_OUTLINE, 'h-11 px-4 text-sm')}
                >
                    {t('close')}
                </button>
            </div>
        </ModalShell>
    );
}
