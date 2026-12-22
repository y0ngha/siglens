'use client';

import { useTranslations } from 'next-intl';
import { useAuthReturnHref } from '@/shared/hooks/useAuthReturnHref';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import type { MeterState } from '@/shared/lib/funnel/funnelEvents';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { resolveMeterDailySymbols } from '../utils/meterDailySymbols';

interface LockedRowsNoticeProps {
    meter: MeterState | null;
    /** 바깥 여백·구분선. 자리(카드·판정 띠)마다 다르다. */
    className: string;
}

/**
 * 잠긴 행 바로 아래의 이유 한 줄 + 가입 링크. 가입 페이지로 가는 잠긴 요소 클릭이라 패널 맨 아래 잠금 카드와
 * 같은 퍼널 게이트(`locked_detail`)로 센다.
 *
 * 링크는 테두리(`BUTTON_OUTLINE`)다. 사용자가 회원 전용 기능을 누르지 않았는데 결과와 함께 나오는 안내라
 * 채움을 쓰지 않는다(`UX.md#UX-3`).
 */
export function LockedRowsNotice({ meter, className }: LockedRowsNoticeProps) {
    const t = useTranslations('widgets.analysis.conclusion');
    const signupHref = useAuthReturnHref('/signup');
    return (
        <div data-conclusion-locked className={className}>
            <p className="text-xs leading-4 text-secondary-300">
                {t('lockedReason', { count: resolveMeterDailySymbols() })}
            </p>
            <Link
                href={signupHref}
                prefetch={false}
                onClick={() =>
                    trackFunnelEvent(
                        'gate_clicked',
                        meter === 'exhausted'
                            ? { gate: 'locked_detail', meter: 'exhausted' }
                            : { gate: 'locked_detail' }
                    )
                }
                className={cn(BUTTON_OUTLINE, 'min-h-11 w-full px-4 text-sm')}
            >
                {t('lockedCta')}
            </Link>
        </div>
    );
}
