'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import type {
    SymbolMailAlertKind,
    SymbolMailAlertState,
} from '@/entities/mail-alert/model';
import type { QUERY_KEYS } from '@/shared/config/queryConfig';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { Switch } from '@/shared/ui/Switch';
import {
    useSymbolAlertSwitch,
    type SymbolAlertNotice,
} from '../hooks/useSymbolAlertSwitch';

type ReadyState = Extract<SymbolMailAlertState, { status: 'ready' }>;

interface SwitchRowProps {
    readonly symbol: string;
    readonly kind: SymbolMailAlertKind;
    readonly label: string;
    readonly checked: boolean;
    /** 아직 아무 알림도 켜지 않은 사람에게 이 줄을 다음에 할 일로 보인다(옅은 파란 면과 경계, 굵은 글자). */
    readonly isSuggested: boolean;
    readonly queryKey: ReturnType<typeof QUERY_KEYS.mailAlertSymbolState>;
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    readonly onGuestStopped: () => void;
}

const ROW =
    'flex min-h-11 items-center justify-between gap-4 rounded-lg border px-3 py-3';
/** 평소 줄: 경계 없는 면. 경계 폭은 강조 줄과 같게 두어 강조가 바뀌어도 줄이 움직이지 않는다. */
const ROW_PLAIN = 'border-transparent';
/** 강조 줄. 켜진 컨트롤과 같은 면·경계 토큰이다(`buttonStyles`의 `CONTROL_ON`과 같은 대비). */
const ROW_SUGGESTED = 'border-primary-500 bg-primary-500/15';

/** 스위치 한 줄. 줄마다 자기 저장 요청과 진행 상태를 가진다. */
function SwitchRow({
    symbol,
    kind,
    label,
    checked,
    isSuggested,
    queryKey,
    onNotice,
    onGuestStopped,
}: SwitchRowProps) {
    const labelId = useId();
    const { pending, toggle } = useSymbolAlertSwitch({
        symbol,
        kind,
        queryKey,
        onNotice,
        onGuestStopped,
    });
    return (
        <li className={cn(ROW, isSuggested ? ROW_SUGGESTED : ROW_PLAIN)}>
            <span
                id={labelId}
                className={cn(
                    'text-sm text-secondary-100',
                    isSuggested && 'font-semibold'
                )}
            >
                {label}
            </span>
            <Switch
                checked={checked}
                onCheckedChange={toggle}
                pending={pending}
                labelledBy={labelId}
            />
        </li>
    );
}

/** 회원은 정기 리포트와 알림이 함께 있는 메일 설정, 비회원은 알림만 있는 설정 화면으로 간다. */
const SETTINGS_PATH: Record<ReadyState['owner'], string> = {
    member: '/email-report',
    guest: '/email-report/alerts',
};

interface SymbolAlertSwitchesProps {
    readonly symbol: string;
    readonly state: ReadyState;
    /** 패널을 연 자리의 스위치. 아무 알림도 켜지 않은 상태에서 이 줄을 강조한다. */
    readonly entry: SymbolMailAlertKind;
    readonly queryKey: ReturnType<typeof QUERY_KEYS.mailAlertSymbolState>;
    /** 받는 주소 문장의 id — 패널이 `aria-describedby`로 가리킨다. */
    readonly descriptionId: string;
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    readonly onGuestStopped: () => void;
}

/**
 * 종목 알림 패널의 본문: 이 종목의 두 스위치(추세·주요 신호, 공포 탐욕), 받는 주소, 메일 설정 링크. 스위치는
 * 누르면 바로 저장한다(DESIGN.md#DS-21). 둘 다 꺼져 있으면 패널을 연 자리의 스위치 줄을 강조해, 여기서 할 일이
 * 그 스위치를 켜는 것임을 보인다. 하나라도 켜면 강조는 사라진다.
 */
export function SymbolAlertSwitches({
    symbol,
    state,
    entry,
    queryKey,
    descriptionId,
    onNotice,
    onGuestStopped,
}: SymbolAlertSwitchesProps) {
    const t = useTranslations('features.mail-alert');
    const hasNothingOn = !state.signals && !state.fearGreed;
    return (
        <div>
            <ul className="space-y-1">
                <SwitchRow
                    symbol={symbol}
                    kind="signals"
                    label={t('switchSignals')}
                    checked={state.signals}
                    isSuggested={hasNothingOn && entry === 'signals'}
                    queryKey={queryKey}
                    onNotice={onNotice}
                    onGuestStopped={onGuestStopped}
                />
                <SwitchRow
                    symbol={symbol}
                    kind="fearGreed"
                    label={t('switchFearGreed')}
                    checked={state.fearGreed}
                    isSuggested={hasNothingOn && entry === 'fearGreed'}
                    queryKey={queryKey}
                    onNotice={onNotice}
                    onGuestStopped={onGuestStopped}
                />
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 px-3">
                <p id={descriptionId} className="text-sm text-secondary-400">
                    {t('panelSendTo', { email: state.maskedEmail })}
                </p>
                <Link
                    href={SETTINGS_PATH[state.owner]}
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {t('settingsLink')} <span aria-hidden="true">→</span>
                </Link>
            </div>
        </div>
    );
}
