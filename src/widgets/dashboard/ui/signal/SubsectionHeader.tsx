/**
 * 신호 소절 머리줄 — 마커·제목·안내 툴팁·종목 수.
 */
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { InfoTooltip } from '@/shared/ui/InfoTooltip';
import {
    VARIANT_COUNT_DIM,
    VARIANT_LABEL,
    type SignalSubsectionVariant,
} from '../../utils/subsectionStyles';

interface SubsectionHeaderProps {
    title: string;
    marker: string;
    variant: SignalSubsectionVariant;
    count: number;
    infoMessage?: ReactNode;
}

/**
 * 종목 수는 "2개 종목"처럼 단위를 붙인 글자로 쓴다 — 0을 채운 모노 숫자("02")는 코드처럼 읽힌다. 제목보다 작은
 * 글자(14px)라 위계는 제목이 가져가고, 대비 우위가 변형마다 뒤집히지 않도록 불투명도는 제목과 같은 값을
 * 쓴다(`VARIANT_COUNT_DIM`).
 */
export function SubsectionHeader({
    title,
    marker,
    variant,
    count,
    infoMessage,
}: SubsectionHeaderProps) {
    const t = useTranslations('widgets.dashboard');
    return (
        <div className="mb-3 flex items-baseline justify-between">
            <div className="flex items-center gap-2">
                <h3
                    className={cn(
                        'text-secondary-100 text-base tracking-tight text-pretty',
                        VARIANT_LABEL[variant]
                    )}
                >
                    <span aria-hidden="true" className="mr-2">
                        {marker}
                    </span>
                    {title}
                </h3>
                {infoMessage !== undefined && infoMessage !== null && (
                    <InfoTooltip>
                        <div className="text-secondary-300">{infoMessage}</div>
                    </InfoTooltip>
                )}
            </div>
            <span
                className={cn(
                    'shrink-0 text-sm whitespace-nowrap text-secondary-200 tabular-nums',
                    VARIANT_COUNT_DIM[variant]
                )}
            >
                {t('stockCount', { v0: count })}
            </span>
        </div>
    );
}
