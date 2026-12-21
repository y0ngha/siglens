'use client';

import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useId, useRef, useState, type ReactNode } from 'react';
import type { ChartAlertLevel } from '@/entities/mail-alert/lib/chartPriceAlert';
import { formatAlertPrice } from '@/entities/mail-alert/lib/formatAlertPrice';
import { MAIL_ALERT_SEND_HOURS_KST } from '@/entities/mail-alert/lib/mailAlertConstants';
import {
    PRICE_ALERT_MAX_ACTIVE,
    PRICE_ALERT_TTL_DAYS,
} from '@/entities/mail-alert/lib/priceAlertConstants';
import type { PriceAlertRecord } from '@/shared/db/types';
import { localePath } from '@/shared/i18n/locales';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { useChartPriceAlertOptions } from '../hooks/useChartPriceAlertOptions';
import { useCreateChartPriceAlert } from '../hooks/useCreateChartPriceAlert';
import { usePriceAlertCodeFlow } from '../hooks/usePriceAlertProposal';
import {
    priceAlertOutcomeOf,
    type PriceAlertOutcome,
} from '../lib/priceAlertOutcome';

/** 이메일·코드 단계는 코드가 필요한 사람이 고른 뒤에만 내려받는다. */
const PriceAlertGuestForm = dynamic(
    () => import('./PriceAlertGuestForm').then(mod => mod.PriceAlertGuestForm),
    { ssr: false }
);

interface ChartPriceAlertProps {
    readonly symbol: string;
    /** 알림을 걸 수 있는 시장 — 미국·한국 주식뿐이다. */
    readonly market: PriceAlertRecord['market'];
    /**
     * 카드가 지금 보여 주는(가려지지 않은) 가격대 — 버튼을 둘지와 자리표시 줄 수만 정한다. 비면 버튼도 그리지 않는다.
     * 패널의 가격은 이 값이 아니라 서버가 고른 옵션이다.
     */
    readonly levels: readonly ChartAlertLevel[];
}

/** 첫 발송 시각부터 마지막 재시도 슬롯의 한 시간 뒤까지가 "N시에서 M시 사이"다(대화의 알림 카드와 같다). */
function sendWindow(market: ChartPriceAlertProps['market']): {
    from: number;
    to: number;
} {
    const [first, final] =
        MAIL_ALERT_SEND_HOURS_KST[market === 'kr' ? 'kr_close' : 'morning'];
    return { from: first, to: final + 1 };
}

const OPTION_CLASS = 'min-h-11 w-full justify-start px-3 text-left text-sm';

/**
 * 분석 카드 아래 다음 행동 줄의 테두리 버튼 "이 가격대 알림 받기"와, 누르면 그 아래에 열리는 작은 패널.
 *
 * 패널은 카드가 보이는 가격대(저항선, 지지선, 흐름이 깨지는 가격)만 고르게 한다 — 가려진 값은 목록에 없다. 고르면 종목과 종류만
 * 서버로 가고(`createChartPriceAlertAction`), 서버가 가격을 최신 분석에서 다시 읽어 AI 대화와 같은 규칙·흐름으로 만든다.
 * 확인된 주소가 없는 사람은 같은 메일 코드 확인 폼(`PriceAlertGuestForm`)이 이어받는다. 결과 문장과 한도(10개)는 AI 대화의
 * 알림 카드와 같다.
 *
 * 패널은 이 줄의 맨 아래에 붙으므로 열고 닫아도 위쪽 내용은 움직이지 않는다. 버튼은 `min-h-11`이다.
 */
export function ChartPriceAlert(props: ChartPriceAlertProps) {
    const t = useTranslations('features.mail-alert');
    const panelId = useId();
    const [open, setOpen] = useState(false);
    // 고를 것이 없으면 버튼도 없다.
    if (props.levels.length === 0) return null;
    return (
        <>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen(previous => !previous)}
                className={cn(BUTTON_OUTLINE, 'min-h-11 w-full px-4 text-sm')}
            >
                {t('chartAlertCta')}
            </button>
            {/* 본문(만들기·코드 흐름·옵션 읽기의 상태)은 열려 있는 동안만 산다 — 닫으면 모두 비워지고 다시 열면 새로 읽는다. */}
            {open && <ChartPriceAlertPanel {...props} panelId={panelId} />}
        </>
    );
}

