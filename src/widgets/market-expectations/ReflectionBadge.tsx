import type { ExpectationReflection } from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';

interface ReflectionBadgeProps {
    readonly reflection: ExpectationReflection;
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;

/** 번역 키는 이 파일에서 리터럴로 부른다(`I18N.md#I18-18`). */
function reflectionLabel(
    reflection: ExpectationReflection,
    t: Translator
): string {
    switch (reflection) {
        case 'mostly':
            return t('reflection.mostly');
        case 'largely':
            return t('reflection.largely');
        case 'mixed':
            return t('reflection.mixed');
    }
}

/**
 * 금리 선물 행에만 붙는 "얼마나 가격에 반영됐나" 표시. "반영"이라는 말은 실제 거래 가격(선물)에서 읽은 값에만 쓸 수 있어
 * 호출부(`ExpectationRow`)가 `sourceKind === 'futures'`일 때만 부른다. 예측시장 행에는 이 배지가 없다.
 */
export async function ReflectionBadge({ reflection }: ReflectionBadgeProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'widgets.market-expectations',
    });
    const label = reflectionLabel(reflection, t);
    return (
        <span className="rounded border border-secondary-600 px-1.5 py-0.5 text-xs text-secondary-200">
            {label}
        </span>
    );
}
