'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useTheme } from '@/shared/hooks/useTheme';
import { ContrastIcon } from '@/shared/ui/StrokeIcons';
import { ThemeRadioGroup } from '@/shared/ui/ThemeRadioGroup';
import { PreferenceRowItem } from '../preferences/PreferenceRowItem';

/**
 * 모바일 드로어의 테마 줄(폰 폭 비회원 전용). 회원 아바타 메뉴의 테마 줄과 같은 모양 —
 * "◐ 테마 · 시스템 설정 · ⌄"이고 처음엔 접혀 있다. 펼친 선택지를 늘 두면 세 줄이 드로어 맨 위를
 * 차지해(390×664에서 약 150px) 내비 그룹이 두어 개밖에 보이지 않았다.
 */
export function MobileThemeRow() {
    const [isOpen, setIsOpen] = useState(false);
    const t = useTranslations('widgets.layout');
    const tOption = useTranslations('shared.ui.themeOption');
    const { preference } = useTheme();
    const baseId = useId();
    const rowId = `${baseId}-theme`;

    return (
        <PreferenceRowItem
            icon={<ContrastIcon className="size-4" />}
            label={t('preferences.theme')}
            value={tOption(preference)}
            isOpen={isOpen}
            onToggle={() => setIsOpen(open => !open)}
            rowId={rowId}
            panelId={`${rowId}-panel`}
        >
            <ThemeRadioGroup labelledBy={rowId} />
        </PreferenceRowItem>
    );
}
