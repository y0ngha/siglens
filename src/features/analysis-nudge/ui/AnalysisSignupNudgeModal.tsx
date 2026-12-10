'use client';

import { useTranslations } from 'next-intl';
// 기능 이름의 단일 소스는 reasoning-toggle이 소유한다.
import { REASONING_FEATURE_LABEL_KEY } from '@/features/reasoning-toggle/model/reasoningFeature';
import { useAuthReturnHref } from '@/shared/hooks/useAuthReturnHref';
import { useFunnelNudgeShown } from '@/shared/hooks/useFunnelNudgeShown';
import type { SignupNudgeVariant } from '@/shared/lib/anonAnalysisCount';
import {
    BUTTON_GHOST,
    BUTTON_OUTLINE,
    BUTTON_PRIMARY,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import type {
    ContextOf,
    FunnelNudgeKind,
} from '@/shared/lib/funnel/funnelEvents';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ModalShell } from '@/shared/ui/ModalShell';
import { CandlesIcon, LayersIcon, MailIcon } from '@/shared/ui/StrokeIcons';

/** 이 모달을 여는 세 계기. 퍼널 이벤트의 `kind`로 그대로 기록된다. */
export type SignupNudgeKind = Extract<
    FunnelNudgeKind,
    'anon_auto' | 'reasoning_toggle' | 'timeframe_nudge'
>;

/**
 * 모달이 알리는 기능. 자동 넛지가 번갈아 쓰는 두 문구(`SignupNudgeVariant`)에 잠긴 시간
 * 프레임 클릭 전용 문구(`timeframe`)를 더한 것이다. `timeframe`을 `SignupNudgeVariant`에
 * 넣지 않는 이유: 그 타입은 퍼널 카탈로그가 `anon_auto`의 `variant`로 허용하는 값이라,
 * 넣으면 자동 넛지가 내지 않는 조합까지 수집 라우트가 받게 된다.
 */
export type SignupNudgePitch = SignupNudgeVariant | 'timeframe';

/**
 * 계기와 문구의 짝. 계기마다 낼 수 있는 문구가 정해져 있어 판별 유니언으로 묶는다 —
 * 따로 두면 `{ kind: 'reasoning_toggle', variant: 'timeframe' }`처럼 계기와 맞지 않는
 * 문구가 컴파일되고, 퍼널에는 엉뚱한 kind로 남는다.
 *
 * - `anon_auto`: 서로 다른 3개 종목을 분석한 뒤(하루·세션 1회) 뜨는 자동 넛지. 상세 분석·메일 리포트 문구를 번갈아 쓴다.
 * - `reasoning_toggle`: 잠긴 추론 토글 클릭. 늘 상세 분석 문구.
 * - `timeframe_nudge`: 잠긴 시간 프레임 클릭. 늘 시간 프레임 문구.
 */
export type SignupNudgeState =
    | { readonly kind: 'anon_auto'; readonly variant: SignupNudgeVariant }
    | { readonly kind: 'reasoning_toggle'; readonly variant: 'reasoning' }
    | { readonly kind: 'timeframe_nudge'; readonly variant: 'timeframe' };

type AnalysisSignupNudgeModalProps = SignupNudgeState & {
    onClose: () => void;
};

const TITLE_ID = 'analysis-signup-nudge-title';
/** 누를 높이 44px(DESIGN.md#DS-23). */
const ACTION_SIZE = 'min-h-11 px-4 text-sm';

/**
 * 비회원 가입 넛지 모달 — 상세 분석(추론 토글)이나 메일 리포트를 알리며 가입을 권한다.
 * `PremiumModelGateModal`과 같은 `ModalShell`(포커스 트랩·Esc·배경 클릭 닫기)을 쓰지만
 * 정보성 넛지라 분석을 막지 않는다.
 */
