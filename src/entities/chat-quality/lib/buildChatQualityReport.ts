import { MS_PER_DAY } from '@/shared/config/time';
import type { ChatQualityReport, QualityWindowData } from '../model';
import { assembleTurns } from './assembleTurns';
import { computeStats } from './computeStats';
import { pickWorstConversations } from './pickWorst';
import { evaluateSample } from './sampleAnswers';

export const QUALITY_WINDOW_DAYS = 7;

interface BuildParams {
    readonly now: Date;
    readonly current: QualityWindowData;
    readonly previous: QualityWindowData;
    readonly random: () => number;
}

/** 이번 7일과 지난 7일의 저장소 읽기 결과로 주간 품질 리포트를 만든다. 순수 함수다. */
export function buildChatQualityReport(params: BuildParams): ChatQualityReport {
    const currentTurns = assembleTurns(params.current.rows);
    const previousTurns = assembleTurns(params.previous.rows);
    return {
        windowStart: new Date(
            params.now.getTime() - QUALITY_WINDOW_DAYS * MS_PER_DAY
        ),
        windowEnd: params.now,
        current: computeStats(currentTurns, params.current),
        previous: computeStats(previousTurns, params.previous),
        sample: evaluateSample(currentTurns, params.random),
        worst: pickWorstConversations(currentTurns),
    };
}
