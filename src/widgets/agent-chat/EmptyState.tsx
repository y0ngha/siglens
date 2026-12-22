import { useTranslations } from 'next-intl';
import { Suspense, use, type ComponentType } from 'react';
import { BENCHMARK_PATH, BENCHMARK_PUBLISHED } from '@/shared/config/benchmark';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { brandAiName } from '@/shared/lib/brandName';
import { cn } from '@/shared/lib/cn';
import { BetaBadge } from '@/shared/ui/BetaBadge';
import {
    ArrowUpRightIcon,
    CandlesIcon,
    GlobeIcon,
    ImageIcon,
    NewsIcon,
    QuoteIcon,
    SparkIcon,
} from '@/shared/ui/StrokeIcons';
import { AI_RAISED_CONTROL } from './aiSurfaceStyles';
import { SiglensMark } from './SiglensMark';

/** Member suggestions still being generated; resolves to null when there are none. */
export type PendingSuggestions = Promise<readonly string[] | null>;

const FOOT_LINK =
    'group inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm text-secondary-300 hover:text-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none';
const FOOT_LINK_ICON = 'size-4 text-secondary-400 group-hover:text-primary-400';

type IconComponent = ComponentType<{ className?: string }>;

/**
 * 질문 카드 한 장. 기본 카드(할 수 있는 일)는 그 일의 이름(`title`)과 예시 질문(`text`)을, 회원의 AI 추천
 * 질문은 문장만 싣는다. 누르면 하는 일은 카드가 정한다 — 대부분은 그 문장을 보내고, 사진 카드는 첨부 창을 연다.
 */
interface SuggestionCard {
    readonly key: string;
    readonly title?: string;
    readonly text: string;
    readonly onSelect: () => void;
    /** 끝 아이콘. 보내는 카드는 화살표, 첨부 창을 여는 카드는 이미지 아이콘이다. */
    readonly Icon?: IconComponent;
}

interface SuggestionCardsProps {
    readonly label: string;
    readonly cards: readonly SuggestionCard[];
}

function SuggestionCards({ label, cards }: SuggestionCardsProps) {
    return (
        <ul aria-label={label} className="grid w-full gap-2 sm:grid-cols-2">
            {cards.map(
                ({ key, title, text, onSelect, Icon = ArrowUpRightIcon }) => (
                    <li key={key}>
                        <button
                            type="button"
                            onClick={onSelect}
                            className={CARD}
                        >
                            <span className="flex min-w-0 flex-col gap-0.5">
                                {/* 끝 공백은 이름과 문장이 접근 가능한 이름에서 붙어 읽히지 않게 한다(줄 끝 공백이라 화면에는 그려지지 않는다). */}
                                {title === undefined ? null : (
                                    <span className="text-xs font-medium text-secondary-300">
                                        {title}{' '}
                                    </span>
                                )}
                                <span className="line-clamp-1 break-words sm:line-clamp-2">
                                    {text}
                                </span>
                            </span>
                            <Icon className="size-4 shrink-0 text-secondary-400 transition-colors group-hover:text-primary-400 motion-reduce:transition-none" />
                        </button>
                    </li>
                )
            )}
        </ul>
    );
}

interface PendingSuggestionCardsProps {
    readonly label: string;
    readonly pending: PendingSuggestions;
    readonly onPick: (text: string) => void;
    readonly fallback: readonly SuggestionCard[];
}

function PendingSuggestionCards({
    label,
    pending,
    onPick,
    fallback,
}: PendingSuggestionCardsProps) {
    const suggestions = use(pending);
    const cards =
        suggestions && suggestions.length > 0
            ? suggestions.map((s, i) => ({
                  // Index in the key: AI-generated strings carry no uniqueness
                  // guarantee at this boundary, and a collision would silently
                  // drop a card.
                  key: `${i}-${s}`,
                  text: s,
                  onSelect: () => onPick(s),
              }))
            : fallback;
    return <SuggestionCards label={label} cards={cards} />;
}

interface SuggestionCardsSkeletonProps {
    readonly count: number;
}

/**
 * Same footprint as the cards, so the page does not jump when they land.
 * It wears `CARD`'s resting surface (`surface-raised`) rather than a
 * `PLACEHOLDER_ON_*` token from `surfaceStyles.ts`: this skeleton mirrors the
 * real card surface it stands in for, and it sits on the page background
 * (`secondary-900`), not on a card or inset, so those tokens do not apply here.
 */
function SuggestionCardsSkeleton({ count }: SuggestionCardsSkeletonProps) {
    return (
        <ul aria-hidden="true" className="grid w-full gap-2 sm:grid-cols-2">
            {Array.from({ length: count }, (_, i) => (
                <li
                    key={i}
                    className="surface-raised min-h-14 animate-pulse rounded-lg motion-reduce:animate-none"
                />
            ))}
        </ul>
    );
}

interface CapabilityItem {
    readonly Icon: IconComponent;
    readonly label: string;
}

