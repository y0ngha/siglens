'use client';

import type {
    MacroBriefingCacheEntry,
    MacroBriefingResponse,
} from '@y0ngha/siglens-core';
/**
 * /economy 상단 거시 AI 브리핑 카드 — 로딩·오류·본문 상태를 그린다.
 */
import { useTranslations } from 'next-intl';
import { AnalysisFeedback } from '@/features/ai-feedback/ui/AnalysisFeedback';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { formatKoreanDateTime } from '@/shared/lib/formatKoreanDateTime';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { useMacroBriefing } from '../hooks/useMacroBriefing';

/** MacroBriefingResponse['regime'] → `shared.enumLabel.macroRegime` 카탈로그 키. */
const REGIME_LABEL_KEY: Record<MacroBriefingResponse['regime'], string> = {
    expansion: 'macroRegime.expansion',
    slowdown: 'macroRegime.slowdown',
    contraction: 'macroRegime.contraction',
    recovery: 'macroRegime.recovery',
    neutral: 'macroRegime.neutral',
};

const REGIME_COLORS: Record<MacroBriefingResponse['regime'], string> = {
    expansion: 'bg-ui-success/20 text-ui-success-text',
    slowdown: 'bg-ui-warning/20 text-ui-warning-text',
    contraction: 'bg-ui-danger/20 text-ui-danger-text',
    recovery: 'bg-ui-success/20 text-ui-success-text',
    neutral: 'bg-secondary-700 text-secondary-100',
};

interface MacroBriefingProps {
    peekSeed: MacroBriefingCacheEntry | null;
}

interface MacroBriefingViewProps {
    briefing: MacroBriefingResponse;
    /** null only for a legacy cache/seed entry stored without a generation time. */
    generatedAt: string | null;
}

interface MacroBriefingErrorProps {
    onRetry: () => void;
}

/**
 * /economy 상단 거시 AI 브리핑 위젯.
 *
 * 흐름:
 * 1. mount → `useMacroBriefing` — peekSeed가 있으면 그걸 먼저 표시.
 * 2. cached/done이면 briefing 본문 표시. error/미정 시 안내.
 *
 * error는 위젯이 inline notice로 처리한다 — throw로 라우트 단위 boundary에
 * 빠지면 indicator grid·calendar까지 unmount되므로 회피.
 */
export function MacroBriefing({ peekSeed }: MacroBriefingProps) {
    const { input, refetch } = useMacroBriefing(peekSeed);

    if (input === undefined) return <MacroBriefingSkeleton />;
    if (input === 'error') return <MacroBriefingError onRetry={refetch} />;
    // `cached`와 `done`은 둘 다 briefing 본문을 들고 온다 — 구 구조에서는 `done`이
    // jobId만 주고 별도 폴링 뷰가 결과를 받아왔지만, 이제 한 번의 호출로 완결된다.
    return (
        <MacroBriefingView
            briefing={input.briefing}
            generatedAt={input.generatedAt}
        />
    );
}

function MacroBriefingView({ briefing, generatedAt }: MacroBriefingViewProps) {
    const t = useTranslations('widgets.economy');
    const tLabel = useTranslations('shared.enumLabel');
    const locale = useResolvedLocale();
    const generatedDate = generatedAt === null ? null : new Date(generatedAt);
    // 파싱이 안 되는 값이면 `toISOString()`이 던진다 — 그때는 `dateTime` 없이 문구만 낸다.
    const generatedIso =
        generatedDate !== null && !Number.isNaN(generatedDate.getTime())
            ? generatedDate.toISOString()
            : undefined;
    return (
        <section
            className={cn(SURFACE_CARD, 'p-6')}
            aria-labelledby="macro-briefing-heading"
        >
            <header className="mb-4 flex items-center gap-3">
                <h2 id="macro-briefing-heading" className={HEADING_SECTION}>
                    {t('MacroBriefing.283194')}
                </h2>
                <span
                    className={cn(
                        'rounded px-2 py-0.5 text-sm font-medium',
                        REGIME_COLORS[briefing.regime]
                    )}
                >
                    {tLabel(REGIME_LABEL_KEY[briefing.regime])}
                </span>
            </header>
            <p className="mb-4 leading-relaxed whitespace-pre-line text-secondary-200">
                {briefing.summary}
            </p>
            {briefing.highlights.length > 0 && (
                <ul className="space-y-1 text-sm text-secondary-300">
                    {briefing.highlights.map((h, i) => (
                        // 내용만으로 key를 잡으면 같은 문장이 둘일 때 겹친다 — 내용+순번으로
                        // 잡는다(순번만 쓰면 briefing 교체 시 항목 수가 달라 잘못 재사용된다).
                        <li key={`${i}:${h}`} className="flex gap-2">
                            <span aria-hidden>•</span>
                            <span>{h}</span>
                        </li>
                    ))}
                </ul>
            )}
            {generatedAt !== null && (
                <p className="mt-3 text-xs text-secondary-400">
                    {/* `dateTime`이 기계가 읽는 생성 시각이다 — `<time>`은 날짜가 아닌 말이
                        섞인 문구도 담을 수 있다(`dateTime`이 있으면 내용은 자유 텍스트). */}
                    <time dateTime={generatedIso}>
                        {t('MacroBriefing.62f15d', {
                            v0: formatKoreanDateTime(generatedAt, locale),
                        })}
                    </time>
                </p>
            )}
            <AnalysisFeedback
                context={{
                    analysisType: 'macroBriefing',
                    generatedAt: generatedAt ?? undefined,
                }}
                snapshot={briefing}
                className="mt-3"
            />
        </section>
    );
}