function ChartPriceAlertPanel({
    symbol,
    market,
    levels,
    panelId,
}: ChartPriceAlertProps & { readonly panelId: string }) {
    const t = useTranslations('features.mail-alert');
    const locale = useResolvedLocale();
    const panelRef = useRef<HTMLElement>(null);
    const create = useCreateChartPriceAlert();
    // 패널에 보이는 가격은 서버가 고른 값이다 — 눌렀을 때 만들기가 같은 점검으로 같은 값을 쓴다.
    const options = useChartPriceAlertOptions(symbol);
    const offered =
        options.data?.status === 'ready' ? options.data.options : [];
    // 읽기 한도에 걸린 것은 "고를 것 없음"과 다른 안내다 — 잠시 뒤 다시 시도하라고 말한다.
    const readLimited = options.data?.status === 'rate_limited';
    const codeFlow = usePriceAlertCodeFlow();

    const price = (value: number): string => formatAlertPrice(value, market);
    const labelOf = (level: ChartAlertLevel): string => {
        switch (level.kind) {
            case 'resistance':
                return t('chartAlertResistance', {
                    price: price(level.price),
                });
            case 'support':
                return t('chartAlertSupport', { price: price(level.price) });
            case 'invalidation':
                return t('chartAlertInvalidation', {
                    price: price(level.price),
                });
        }
    };

    const outcome =
        priceAlertOutcomeOf(create.data?.result) ??
        priceAlertOutcomeOf(codeFlow.confirmState);
    // 값이 어긋났거나 이미 닿은 결과는 막다른 길이 아니다 — 문장은 남기고 최신 옵션을 다시 읽어 다시 고르게 한다.
    const terminal =
        outcome !== null &&
        outcome.kind !== 'proposal_expired' &&
        outcome.kind !== 'unavailable' &&
        outcome.kind !== 'already_met';
    const token = create.data?.token ?? null;
    const needsCode =
        outcome === null &&
        create.data?.result.status === 'needs_code' &&
        token !== null;
    const rateLimited = create.data?.result.status === 'rate_limited';

    const outcomeText = (done: PriceAlertOutcome): ReactNode => {
        switch (done.kind) {
            case 'created':
                // 회원은 알림 메일 설정 화면이 알아본다. 비회원은 메일 속 설정 링크로 관리한다.
                return done.owner === 'member' ? (
                    <>
                        {t('priceAlertCreated', {
                            email: done.maskedEmail,
                        })}{' '}
                        <Link
                            href="/email-report/alerts"
                            prefetch={false}
                            className="text-primary-400 underline underline-offset-2 hover:text-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                        >
                            {t('manage')}
                        </Link>
                    </>
                ) : (
                    t('priceAlertCreatedGuest', {
                        email: done.maskedEmail,
                    })
                );
            case 'already_met':
                return t('priceAlertAlreadyMet');
            case 'exists':
                return t('priceAlertExists');
            case 'limit_reached':
                return t('priceAlertLimit', {
                    max: PRICE_ALERT_MAX_ACTIVE,
                });
            case 'proposal_expired':
                return t('priceAlertExpired');
            case 'unavailable':
                return t('priceAlertUnavailable');
        }
    };

    const pick = (level: ChartAlertLevel): void => {
        if (create.isPending) return;
        // 고른 버튼이 사라지므로 포커스를 패널 자체에 둔다(AX-6).
        create.mutate(
            { symbol, kind: level.kind, shownPrice: level.price },
            {
                onSettled: result => {
                    // 서버가 다른 가격이라거나 만들 수 없다고 하면 보인 옵션이 낡았다 — 다시 읽는다.
                    const status = result?.result.status;
                    if (
                        status === undefined ||
                        status === 'proposal_expired' ||
                        status === 'unavailable' ||
                        status === 'already_met'
                    )
                        void options.refetch();
                    panelRef.current?.focus();
                },
            }
        );
    };

    const rule = (): string => {
        const window = sendWindow(market);
        return market === 'kr'
            ? t('priceAlertRuleDaysKr', {
                  ...window,
                  days: PRICE_ALERT_TTL_DAYS,
              })
            : t('priceAlertRuleDays', {
                  ...window,
                  days: PRICE_ALERT_TTL_DAYS,
              });
    };

    return (
        <section
            id={panelId}
            ref={panelRef}
            tabIndex={-1}
            aria-label={t('chartAlertTitle')}
            data-chart-price-alert
            className="flex flex-col gap-2 border-t border-secondary-700 pt-3 focus-visible:outline-none"
        >
            <p className="text-sm font-medium text-secondary-100">
                {t('chartAlertTitle')}
            </p>
            {!terminal && !needsCode && options.isPending && (
                // 고를 자리와 같은 높이의 자리표시 — 도착해도 아래가 움직이지 않는다(카드가 보인 개수만큼).
                <ul
                    aria-busy
                    data-chart-price-alert-loading
                    className="flex flex-col gap-2"
                >
                    {levels.map(level => (
                        <li
                            key={level.kind}
                            className="h-11 animate-pulse rounded-lg bg-secondary-800"
                        />
                    ))}
                </ul>
            )}
            {!terminal && !needsCode && readLimited && (
                <p className="text-sm text-ui-danger-text">
                    {t('errRateLimited')}
                </p>
            )}
            {outcome === null &&
                !needsCode &&
                !options.isPending &&
                !readLimited &&
                offered.length === 0 && (
                    <p className="text-sm text-secondary-300">
                        {t('priceAlertUnavailable')}
                    </p>
                )}
            {!terminal && !needsCode && offered.length > 0 && (
                <>
                    <ul className="flex flex-col gap-2">
                        {offered.map(level => (
                            <li key={level.kind} className="contents">
                                <button
                                    type="button"
                                    aria-disabled={create.isPending}
                                    onClick={() => pick(level)}
                                    className={cn(BUTTON_OUTLINE, OPTION_CLASS)}
                                >
                                    {labelOf(level)}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs leading-4 text-secondary-400">
                        {rule()}
                    </p>
                </>
            )}
            {needsCode && (
                <PriceAlertGuestForm
                    token={token}
                    accountEmail={create.data?.accountEmail ?? null}
                    privacyHref={localePath(locale, '/privacy')}
                    flow={codeFlow}
                />
            )}
            <div aria-live="polite" className="empty:hidden">
                {outcome === null ? null : (
                    <p className="text-sm text-secondary-100">
                        {outcomeText(outcome)}
                    </p>
                )}
                {rateLimited ? (
                    <p className="text-sm text-ui-danger-text">
                        {t('errRateLimited')}
                    </p>
                ) : null}
            </div>
        </section>
    );
}