/**
 * Suggestion card: a raised surface (`surface-raised`, globals.css) that catches
 * more light on hover — content, not a filter chip. No edge line at all: the
 * question text and the arrow already say "press me" (WCAG 1.4.11 asks for no
 * boundary on a labelled button). A 3.5:1 control edge made six cards read as
 * a grid of bright boxes (2026-09-13 사용자 제보), and the decorative
 * `secondary-700` edge that replaced it still read as a spreadsheet grid
 * (2026-10 사용자 피드백).
 */
const CARD = cn(
    AI_RAISED_CONTROL,
    'group flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-4 py-2 text-left text-sm leading-5 text-secondary-200 hover:text-secondary-100 sm:py-3'
);

/**
 * Top of the first screen of a new conversation, and of the landing page
 * crawlers index: the two-tone headline the main site's hero uses, then one
 * line on what the assistant can reach. The logo tile and the `SIGLENS AI`
 * eyebrow wait for `sm` and up — on a phone the header right above already
 * says the name, and the example questions must land on the first screen.
 */
function EmptyStateIntro() {
    const t = useTranslations('widgets.agent-chat');
    const locale = useResolvedLocale();
    return (
        <div className="flex w-full max-w-3xl flex-col items-center text-center">
            <SiglensMark size="lg" className="mb-5 max-sm:hidden" />
            <p className="mb-3 flex items-center gap-2 font-mono text-xs font-semibold tracking-[0.2em] text-primary-400 uppercase max-sm:hidden">
                <span translate="no">{brandAiName(locale)}</span>
                <BetaBadge />
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-balance text-secondary-50 sm:text-4xl">
                {t('EmptyState.headlineLead')}{' '}
                <span className="block text-primary-400">
                    {t('EmptyState.headlineAccent')}
                </span>
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-pretty text-secondary-300 sm:mt-4 sm:text-[15px]">
                {t('EmptyState.description')}
            </p>
        </div>
    );
}

interface EmptyStateNotesProps {
    readonly signedIn: boolean;
    readonly loginHref: string;
}

/**
 * Below the questions: the data the assistant reads, and for guests one quiet
 * line on what signing in adds (no daily question limit, saved conversations —
 * the same words as the signup benefits) instead of a login wall. Background,
 * not something to press first, so it never pushes the questions down.
 */
function EmptyStateNotes({ signedIn, loginHref }: EmptyStateNotesProps) {
    const t = useTranslations('widgets.agent-chat');
    const capabilities: readonly CapabilityItem[] = [
        { Icon: QuoteIcon, label: t('EmptyState.capQuotes') },
        { Icon: CandlesIcon, label: t('EmptyState.capIndicators') },
        { Icon: SparkIcon, label: t('EmptyState.capAnalysis') },
        { Icon: NewsIcon, label: t('EmptyState.capNews') },
        { Icon: GlobeIcon, label: t('EmptyState.capWeb') },
    ];
    return (
        <div className="mt-8 w-full max-w-3xl">
            <ul
                aria-label={t('EmptyState.capabilitiesLabel')}
                className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-secondary-400"
            >
                {capabilities.map(({ Icon, label }) => (
                    <li
                        key={label}
                        className="inline-flex items-center gap-1.5"
                    >
                        <Icon className="size-3.5 text-primary-400" />
                        {label}
                    </li>
                ))}
            </ul>
            {signedIn ? null : (
                <p className="mt-6 text-center text-xs leading-5 text-pretty text-secondary-400">
                    {t('EmptyState.guestNote')}{' '}
                    <a
                        href={loginHref}
                        className="font-medium whitespace-nowrap text-primary-400 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                    >
                        {t('EmptyState.a00741')}
                    </a>
                </p>
            )}
        </div>
    );
}

interface EmptyStateCardsProps {
    readonly onPick: (text: string) => void;
    /** "차트 사진으로 묻기" 카드 — 입력창의 이미지 첨부 창을 연다(보내지 않는다). */
    readonly onAttachImage: () => void;
    readonly signedIn: boolean;
    /**
     * AI-generated suggestions for this hour, still in flight — the page does
     * not await them. Generating on a cache miss takes up to 8 seconds, and
     * awaiting it held back the whole landing (the SSR body went into a hidden
     * streaming chunk behind a skeleton). `null`/empty falls back to the
     * capability cards.
     */
    readonly suggestions?: PendingSuggestions | null;
}

/**
 * Below the intro on the first screen: questions to start from. The default cards are one per thing the
 * assistant can do, each with its name and an example question; pressing one
 * sends the example — sendable by anyone. The chart-photo card opens the
 * composer's image picker instead. Members' AI suggestions replace them when
 * there are any.
 */
