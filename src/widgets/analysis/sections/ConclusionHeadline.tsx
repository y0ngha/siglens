'use client';

import { useTranslations } from 'next-intl';
import type { ConclusionModel } from '../utils/conclusionModel';
import type { PricePosition } from '../utils/priceRows';
import { TrendHeadline } from './TrendHeadline';

interface ConclusionHeadlineProps {
    model: ConclusionModel | null;
    /** 번역된 추세 이름. 알 수 없는 추세면 `null`. */
    trendLabel: string | null;
    /** 지금 가격의 자리(`conclusionPosition`). 말할 수 없으면 `null`이고 추세 문장을 대신 보인다. */
    position: PricePosition | null;
}

/**
 * 결론의 첫 줄. 지지선이나 저항선이 열려 있으면 지금 가격이 어디쯤인지 한 문장으로 말한다("지지선과 저항선 사이예요"). 처음 온 사람은
 * "보합"보다 이 문장에서 아래 가격 줄을 어떻게 읽을지 안다. 이때 추세는 "지금" 줄의 배지가 말한다(`ConclusionPriceRows`).
 * 가격대가 잠겼거나 없으면 추세가 첫 줄이다.
 */
export function ConclusionHeadline({
    model,
    trendLabel,
    position,
}: ConclusionHeadlineProps) {
    const t = useTranslations('widgets.analysis.conclusion.position');
    if (position === null) {
        return <TrendHeadline model={model} trendLabel={trendLabel} />;
    }
    // 키는 리터럴로 부른다 — 변수로 부르면 추출기가 지운다(I18N.md#I18-18).
    const text: Record<PricePosition, string> = {
        aboveResistance: t('aboveResistance'),
        belowSupport: t('belowSupport'),
        nearResistance: t('nearResistance'),
        nearSupport: t('nearSupport'),
        between: t('between'),
        belowResistance: t('belowResistance'),
        aboveSupport: t('aboveSupport'),
    };
    return (
        <span className="min-w-0 truncate text-secondary-50">
            {text[position]}
        </span>
    );
}
