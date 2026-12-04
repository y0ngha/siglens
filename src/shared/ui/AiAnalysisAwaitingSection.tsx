'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';

export interface AiAnalysisAwaitingSectionProps {
    /** 섹션 제목(예: "AI 펀더멘털 분석"). `aria-labelledby`에도 쓰인다. */
    heading: string;
    /** heading id 접두사 — 문서 안에서 유일해야 한다. */
    idPrefix: string;
    /** "AI 분석 시작" — 보통 `useAiAutoRunAllowed().grant`. */
    onStart: () => void;
    className?: string;
}

/**
 * 캐시에 분석이 없고 아직 입력이 없어 생성을 미뤄 둔 상태(`awaiting_interaction`)의 셸.
 *
 * 대부분의 사람은 이 화면을 보지 못한다 — 첫 입력(마우스 이동 포함)이 분석 시작과 거의
 * 같은 순간에 일어나 곧바로 진행 화면으로 넘어간다. 키보드만 쓰거나 아무것도 건드리지
 * 않은 채 읽는 사람을 위해 버튼을 둔다. 문구는 기다리게 한 이유를 설명하지 않는다
 * (게이트는 내부 비용 장치라 사용자에게 의미가 없다) — 다음 행동만 알려 준다.
 */
export function AiAnalysisAwaitingSection({
    heading,
    idPrefix,
    onStart,
    className,
}: AiAnalysisAwaitingSectionProps) {
    const t = useTranslations('shared.ui');
    const headingId = `${idPrefix}-awaiting-heading`;

    return (
        <section
            aria-labelledby={headingId}
            className={cn(SURFACE_CARD, 'p-4 sm:p-6', className)}
        >
            {/* 제목과 시작 버튼을 한 줄에 둔다. 모바일 분석 시트의 접힌 띠(화면 아래 약 17%)에서도 버튼이 보여야
                한다 — 예전처럼 설명 문장 아래에 두면 버튼이 띠 밖으로 밀려, 버튼을 누르라는 문장만 보였다. */}
            <div className="flex items-center justify-between gap-3">
                <h2
                    id={headingId}
                    className={cn('min-w-0 text-balance', HEADING_SECTION)}
                >
                    {heading}
                </h2>
                <button
                    type="button"
                    onClick={onStart}
                    className={cn(
                        BUTTON_PRIMARY,
                        'min-h-11 shrink-0 px-4 text-sm whitespace-nowrap'
                    )}
                >
                    {t('AiAnalysisAwaitingSection.05d860')}
                </button>
            </div>
            <p className="mt-2 text-sm text-secondary-400">
                {t('AiAnalysisAwaitingSection.3e7fd8')}
            </p>
        </section>
    );
}
