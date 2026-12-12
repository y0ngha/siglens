'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import type {
    SymbolMailAlertKind,
    SymbolMailAlertState,
} from '@/entities/mail-alert/model';
import type { QUERY_KEYS } from '@/shared/config/queryConfig';
import { BUTTON_PRIMARY, LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { Switch } from '@/shared/ui/Switch';
import {
    switchMutationKey,
    useSymbolAlertSwitch,
    type SymbolAlertNotice,
} from '../hooks/useSymbolAlertSwitch';
import { setGuestAlertKnown } from '../lib/guestAlertIdentity';
import { SYMBOL_ALERT_SETTINGS_PATH } from '../lib/symbolAlertSettingsPath';
import {
    withCategory,
    withZone,
    type ReadySymbolAlertState,
} from '../lib/symbolAlertState';
import {
    FearGreedZoneChips,
    SymbolCategorySwitches,
    type SymbolAlertOptionBindings,
} from './SymbolAlertOptions';

type ReadyState = ReadySymbolAlertState;

const ROW =
    'flex min-h-11 items-start justify-between gap-4 rounded-lg px-3 py-2';

interface FearGreedRowProps {
    readonly symbol: string;
    readonly checked: boolean;
    readonly queryKey: ReturnType<typeof QUERY_KEYS.mailAlertSymbolState>;
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    readonly onGuestStopped: () => void;
}

/** 공포 탐욕 항목 전체를 켜고 끄는 줄(켜면 극단 구간이 기본이다). 구간 칩은 이 줄 아래에 따로 있다. */
function FearGreedRow({
    symbol,
    checked,
    queryKey,
    onNotice,
    onGuestStopped,
}: FearGreedRowProps) {
    const t = useTranslations('features.mail-alert');
    const labelId = useId();
    const { pending, toggle } = useSymbolAlertSwitch({
        symbol,
        kind: 'fearGreed',
        queryKey,
        onNotice,
        onGuestStopped,
    });
    return (
        <li className={ROW}>
            <span id={labelId} className="text-sm text-secondary-100">
                {t('switchFearGreedZones')}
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

interface ReceiveButtonProps {
    readonly symbol: string;
    readonly kind: SymbolMailAlertKind;
    readonly queryKey: ReturnType<typeof QUERY_KEYS.mailAlertSymbolState>;
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    readonly onGuestStopped: () => void;
}

/**
 * 아무 알림도 켜지 않은 사람에게 이 패널의 한 가지 할 일. 패널을 연 자리의 기본 선택을 한 번에 켠다(추세·신호는 모든
 * 범주, 공포 탐욕은 극단 구간). 이후 아래 스위치로 줄인다.
 */
function ReceiveButton({
    symbol,
    kind,
    queryKey,
    onNotice,
    onGuestStopped,
}: ReceiveButtonProps) {
    const t = useTranslations('features.mail-alert');
    const { pending, toggle } = useSymbolAlertSwitch({
        symbol,
        kind,
        queryKey,
        onNotice,
        onGuestStopped,
    });
    return (
        <button
            type="button"
            aria-disabled={pending}
            onClick={() => toggle(true)}
            className={cn(BUTTON_PRIMARY, 'mb-3 h-11 w-full px-5 text-sm')}
        >
            {kind === 'signals' ? t('receiveSignals') : t('receiveFearGreed')}
        </button>
    );
}

interface SymbolAlertSwitchesProps {
    readonly symbol: string;
    readonly state: ReadyState;
    /** 패널을 연 자리의 스위치. 아무 알림도 켜지 않은 상태에서 이 항목의 받기 버튼을 둔다. */
    readonly entry: SymbolMailAlertKind;
    readonly queryKey: ReturnType<typeof QUERY_KEYS.mailAlertSymbolState>;
    /** 받는 주소 문장의 id — 패널이 `aria-describedby`로 가리킨다. */
    readonly descriptionId: string;
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    readonly onGuestStopped: () => void;
}

/**
 * 종목 알림 패널의 본문: 추세·가격대·매매 계획·매수 신호·매도 신호 스위치 다섯, 공포 탐욕 스위치(켜면 받을 구간 칩), 받는
 * 주소, 메일 설정 링크. 스위치는 누르면 바로 저장한다(DESIGN.md#DS-21). 아무 알림도 켜지 않았으면 패널을 연 자리의 기본 선택을
 * 켜는 버튼 하나가 맨 위에 채움으로 있고, 하나라도 켜면 사라진다.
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
    const queryClient = useQueryClient();
    const hasNothingOn = !state.signals && !state.fearGreed;
    const mutationKey = switchMutationKey(symbol);
    const update = (change: (current: ReadyState) => ReadyState): void => {
        queryClient.setQueryData<SymbolMailAlertState>(queryKey, current =>
            current?.status === 'ready' ? change(current) : current
        );
    };
    const bindings: SymbolAlertOptionBindings = {
        target: { symbol },
        onCategoryChange: (category, on) =>
            update(current => withCategory(current, category, on)),
        onZoneChange: (zone, on) =>
            update(current => withZone(current, zone, on)),
        onNotice,
        // 비회원이 마지막 받을 것을 껐다: 서버가 신청 정보와 쿠키를 지웠다. 회원은 계정 주소로 다시 켤 수 있어 상태만 맞춘다.
        onSubscriberRemoved: () => {
            if (state.owner === 'guest') {
                setGuestAlertKnown(false);
                const stopped: SymbolMailAlertState = {
                    status: 'new',
                    accountEmail: null,
                };
                queryClient.setQueryData(queryKey, stopped);
                onGuestStopped();
                return;
            }
            void queryClient.invalidateQueries({ queryKey });
        },
        // 같은 종목의 저장이 아직 진행 중이면 맞추지 않는다: 마지막으로 끝나는 요청이 맞춘다(그 시점에도 이 요청이 세어진다).
        onSaved: () => {
            if (queryClient.isMutating({ mutationKey }) > 1) return;
            void queryClient.invalidateQueries({ queryKey });
        },
        mutationKey,
    };
    return (
        <div>
            {hasNothingOn && (
                <ReceiveButton
                    symbol={symbol}
                    kind={entry}
                    queryKey={queryKey}
                    onNotice={onNotice}
                    onGuestStopped={onGuestStopped}
                />
            )}
            <ul className="space-y-1">
                <SymbolCategorySwitches
                    categories={state.categories}
                    bindings={bindings}
                    rowClassName={ROW}
                />
                <FearGreedRow
                    symbol={symbol}
                    checked={state.fearGreed}
                    queryKey={queryKey}
                    onNotice={onNotice}
                    onGuestStopped={onGuestStopped}
                />
                {state.fearGreed && (
                    <li className="px-3 pb-2">
                        <FearGreedZoneChips
                            zones={state.fearGreedZones}
                            bindings={bindings}
                        />
                    </li>
                )}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 px-3">
                <p id={descriptionId} className="text-sm text-secondary-400">
                    {t('panelSendTo', { email: state.maskedEmail })}
                </p>
                <Link
                    href={SYMBOL_ALERT_SETTINGS_PATH[state.owner]}
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {t('settingsLink')} <span aria-hidden="true">→</span>
                </Link>
            </div>
        </div>
    );
}
