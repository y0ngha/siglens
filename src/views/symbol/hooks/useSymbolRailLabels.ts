'use client';

import { useTranslations } from 'next-intl';
import type { RailKey } from '../utils/symbolTabsConfig';

/**
 * 탭 줄 칸 키 → 현재 로케일의 줄 라벨.
 *
 * 페이지 제목·브레드크럼은 탭 라벨(`useSymbolTabLabels`)을 그대로 쓰고, 줄만 묶음 이름(기업·수급)과 짧은
 * 공포 탐욕 라벨을 쓴다. 키마다 리터럴로 불러 추출기가 읽게 하고, 칸이 늘면 `RailKey`가 누락을 잡는다.
 */
export function useSymbolRailLabels(): Readonly<Record<RailKey, string>> {
    const t = useTranslations('shared.symbolTab');
    return {
        chart: t('chart'),
        overall: t('overall'),
        news: t('news'),
        'fear-greed': t('fearGreedShort'),
        company: t('company'),
        flowGroup: t('flowGroup'),
    };
}