function EmptyStateCards({
    onPick,
    onAttachImage,
    signedIn,
    suggestions,
}: EmptyStateCardsProps) {
    const t = useTranslations('widgets.agent-chat');
    const ask = (key: string, title: string, text: string): SuggestionCard => ({
        key,
        title,
        text,
        onSelect: () => onPick(text),
    });
    // Localized cards — kept inside the component (not hoisted) so the
    // extraction codemod can find them as real `t()` calls. A guest has no
    // holdings to ask about (the assistant would answer "log in"), so the
    // holdings card is for members only: six cards for members, five for guests.
    const fallback: readonly SuggestionCard[] = [
        ask(
            'stock',
            t('EmptyState.cardStockTitle'),
            t('EmptyState.cardStockExample')
        ),
        ask(
            'market',
            t('EmptyState.cardMarketTitle'),
            t('EmptyState.cardMarketExample')
        ),
        ask(
            'compare',
            t('EmptyState.cardCompareTitle'),
            t('EmptyState.cardCompareExample')
        ),
        {
            key: 'chart-photo',
            title: t('EmptyState.cardChartPhotoTitle'),
            text: t('EmptyState.cardChartPhotoHint'),
            onSelect: onAttachImage,
            Icon: ImageIcon,
        },
        ask(
            'alert',
            t('EmptyState.cardAlertTitle'),
            t('EmptyState.cardAlertExample')
        ),
        ...(signedIn
            ? [
                  ask(
                      'portfolio',
                      t('EmptyState.cardPortfolioTitle'),
                      t('EmptyState.cardPortfolioExample')
                  ),
              ]
            : []),
    ];
    const label = signedIn
        ? t('EmptyState.suggestionsLabel')
        : t('EmptyState.examplesLabel');
    return (
        <div className="mt-5 w-full max-w-3xl sm:mt-6">
            {/* 모바일은 이 한 줄을 읽어 주기만 한다 — 질문 다섯 개가 모두 입력창 위 첫 화면에 들어와야 한다. */}
            <h2 className="text-center text-xs font-medium text-secondary-400 max-sm:sr-only sm:mb-3">
                {label}
            </h2>
            {signedIn && suggestions ? (
                <Suspense
                    fallback={
                        <SuggestionCardsSkeleton count={fallback.length} />
                    }
                >
                    <PendingSuggestionCards
                        label={label}
                        pending={suggestions}
                        fallback={fallback}
                        onPick={onPick}
                    />
                </Suspense>
            ) : (
                <SuggestionCards label={label} cards={fallback} />
            )}
        </div>
    );
}

interface EmptyStateLinksProps {
    readonly localePrefix: string;
}

/** 화면 맨 끝의 소개와 벤치마크 링크. */
function EmptyStateLinks({ localePrefix }: EmptyStateLinksProps) {
    const t = useTranslations('widgets.agent-chat');
    return (
        <>
            {/* How it works, the data it reads and the FAQ live on `/about`
                    (spec 2026-09-19-ai-about-page-design): this screen stays a
                    place to start typing. Same host, so plain relative links.
                    The benchmark link only appears once the page is public. */}
            <p className="mt-4 flex flex-wrap justify-center gap-x-2">
                <a href={`${localePrefix}/about`} className={FOOT_LINK}>
                    {t('EmptyState.aboutLink')}
                    <ArrowUpRightIcon className={FOOT_LINK_ICON} />
                </a>
                {BENCHMARK_PUBLISHED ? (
                    <a
                        href={`${localePrefix}${BENCHMARK_PATH}`}
                        className={FOOT_LINK}
                    >
                        {t('EmptyState.benchmarkLink')}
                        <ArrowUpRightIcon className={FOOT_LINK_ICON} />
                    </a>
                ) : null}
            </p>
        </>
    );
}

type EmptyStateProps = EmptyStateNotesProps &
    EmptyStateLinksProps &
    EmptyStateCardsProps;

/**
 * The first screen of a new conversation: the intro, the cards, then the notes
 * and links. On a phone it starts at the top so the example questions are on
 * the first screen; from `sm` up it is centred above the composer. One root owns the chart-paper grid and the
 * brand glow so they sit at the top of the whole screen, as on the main
 * site's hero.
 */
export function EmptyState({
    signedIn,
    loginHref,
    localePrefix,
    ...cards
}: EmptyStateProps) {
    return (
        <div className="relative isolate flex flex-1 flex-col items-center overflow-hidden px-4 py-6 sm:justify-center sm:py-16">
            {/* Chart-paper grid fading out from the top, plus a low brand glow —
                the atmosphere of the main site's hero, kept faint enough that
                the questions stay the loudest thing on screen. */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[linear-gradient(to_right,var(--color-secondary-700)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-secondary-700)_1px,transparent_1px)] [mask-image:radial-gradient(ellipse_60%_70%_at_50%_0%,black,transparent)] bg-[size:44px_44px] opacity-50"
            />
            <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-1/2 -z-10 h-72 w-[40rem] max-w-full -translate-x-1/2 -translate-y-1/3 rounded-full bg-primary-500/15 blur-3xl"
            />
            <EmptyStateIntro />
            <EmptyStateCards signedIn={signedIn} {...cards} />
            <EmptyStateNotes signedIn={signedIn} loginHref={loginHref} />
            <EmptyStateLinks localePrefix={localePrefix} />
        </div>
    );
}
