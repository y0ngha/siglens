'use client';

import type {
    AutoscaleInfo,
    IPriceLine,
    ISeriesApi,
    UTCTimestamp,
} from 'lightweight-charts';
import { LineStyle } from 'lightweight-charts';
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import { useEffect, useMemo, useRef } from 'react';
import { CHART_COLORS } from '@/shared/lib/chartColors';
import { DEFAULT_LINE_WIDTH } from '../constants';
import type { ChartKeyLevels } from '../types';
import { extendToNearLevels } from '../utils/keyLevelAutoscale';

interface UseKeyLevelLinesParams {
    seriesRef: RefObject<ISeriesApi<'Candlestick', UTCTimestamp> | null>;
    keyLevels: ChartKeyLevels;
}

/**
 * 차트가 기본으로 그리는 세 가격선: 저항선, 지지선, 흐름이 깨지는 가격. "한눈에 보기" 카드가 가격으로 보여 주는 값만
 * 받는다(가려졌거나 없는 값은 `null`이라 선이 없다). 나머지 작도는 "차트 작도" 메뉴에서 켠다.
 *
 * 가격 눈금도 가까운 선까지 넓힌다(`extendToNearLevels`). 카드에 적힌 저항선이 화면 밖이라 차트에 안 보이는 일을 줄인다.
 *
 * @returns 그린 선의 이름. 이름이 마지막 캔들을 덮지 않게 오른쪽 여백(`useRightGutter`)을 재는 데 쓴다.
 */
export function useKeyLevelLines({
    seriesRef,
    keyLevels: { resistance, support, invalidation },
}: UseKeyLevelLinesParams): readonly string[] {
    const t = useTranslations('widgets.chart.keyLevelLines');

    const linesRef = useRef<IPriceLine[]>([]);

    // 앞서 그은 선은 다음 실행이 지운다. 정리 함수에서 지우면 차트가 먼저 사라진 뒤 지운 시리즈를 건드린다
    // (`useActionRecommendationOverlay`와 같은 방식).
    useEffect(() => {
        const series = seriesRef.current;
        for (const line of linesRef.current) series?.removePriceLine(line);
        linesRef.current = [];
        if (series === null) return;
        const draw = (
            price: number | null,
            color: string,
            title: string
        ): IPriceLine[] =>
            price === null
                ? []
                : [
                      series.createPriceLine({
                          price,
                          color,
                          lineWidth: DEFAULT_LINE_WIDTH,
                          lineStyle: LineStyle.Solid,
                          axisLabelVisible: true,
                          title,
                      }),
                  ];
        series.applyOptions({
            autoscaleInfoProvider: (original: () => AutoscaleInfo | null) =>
                extendToNearLevels(original(), [
                    resistance,
                    support,
                    invalidation,
                ]),
        });
        linesRef.current = [
            ...draw(resistance, CHART_COLORS.resistanceLine, t('resistance')),
            ...draw(support, CHART_COLORS.supportLine, t('support')),
            ...draw(
                invalidation,
                CHART_COLORS.invalidationLine,
                t('invalidation')
            ),
        ];
    }, [seriesRef, resistance, support, invalidation, t]);

    return useMemo(
        () => [
            ...(resistance === null ? [] : [t('resistance')]),
            ...(support === null ? [] : [t('support')]),
            ...(invalidation === null ? [] : [t('invalidation')]),
        ],
        [resistance, support, invalidation, t]
    );
}
