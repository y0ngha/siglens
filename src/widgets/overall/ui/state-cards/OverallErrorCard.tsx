'use client';

import type { OverallAxis } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { useAuthReturnHref } from '@/shared/hooks/useAuthReturnHref';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import type { OverallErrorKind } from '../../types';

/** OverallAxis → `shared.symbolTab` 카탈로그 키. 탭바와 같은 라벨을 쓴다. */
const AXIS_TAB_KEY: Record<OverallAxis, string> = {
    technical: 'chart',
    fundamental: 'fundamental',
    news: 'news',
    options: 'options',
};

interface OverallErrorCardProps {
    message: string;
    /** 실패한 분석 축. 없으면 축 안내를 붙이지 않는다. */
    axis?: OverallAxis;
    /** 실패 종류. 다음 행동(다시 시도·가입·기다리기)을 정한다. */
    reason: OverallErrorKind;
    /** 다시 시도. 결과가 없는 오류에서 쓰므로 캐시를 우회하지 않는 일반 요청이어야 한다. */
    onRetry: () => void;
}

/**
 * 결과 없이 끝난 분석 실패 카드. 이유(로케일 문구와 번역된 축 이름)를 먼저 말하고 다음 행동을
 * 하나만 채움 버튼으로 낸다.
 *
 * - 분석 실패: "다시 시도".
 * - 비회원이 하루 몫을 다 쓴 경우: 다시 눌러도 같은 거절이라 "가입하고 계속 분석하기"(돌아올 곳을 싣는다).
 * - 회원 한도·한도 저장소 장애: 문구가 다시 가능한 시각을 말하므로 버튼을 내지 않는다.
 */
export function OverallErrorCard({
    message,
    axis,
    reason,
    onRetry,
}: OverallErrorCardProps) {
    const t = useTranslations('widgets.overall');
    // extract.mjs의 동적 키 탐지는 번역자를 직접 호출하는 파일 안의 조회만 본다 —
    // `AXIS_TAB_KEY[...]`를 이 파일의 `tTab(...)`에 그대로 넣는다.
    const tTab = useTranslations('shared.symbolTab');
    const signupHref = useAuthReturnHref('/signup');
    return (
        <section
            aria-labelledby="overall-error-heading"
            className={cn(SURFACE_CARD, 'border-ui-danger/30 p-6')}
        >
            <h2
                id="overall-error-heading"
                className={cn(HEADING_SECTION, 'mb-2 text-balance')}
            >
                {t('OverallContent.8b7ae7')}
            </h2>
            <p className="text-sm text-ui-danger-text" role="alert">
                {message}
                {axis !== undefined &&
                    t('axisFailed', { v0: tTab(AXIS_TAB_KEY[axis]) })}
            </p>
            {reason.kind === 'failed' && (
                <button
                    type="button"
                    onClick={onRetry}
                    className={cn(
                        BUTTON_PRIMARY,
                        'mt-4 min-h-11 px-5 text-sm focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-800'
                    )}
                >
                    {t('OverallContent.0c767c')}
                </button>
            )}
            {reason.kind === 'rateLimited' && reason.offerSignup && (
                <Link
                    href={signupHref}
                    className={cn(
                        BUTTON_PRIMARY,
                        'mt-4 min-h-11 px-5 text-sm focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-800'
                    )}
                >
                    {t('errorCard.signup')}
                </Link>
            )}
        </section>
    );
}
