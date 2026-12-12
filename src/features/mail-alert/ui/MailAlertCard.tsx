'use client';

import type { SignalType } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useId, useState } from 'react';
import type {
    MailAlertFearGreedMarket,
    MailAlertMarketWrapMarket,
} from '@/entities/mail-alert/model';
import {
    BUTTON_CHIP_SELECTED,
    BUTTON_OUTLINE,
    BUTTON_PRIMARY,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { BellIcon } from '@/shared/ui/StrokeIcons';
import { useFearGreedAlertState } from '../hooks/useFearGreedAlertState';
import { useSymbolAlertState } from '../hooks/useSymbolAlertState';
import { receivesAny } from '../lib/fearGreedAlertState';
import type { MailAlertTopicRequest } from '../lib/topicRequest';

const MailAlertDialog = dynamic(
    () => import('./MailAlertDialog').then(m => m.MailAlertDialog),
    { ssr: false }
);
const SymbolAlertPanel = dynamic(
    () => import('./SymbolAlertPanel').then(m => m.SymbolAlertPanel),
    { ssr: false }
);
const FearGreedAlertPanel = dynamic(
    () => import('./FearGreedAlertPanel').then(m => m.FearGreedAlertPanel),
    { ssr: false }
);

/** 공포 탐욕 지수 허브의 카드(시장 하나, 시장 이름을 받는다). 공포 탐욕 알림 패널을 연다. */
interface FearGreedMarketCardTarget {
    readonly kind: 'fear_greed';
    readonly market: MailAlertFearGreedMarket;
    /** 서버가 번역한 시장 이름(미국·한국·크립토). */
    readonly marketLabel: string;
}

/**
 * 홈의 카드: 공포 탐욕 시장 둘 이상을 한 패널에서 시장마다 켜고 받을 구간을 고른다. 문구에 시장 이름을 따로 넣지 않고 시장
 * 조합마다 문구가 있다(지금은 미국과 한국).
 */
interface FearGreedMarketsCardTarget {
    readonly kind: 'fear_greed_markets';
    readonly markets: readonly [
        MailAlertFearGreedMarket,
        MailAlertFearGreedMarket,
        ...MailAlertFearGreedMarket[],
    ];
}

type FearGreedCardTarget =
    | FearGreedMarketCardTarget
    | FearGreedMarketsCardTarget;

/** 화면 하나의 항목을 받는 카드: 신호별 종목 허브(신호 이름을 받는다) 또는 시장 글 화면. 신청 대화상자를 연다. */
type TopicCardTarget =
    | {
          readonly kind: 'signal';
          readonly signalType: SignalType;
          /** 서버가 번역한 신호 이름. */
          readonly hubName: string;
      }
    /** 시장 글 화면의 카드: 아침 미국 증시 마감 요약. 이 카드는 그 메일을 받으라고 있는 자리라 채움 버튼이다. */
    | {
          readonly kind: 'market_wrap';
          readonly market: MailAlertMarketWrapMarket;
      };

/** 종목 공포 탐욕 탭의 카드: 그 종목의 공포 탐욕 알림. 종목 알림 패널을 연다. */
interface SymbolFearGreedCardTarget {
    readonly kind: 'symbol_fear_greed';
    /** 대문자 심볼. */
    readonly symbol: string;
    /** 문구와 패널 제목에 들어가는 종목 표시명. */
    readonly name: string;
}

type MailAlertCardTarget =
    | TopicCardTarget
    | FearGreedCardTarget
    | SymbolFearGreedCardTarget;

interface MailAlertCardProps {
    readonly target: MailAlertCardTarget;
    /**
     * 공포 탐욕 카드의 문구에 시장 이름을 넣는다. 시장별 허브(`/fear-greed*`)는 페이지가 이미 시장을 말하니
     * 꺼 두고, 시장을 알리는 문맥이 없는 홈에서만 켠다. 다른 카드에는 영향이 없다.
     */
    readonly showMarketInLine?: boolean;
    /**
     * 카드 아래의 조용한 한 줄: 이 카드가 받는 것 말고 따로 받을 수 있는 것을 알리고 갈 곳을 링크로 건넨다. 버튼이
     * 아니라 글 링크라 카드의 주 행동(받기 버튼)과 다투지 않는다. `href`는 같은 화면의 해시(`#id`)다.
     */
    readonly hint?: {
        readonly text: string;
        readonly linkLabel: string;
        readonly href: string;
    };
}

const ACTION_BUTTON = cn(
    BUTTON_OUTLINE,
    'h-11 shrink-0 px-4 text-sm whitespace-nowrap'
);
/**
 * 채움 버튼: 종목 공포 탐욕 카드의 "알림 받기"(공포 탐욕 탭의 유일한 주 버튼)와 시장 글 카드의 "매일 아침 메일로 받기"
 * (그 화면의 유일한 주 버튼). 이 카드들은 그 알림을 켜라고 있는 자리다. 신호 허브·공포 탐욕 허브 카드는 화면의 주 내용이
 * 따로 있어 테두리 버튼(`ACTION_BUTTON`)이다.
 */
const ACTION_BUTTON_PRIMARY = cn(
    BUTTON_PRIMARY,
    'h-11 shrink-0 px-5 text-sm whitespace-nowrap'
);
/** 받는 중인 버튼. 크기는 꺼진 버튼과 같게 덮는다(칩 상수는 36px 높이를 함께 담는다). */
const ACTION_BUTTON_ON = cn(BUTTON_CHIP_SELECTED, 'h-11 shrink-0 px-5');

function topicOf(target: TopicCardTarget): MailAlertTopicRequest {
    switch (target.kind) {
        case 'signal':
            return { kind: 'signal', signalType: target.signalType };
        case 'market_wrap':
            return { kind: 'market_wrap', market: target.market };
    }
}

interface TopicCardActionProps {
    readonly target: TopicCardTarget;
}

/** 허브 카드의 버튼: 누르면 그 항목의 신청 대화상자를 연다. */
function TopicCardAction({ target }: TopicCardActionProps) {
    const t = useTranslations('features.mail-alert');
    const [isOpen, setIsOpen] = useState(false);
    const titleOf = (): string => {
        switch (target.kind) {
            case 'signal':
                return t('titleSignalHub', { hubName: target.hubName });
            case 'market_wrap':
                return t('titleMarketWrap');
        }
    };
    const title = titleOf();
    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                onClick={() => setIsOpen(true)}
                className={
                    target.kind === 'market_wrap'
                        ? ACTION_BUTTON_PRIMARY
                        : ACTION_BUTTON
                }
            >
                {target.kind === 'market_wrap'
                    ? t('buttonMarketWrap')
                    : t('button')}
            </button>
            {isOpen && (
                <MailAlertDialog
                    topic={topicOf(target)}
                    title={title}
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    );
}

interface FearGreedCardActionProps {
    readonly target: FearGreedCardTarget;
}

/**
 * 공포 탐욕 카드(홈, 공포 탐욕 지수 화면)의 버튼. 패널의 시장 가운데 하나라도 받고 있으면 받는 중 모양(채운 종)이 되고
 * (DESIGN.md#DS-22), 누르면 시장마다 켜고 받을 구간을 고르는 패널을 연다. 이름과 받는 중 안내는 종목 카드 버튼과 같은
 * 규칙이다(`SymbolCardAction`).
 */
function FearGreedCardAction({ target }: FearGreedCardActionProps) {
    const t = useTranslations('features.mail-alert');
    const [isOpen, setIsOpen] = useState(false);
    const statusId = useId();
    const markets =
        target.kind === 'fear_greed' ? [target.market] : target.markets;
    const { query } = useFearGreedAlertState(markets, { requested: isOpen });
    const isOn =
        query.data?.status === 'ready' && receivesAny(query.data, markets);
    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-describedby={isOn ? statusId : undefined}
                onClick={() => setIsOpen(true)}
                className={isOn ? ACTION_BUTTON_ON : ACTION_BUTTON}
            >
                {isOn && <BellIcon filled className="size-4 shrink-0" />}
                {t('button')}
            </button>
            {isOn && (
                <span id={statusId} className="sr-only">
                    {t('receiving')}
                </span>
            )}
            {isOpen && (
                <FearGreedAlertPanel
                    markets={
                        target.kind === 'fear_greed'
                            ? [target.market]
                            : target.markets
                    }
                    title={
                        target.kind === 'fear_greed'
                            ? t('panelTitleFearGreedMarket', {
                                  market: target.marketLabel,
                              })
                            : t('panelTitleFearGreedUsKr')
                    }
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    );
}

interface SymbolCardActionProps {
    readonly target: SymbolFearGreedCardTarget;
}

/**
 * 종목 공포 탐욕 카드의 버튼. 이 종목의 공포 탐욕 알림이 켜져 있으면 받는 중 모양(채운 종)이 되고(DESIGN.md#DS-22),
 * 누르면 헤더의 알림 버튼과 같은 패널을 공포 탐욕 스위치 자리로 연다. 상태는 헤더 버튼과 같은 쿼리를 읽는다.
 *
 * 패널을 여는 버튼이라 `aria-pressed`가 없고, 보이는 글자(곧 접근성 이름)는 "알림 받기" 하나로 둔다(REACT.md#AX-3).
 * 글자를 "알림 받는 중"으로 바꾸면 이름이 상태마다 바뀌고, 이름만 고정하면 보이는 글자와 이름이 어긋난다(WCAG 2.5.3).
 * 받는 중이라는 사실은 모양과 화면 밖 설명(`aria-describedby`)으로 알린다.
 */
function SymbolCardAction({ target }: SymbolCardActionProps) {
    const t = useTranslations('features.mail-alert');
    const [isOpen, setIsOpen] = useState(false);
    const statusId = useId();
    const { query } = useSymbolAlertState(target.symbol, {
        requested: isOpen,
    });
    const isOn = query.data?.status === 'ready' && query.data.fearGreed;
    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-describedby={isOn ? statusId : undefined}
                onClick={() => setIsOpen(true)}
                className={isOn ? ACTION_BUTTON_ON : ACTION_BUTTON_PRIMARY}
            >
                {isOn && <BellIcon filled className="size-4 shrink-0" />}
                {t('button')}
            </button>
            {isOn && (
                <span id={statusId} className="sr-only">
                    {t('receiving')}
                </span>
            )}
            {isOpen && (
                <SymbolAlertPanel
                    symbol={target.symbol}
                    name={target.name}
                    entry="fearGreed"
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    );
}

/** 카드 종류마다 버튼이 여는 곳: 종목 패널, 공포 탐욕 패널, 그 밖의 항목 대화상자. */
function CardAction({ target }: { readonly target: MailAlertCardTarget }) {
    switch (target.kind) {
        case 'symbol_fear_greed':
            return <SymbolCardAction target={target} />;
        case 'fear_greed':
        case 'fear_greed_markets':
            return <FearGreedCardAction target={target} />;
        default:
            return <TopicCardAction target={target} />;
    }
}

/**
 * 공포 탐욕·신호별 종목·종목 공포 탐욕 화면의 한 줄 카드: 문구 한 줄과 버튼. 서버 렌더되는 정적 텍스트라 크롤러가
 * 읽지만 링크는 담지 않는다(버튼은 대화상자를 여는 `<button>`). 대화상자는 누를 때 내려받는다. 렌더 중에는 데이터
 * 읽기·쿠키 접근이 없어 정적 페이지를 동적으로 만들지 않는다(종목 카드의 받는 중 상태는 하이드레이션 뒤에 읽는다).
 */
export function MailAlertCard({
    target,
    showMarketInLine = false,
    hint,
}: MailAlertCardProps) {
    const t = useTranslations('features.mail-alert');
    const lineOf = (): string => {
        switch (target.kind) {
            case 'signal':
                return t('cardSignalHub', { hubName: target.hubName });
            case 'symbol_fear_greed':
                return t('cardSymbolFearGreed', { name: target.name });
            case 'market_wrap':
                return t('cardMarketWrap');
            case 'fear_greed_markets':
                return t('cardFearGreedUsKr');
            case 'fear_greed':
                return showMarketInLine
                    ? t('cardFearGreedMarket', { market: target.marketLabel })
                    : t('cardFearGreed');
        }
    };

    return (
        <div className={cn(SURFACE_CARD, 'flex flex-col gap-3 p-4')}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-sm leading-relaxed text-secondary-200">
                    <BellIcon className="mt-0.5 size-4 shrink-0 text-secondary-400" />
                    <span>{lineOf()}</span>
                </p>
                <CardAction target={target} />
            </div>
            {hint !== undefined && (
                <p className="text-xs leading-relaxed text-secondary-400">
                    {hint.text}{' '}
                    {/* 같은 화면 안의 해시 이동이라 네이티브 앵커다(라우터 링크는 같은 페이지에서 스크롤하지 않는다). */}
                    <a
                        href={hint.href}
                        className="text-primary-400 underline underline-offset-2 hover:text-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                    >
                        {hint.linkLabel}
                    </a>
                </p>
            )}
        </div>
    );
}
