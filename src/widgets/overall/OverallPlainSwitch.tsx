'use client';

import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import type { ReactNode } from 'react';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { PlainAnalysisSwitch } from '@/shared/ui/PlainAnalysisSwitch';
import { useTopicTitles } from './hooks/useTopicTitles';
import { toPlainSections } from './utils/toPlainSections';

interface OverallPlainSwitchProps {
    result: OverallAnalysisResponse;
    /** 쉬운 글. 없으면 원본만 보인다. */
    plain: string | null | undefined;
    /** 상품 종류. 펀드면 기업 주제의 제목이 "펀드"다. 모르면 `undefined`. */
    instrumentKind: InstrumentKind | undefined;
    /** 원본 보기. */
    children: ReactNode;
}

/**
 * 종합 분석의 쉽게보기·원본 스위치. 종합 분석의 쉬운 글은 여러 축을 한 편으로 이어 써서 길다. 주제별로 나눠 제목과 첫
 * 문장만 보이고 나머지는 눌러서 읽게 한다. 주제를 가릴 수 없는 글은 다른 탭처럼 문단 그대로 보인다.
 */
export function OverallPlainSwitch({
    result,
    plain,
    instrumentKind,
    children,
}: OverallPlainSwitchProps) {
    const titles = useTopicTitles(instrumentKind);
    return (
        <PlainAnalysisSwitch
            plain={plain}
            sections={toPlainSections(plain, result, titles)}
        >
            {children}
        </PlainAnalysisSwitch>
    );
}