export function AnalysisSignupNudgeModal({
    onClose,
    ...nudge
}: AnalysisSignupNudgeModalProps) {
    const t = useTranslations('features.analysis-nudge');
    const tA11y = useTranslations('features.reasoning-toggle.a11y');
    const signupHref = useAuthReturnHref('/signup');
    const { variant } = nudge;
    // `variant`는 자동 넛지에만 의미가 있다 — 문구를 번갈아 보여 주는 쪽. 다른 계기는
    // 문구가 하나로 정해져 있어 기록해도 정보가 늘지 않고, 이벤트 카탈로그도
    // `anon_auto`에만 허용한다.
    const funnelContext: ContextOf<'nudge_shown'> =
        nudge.kind === 'anon_auto'
            ? { kind: nudge.kind, variant: nudge.variant }
            : { kind: nudge.kind };
    useFunnelNudgeShown(funnelContext);

    const handleSignupClick = (): void => {
        trackFunnelEvent('nudge_clicked', { ...funnelContext, cta: 'signup' });
        onClose();
    };

    // 문구 종류별 아이콘·제목·본문. `Record`라 종류가 늘면 여기서 컴파일 오류로 드러난다 —
    // 이분 분기였다면 새 종류가 조용히 한쪽 문구로 떨어진다.
    const content: Record<
        SignupNudgePitch,
        { Icon: typeof MailIcon; title: string; body: string; cta: string }
    > = {
        timeframe: {
            Icon: CandlesIcon,
            title: t('AnalysisSignupNudgeModal.timeframeTitle'),
            body: t('AnalysisSignupNudgeModal.timeframeBody'),
            cta: t('AnalysisSignupNudgeModal.timeframeCta'),
        },
        emailReport: {
            Icon: MailIcon,
            title: t('AnalysisSignupNudgeModal.3dc0b0'),
            body: t('AnalysisSignupNudgeModal.91d660'),
            cta: t('AnalysisSignupNudgeModal.2b8afd'),
        },
        reasoning: {
            Icon: LayersIcon,
            title: t('AnalysisSignupNudgeModal.84ff73'),
            // The object-particle `을` assumes REASONING_FEATURE_LABEL_KEY ends in a
            // consonant (batchim) — true for '상세 분석' (분석 ends in 석). Revisit the
            // particle (을/를) if the label ever changes to a vowel-final word.
            body: t('AnalysisSignupNudgeModal.486011', {
                v0: tA11y(REASONING_FEATURE_LABEL_KEY),
            }),
            cta: t('AnalysisSignupNudgeModal.2b8afd'),
        },
    };
    const { Icon, title, body, cta } = content[variant];

    return (
        <ModalShell
            titleId={TITLE_ID}
            onClose={onClose}
            focusPanel
            className="max-w-sm bg-secondary-900 p-6 shadow-2xl ring-1 ring-secondary-700"
        >
            <div className="mb-4 flex flex-col items-center gap-3 text-center">
                <Icon className="size-8 text-primary-400" />
                <h2 id={TITLE_ID} className="font-semibold text-secondary-50">
                    {title}
                </h2>
                <p className="text-sm leading-relaxed text-secondary-300">
                    {body}
                </p>
            </div>

            <div className="flex flex-col gap-2">
                <Link
                    href={signupHref}
                    onClick={handleSignupClick}
                    className={cn(BUTTON_PRIMARY, ACTION_SIZE)}
                >
                    {cta}
                </Link>
                {/* 메일 리포트 문구에서만 — 가입 전에 메일이 어떻게 오는지 보여 주는 보조 동선이다. */}
                {variant === 'emailReport' && (
                    <Link
                        href="/email-report/sample"
                        onClick={onClose}
                        className={cn(BUTTON_OUTLINE, ACTION_SIZE)}
                    >
                        {t('AnalysisSignupNudgeModal.d7bbf8')}
                    </Link>
                )}
                <button
                    type="button"
                    onClick={onClose}
                    className={cn(BUTTON_GHOST, ACTION_SIZE)}
                >
                    {t('AnalysisSignupNudgeModal.94b7db')}
                </button>
            </div>
        </ModalShell>
    );
}