/** 요약 문단 자리의 줄 폭 — 마지막 줄이 짧아 실제 문단처럼 보인다. */
const SUMMARY_LINE_WIDTHS = ['w-full', 'w-full', 'w-11/12', 'w-3/5'] as const;
/** 하이라이트 목록 자리의 항목 폭. */
const HIGHLIGHT_LINE_WIDTHS = [
    'w-4/5',
    'w-2/3',
    'w-3/4',
    'w-4/5',
    'w-2/3',
    'w-3/5',
    'w-3/4',
] as const;

/**
 * 브리핑 로딩 자리. **최종 카드와 같은 골격**(헤더 행 + 요약 문단 + 하이라이트 목록 +
 * 생성 시각 줄 + 피드백 버튼 줄)으로 그리고, 줄 높이도 실제 글자의 line-height에 맞춘다 — 예전
 * 스켈레톤은 브리핑이 도착하는 순간 카드가 140px 넘게 자라 아래 지표 그리드와 캘린더를 밀었다(CLS).
 *
 * `min-h-112`(448px)는 **바닥값**이다. 요약 길이·하이라이트 수는 응답마다 다르므로 정확히 맞출 수
 * 없고, 꽉 찬 브리핑(요약 4줄 + 하이라이트 7개 + 피드백 줄)의 실측 높이로 잡았다. 실제 카드가 이보다
 * 짧으면 그만큼 아래 내용이 위로 당겨지므로 이동이 완전히 없어지지는 않는다.
 */
function MacroBriefingSkeleton() {
    const t = useTranslations('widgets.economy');
    return (
        <section
            className={cn(
                SURFACE_CARD,
                'min-h-112 animate-pulse p-6 motion-reduce:animate-none'
            )}
            aria-busy="true"
            aria-label={t('MacroBriefing.a0f763')}
        >
            {/* 헤더: 제목(text-lg 줄 높이) + 국면 배지 */}
            <div className="mb-4 flex h-7 items-center gap-3">
                <div className="h-5 w-32 rounded bg-secondary-700" />
                <div className="h-6 w-14 rounded bg-secondary-700" />
            </div>
            {/* 요약 문단: text-base leading-relaxed(26px) 줄 */}
            <div className="mb-4">
                {SUMMARY_LINE_WIDTHS.map((width, i) => (
                    <div key={i} className="flex h-6.5 items-center">
                        <div
                            className={cn(
                                'h-4 rounded bg-secondary-700',
                                width
                            )}
                        />
                    </div>
                ))}
            </div>
            {/* 하이라이트 목록: text-sm(20px) 줄, 항목 간 space-y-1 */}
            <div className="space-y-1">
                {HIGHLIGHT_LINE_WIDTHS.map((width, i) => (
                    <div key={i} className="flex h-5 items-center gap-2">
                        <div className="size-1.5 shrink-0 rounded-full bg-secondary-700" />
                        <div
                            className={cn(
                                'h-3.5 rounded bg-secondary-700',
                                width
                            )}
                        />
                    </div>
                ))}
            </div>
            {/* 생성 시각 줄: text-xs(16px) */}
            <div className="mt-3 flex h-4 items-center">
                <div className="h-3 w-28 rounded bg-secondary-700" />
            </div>
            {/* 피드백 버튼 줄(`AnalysisFeedback`) 자리 */}
            <div className="mt-3 h-8" />
        </section>
    );
}

function MacroBriefingError({ onRetry }: MacroBriefingErrorProps) {
    const t = useTranslations('widgets.economy');
    return (
        <section
            className={cn(SURFACE_CARD, 'p-6')}
            role="alert"
            aria-label={t('MacroBriefing.b5f759')}
        >
            <p className="text-sm text-secondary-300">
                {t('MacroBriefing.15d863')}
            </p>
            <button
                type="button"
                onClick={onRetry}
                className="mt-4 inline-flex min-h-11 items-center rounded bg-primary-600 px-3 py-2 text-xs text-white transition-colors hover:bg-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-800 focus-visible:outline-none"
            >
                {t('MacroBriefing.0c767c')}
            </button>
        </section>
    );
}
