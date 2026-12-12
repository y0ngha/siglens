'use client';

import type { FearGreedLabel } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import type { SymbolAlertCategory } from '@/entities/mail-alert/model';
import {
    FearGreedZoneChips,
    SymbolCategorySwitches,
    type SymbolAlertOptionBindings,
} from './SymbolAlertOptions';

interface MailAlertTopicOptionsProps {
    readonly kind: 'symbol' | 'symbol_fear_greed' | 'fear_greed';
    readonly categories: readonly SymbolAlertCategory[];
    readonly zones: readonly FearGreedLabel[];
    readonly bindings: SymbolAlertOptionBindings;
}

const ROW = 'flex min-h-11 items-start justify-between gap-4 py-2';

/**
 * 메일 설정의 종목·공포 탐욕 항목 아래 접힌 칸: 그 항목에서 받을 알림을 고른다(알림 패널과 같은 스위치와 칩). 종목마다 줄이
 * 다섯씩 늘어 목록이 길어지지 않도록 접어 둔다. 저장은 스위치마다 바로 하고 결과는 토스트로 알린다.
 */
export function MailAlertTopicOptions({
    kind,
    categories,
    zones,
    bindings,
}: MailAlertTopicOptionsProps) {
    const t = useTranslations('features.mail-alert');
    return (
        <details className="mt-1">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm text-primary-300">
                {t('optionsSummary')}
            </summary>
            <div className="pb-2">
                {kind === 'symbol' ? (
                    <ul>
                        <SymbolCategorySwitches
                            categories={categories}
                            bindings={bindings}
                            rowClassName={ROW}
                        />
                    </ul>
                ) : (
                    <FearGreedZoneChips zones={zones} bindings={bindings} />
                )}
            </div>
        </details>
    );
}
