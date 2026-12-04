'use client';

import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    KrxTickTable,
} from '@y0ngha/siglens-core';
/**
 * 리포트 복사를 두는 화면(공유 페이지)의 패널 머리. 복사 훅(`useCopyAnalysisReport`)을 이
 * 컴포넌트가 소유해, 복사를 두지 않는 화면(종목 페이지)은 `AnalysisPanelHeader`만 그리고
 * 훅을 돌리지 않는다.
 */
import { useCopyAnalysisReport } from '../hooks/useCopyAnalysisReport';
import {
    AnalysisPanelHeader,
    type AnalysisPanelHeaderBaseProps,
} from './AnalysisPanelHeader';

interface CopyableAnalysisPanelHeaderProps extends AnalysisPanelHeaderBaseProps {
    symbol: string;
    krxTickTable: KrxTickTable;
    analysis: AnalysisResponse;
    keyLevels: ClusteredKeyLevels;
    /** 분석 진행 중(마무리 애니메이션 포함) — 곧 바뀔 결과라 복사하지 않는다. */
    isBusy: boolean;
}

export function CopyableAnalysisPanelHeader({
    symbol,
    krxTickTable,
    analysis,
    keyLevels,
    isBusy,
    ...headerProps
}: CopyableAnalysisPanelHeaderProps) {
    const { copyState, copyReport } = useCopyAnalysisReport({
        symbol,
        krxTickTable,
        analysis,
        keyLevels,
        disabled: isBusy,
    });
    return (
        <AnalysisPanelHeader
            {...headerProps}
            isBusy={isBusy}
            copy={{ state: copyState, isBusy, onCopy: copyReport }}
        />
    );
}
