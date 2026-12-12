'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback, useId, useState } from 'react';
import { DEFAULT_FEAR_GREED_ALERT_ZONES } from '@/entities/mail-alert/lib/mailAlertConstants';
import type {
    FearGreedMailAlertState,
    MailAlertFearGreedMarket,
} from '@/entities/mail-alert/model';
import {
    BUTTON_GHOST,
    BUTTON_PRIMARY,
    LINK_ACTION,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ModalShell } from '@/shared/ui/ModalShell';
import { Switch } from '@/shared/ui/Switch';
import {
    useFearGreedAlertState,
    type FearGreedAlertStateKey,
} from '../hooks/useFearGreedAlertState';
import {
    fearGreedMutationKey,
    useFearGreedAlertSwitch,
} from '../hooks/useFearGreedAlertSwitch';
import type { SymbolAlertNotice } from '../hooks/useSymbolAlertSwitch';
import {
    receivesAny,
    withMarketZone,
    zonesOf,
    type ReadyFearGreedAlertState,
} from '../lib/fearGreedAlertState';
import { setGuestAlertKnown } from '../lib/guestAlertIdentity';
import { SYMBOL_ALERT_SETTINGS_PATH } from '../lib/symbolAlertSettingsPath';
import type { MailAlertTopicRequest } from '../lib/topicRequest';
import { MailAlertGuestForm } from './MailAlertGuestForm';
import {
    FearGreedZoneChips,
    type SymbolAlertOptionBindings,
} from './SymbolAlertOptions';

/** 패널이 다루는 시장: 홈은 미국과 한국, 공포 탐욕 지수 화면은 그 시장 하나. */
export type FearGreedAlertMarkets = readonly [
    MailAlertFearGreedMarket,
    ...MailAlertFearGreedMarket[],
];

const ROW =
    'flex min-h-11 items-center justify-between gap-4 rounded-lg px-3 py-2';

interface PanelContext {
    readonly markets: FearGreedAlertMarkets;
    readonly queryKey: FearGreedAlertStateKey;
    readonly onNotice: (notice: SymbolAlertNotice) => void;
    readonly onGuestStopped: () => void;
}

interface MarketRowProps {
    readonly market: MailAlertFearGreedMarket;
    readonly label: string;
    readonly state: ReadyFearGreedAlertState;
    readonly context: PanelContext;
}

/** 시장 한 줄: 이름과 스위치. 켜져 있으면 받을 구간 칩이 아래에 붙는다(종목 패널의 공포 탐욕 줄과 같은 모양). */
function MarketRow({ market, label, state, context }: MarketRowProps) {
    const queryClient = useQueryClient();
    const labelId = useId();
    const { queryKey, onNotice, onGuestStopped } = context;
    const mutationKey = fearGreedMutationKey(context.markets);
    const { pending, toggle } = useFearGreedAlertSwitch({
        markets: context.markets,
        targets: [market],
        queryKey,
        onNotice,
        onGuestStopped,
    });
    const zones = zonesOf(state, market);
    const bindings: SymbolAlertOptionBindings = {
        target: { market },
        // 시장 알림에는 범주가 없다. 칩은 구간만 바꾼다.
        onCategoryChange: () => {},
        onZoneChange: (zone, on) =>
            queryClient.setQueryData<FearGreedMailAlertState>(
                queryKey,
                current =>
                    current?.status === 'ready'
                        ? withMarketZone(current, market, zone, on)
                        : current
            ),
        onNotice,
        onSubscriberRemoved: () => {
            if (state.owner === 'guest') {
                setGuestAlertKnown(false);
                const stopped: FearGreedMailAlertState = {
                    status: 'new',
                    accountEmail: null,
                };
                queryClient.setQueryData(queryKey, stopped);
                onGuestStopped();
                return;
            }
            void queryClient.invalidateQueries({ queryKey });
        },
        // 같은 패널의 저장이 아직 진행 중이면 맞추지 않는다: 마지막으로 끝나는 요청이 맞춘다.
        onSaved: () => {
            if (queryClient.isMutating({ mutationKey }) > 1) return;
            void queryClient.invalidateQueries({ queryKey });
        },
        mutationKey,
    };
    return (
        <li>
            <div className={ROW}>
                <span id={labelId} className="text-sm text-secondary-100">
                    {label}
                </span>
                <Switch
                    checked={zones.length > 0}
                    onCheckedChange={toggle}
                    pending={pending}
                    labelledBy={labelId}
                />
            </div>
            {zones.length > 0 && (
                <div className="px-3 pb-2">
                    <FearGreedZoneChips zones={zones} bindings={bindings} />
                </div>
            )}
        </li>
    );
}

interface ReceiveButtonProps {
    readonly context: PanelContext;
}

/** 아무 시장도 받지 않을 때 패널의 한 가지 할 일: 패널의 시장 전부를 기본 구간(극단 구간)으로 켠다. */
function ReceiveButton({ context }: ReceiveButtonProps) {
    const t = useTranslations('features.mail-alert');
    const { pending, toggle } = useFearGreedAlertSwitch({
        markets: context.markets,
        targets: context.markets,
        queryKey: context.queryKey,
        onNotice: context.onNotice,
        onGuestStopped: context.onGuestStopped,
    });
    return (
        <button
            type="button"
            aria-disabled={pending}
            onClick={() => toggle(true)}
            className={cn(BUTTON_PRIMARY, 'mb-3 h-11 w-full px-5 text-sm')}
        >
            {t('receiveFearGreed')}
        </button>
    );
}

function requestOf(markets: FearGreedAlertMarkets): MailAlertTopicRequest {
    return markets.length === 1
        ? { kind: 'fear_greed', market: markets[0] }
        : { kind: 'fear_greed_markets', markets };
}

interface FearGreedAlertPanelProps {
    readonly markets: FearGreedAlertMarkets;
    /** 화면이 번역한 제목. */
    readonly title: string;
    readonly onClose: () => void;
}

/**
 * 공포 탐욕 지수 알림 패널(홈 카드, 공포 탐욕 지수 화면의 카드가 연다). 종목 알림 패널(`SymbolAlertPanel`)과 같은 흐름이다:
 * 열리면 시장별 상태를 읽어, 코드 없이 켜고 끌 수 있으면(회원, 같은 브라우저에서 신청한 주소) 시장마다 스위치와 받을 구간
 * 칩을 바로 보이고, 처음이면 이메일과 인증 코드를 거친 뒤 같은 패널의 스위치 화면으로 온다. 저장 결과는 패널 안의 상태 줄에
 * 알린다(모달 위에는 토스트가 보이지 않는다).
 */
export function FearGreedAlertPanel({
    markets,
    title,
    onClose,
}: FearGreedAlertPanelProps) {
    const t = useTranslations('features.mail-alert');
    const titleId = useId();
    const descriptionId = useId();
    const queryClient = useQueryClient();
    const [notice, setNotice] = useState<SymbolAlertNotice | null>(null);
    const [isGuestStopped, setGuestStopped] = useState(false);
    const { query, queryKey } = useFearGreedAlertState(markets, {
        requested: true,
    });
    const state = query.data;
    const isNew = state?.status === 'new' && !isGuestStopped;
    const isReady = state?.status === 'ready' && !isGuestStopped;
    // 인증 전 회원이 자기 계정 주소를 확인하면 그 행은 계정에 연결돼 회원 소유가 된다.
    const subscribedOwner =
        state?.status === 'new' && state.accountEmail !== null
            ? 'member'
            : 'guest';
    const marketLabels: Record<MailAlertFearGreedMarket, string> = {
        us: t('marketUs'),
        kr: t('marketKr'),
        crypto: t('marketCrypto'),
    };

    // 코드 확인으로 막 신청했다: 패널의 시장 전부가 기본 구간으로 켜진 상태로 스위치 화면에 오고, 곧 서버 값으로 맞춘다.
    const handleSubscribed = useCallback(
        (maskedEmail: string): void => {
            setGuestStopped(false);
            const subscribed: FearGreedMailAlertState = {
                status: 'ready',
                owner: subscribedOwner,
                maskedEmail,
                zones: Object.fromEntries(
                    markets.map(market => [
                        market,
                        DEFAULT_FEAR_GREED_ALERT_ZONES,
                    ])
                ),
            };
            queryClient.setQueryData(queryKey, subscribed);
            void queryClient.invalidateQueries({ queryKey });
        },
        [markets, queryClient, queryKey, subscribedOwner]
    );
    const context: PanelContext = {
        markets,
        queryKey,
        onNotice: setNotice,
        onGuestStopped: () => setGuestStopped(true),
    };

    return (
        <ModalShell
            titleId={titleId}
            descriptionId={isNew || isReady ? descriptionId : undefined}
            onClose={onClose}
            focusPanel
            busy={query.isPending}
            className="max-w-md bg-secondary-900 p-6 shadow-2xl ring-1 ring-secondary-700"
        >
            <h2
                id={titleId}
                className="text-lg font-semibold text-balance text-secondary-50"
            >
                {title}
            </h2>
            <div className="mt-3">
                {(query.isError || state?.status === 'unavailable') && (
                    <p role="alert" className="text-sm text-ui-danger-text">
                        {t('errUnavailable')}
                    </p>
                )}
                {isGuestStopped && (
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
                            {t('panelIntroFearGreedMarket')}
                        </p>
                        <MailAlertGuestForm
                            topic={requestOf(markets)}
                            accountEmail={state.accountEmail}
                            onSubscribed={handleSubscribed}
                        />
                    </div>
                )}
                {isReady && (
                    <div>
                        {!receivesAny(state, markets) && (
                            <ReceiveButton context={context} />
                        )}
                        <ul className="space-y-1">
                            {markets.map(market => (
                                <MarketRow
                                    key={market}
                                    market={market}
                                    label={marketLabels[market]}
                                    state={state}
                                    context={context}
                                />
                            ))}
                        </ul>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 px-3">
                            <p
                                id={descriptionId}
                                className="text-sm text-secondary-400"
                            >
                                {t('panelSendTo', {
                                    email: state.maskedEmail,
                                })}
                            </p>
                            <Link
                                href={SYMBOL_ALERT_SETTINGS_PATH[state.owner]}
                                prefetch={false}
                                className={LINK_ACTION}
                            >
                                {t('settingsLink')}{' '}
                                <span aria-hidden="true">→</span>
                            </Link>
                        </div>
                    </div>
                )}
            </div>
            {/* 상태 줄은 늘 렌더해 두어 내용이 바뀔 때 읽히게 한다(불러오는 중, 켰어요·껐어요, 실패 이유). */}
            <p
                role="status"
                aria-live="polite"
                className={cn(
                    'mt-2 min-h-5 text-sm',
                    notice?.tone === 'error' && !query.isPending
                        ? 'text-ui-danger-text'
                        : 'text-secondary-300'
                )}
            >
                {query.isPending ? t('loading') : notice?.text}
            </p>
            <div className="mt-2 flex justify-end">
                <button
                    type="button"
                    onClick={onClose}
                    // 닫기는 3순위라 고스트다(DESIGN.md#DS-20). 테두리면 패널 안의 받기 버튼·스위치와 다툰다.
                    className={cn(BUTTON_GHOST, 'h-11 px-4 text-sm')}
                >
                    {t('close')}
                </button>
            </div>
        </ModalShell>
    );
}
