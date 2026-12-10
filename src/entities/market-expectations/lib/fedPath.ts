import { impliedFedPath, type FedPathMeeting } from '@y0ngha/siglens-core';
import { futureMeetings } from '@/shared/config/fomcSchedule';

/** 목표 범위 한 칸의 폭(%p). 결과를 "몇 칸 올림/내림"으로 바꿀 때 쓴다. */
const TARGET_STEP_PERCENT = 0.25;
/** 한 번에 계산해 보는 회의 수의 상한. 월물이 모자라면 한 회의씩 줄여 가며 다시 시도한다. */
const MAX_MEETINGS = 6;
/** 화면이 보여 주는 회의 수. */
export const DISPLAYED_MEETINGS = 3;

export interface ZqContractInput {
    /** 만기 월 `YYYY-MM`. */
    readonly month: string;
    /** 마지막 봉 종가. 월평균 연방기금 금리 = `100 - price`. */
    readonly price: number;
}

export interface FedPathInput {
    readonly contracts: readonly ZqContractInput[];
    /** FRED `DFEDTARL`·`DFEDTARU`(%). 둘 다 있어야 현재 범위를 안다. */
    readonly targetLower: number | null;
    readonly targetUpper: number | null;
    /** FRED `EFFR`(%). 없으면 core가 앞선 월물로 대신한다. */
    readonly effr: number | null;
    readonly now: Date;
}

export interface FedPathOutcomeView {
    /** 현재 상단에서 몇 칸(25bp) 움직였나. 인상은 양수, 동결은 0. */
    readonly steps: number;
    readonly lower: number;
    readonly upper: number;
    /** 0~1. */
    readonly prob: number;
}

export interface FedPathMeetingView {
    /** 결정일 `YYYY-MM-DD`. */
    readonly meeting: string;
    readonly hasProjections: boolean;
    readonly outcomes: readonly FedPathOutcomeView[];
    readonly expectedRate: number;
}

export interface FedPathView {
    readonly currentTarget: { readonly lower: number; readonly upper: number };
    readonly meetings: readonly FedPathMeetingView[];
}

/**
 * 금리 선물 월물 가격에서 회의별 금리 경로를 읽는다. 계산은 core(`impliedFedPath`)가 하고 여기는 입력을 모으고 결과를
 * "몇 칸 움직였나"로 바꾸기만 한다.
 *
 * 필요한 월물이 비면 core가 `null`이다. 먼 회의일수록 월물이 더 필요하므로 회의를 하나씩 줄여 다시 물어, 가까운
 * 회의라도 있으면 그것을 보인다. 하나도 못 읽으면 `null`이고 화면은 선물 행을 숨긴다.
 * 이미 지난 회의는 넘기지 않는다(`futureMeetings`가 결정일 당일까지 "다음 회의"로 센다).
 */
export function computeFedPath(input: FedPathInput): FedPathView | null {
    const { targetLower, targetUpper } = input;
    if (targetLower === null || targetUpper === null) return null;
    const upcoming = futureMeetings(input.now).slice(0, MAX_MEETINGS);
    for (let count = upcoming.length; count >= 1; count -= 1) {
        const meetings = upcoming.slice(0, count);
        const path = impliedFedPath({
            contracts: input.contracts,
            meetings: meetings.map(meeting => meeting.decisionDate),
            currentTarget: { lower: targetLower, upper: targetUpper },
            effr: input.effr,
        });
        if (path !== null) {
            return {
                currentTarget: { lower: targetLower, upper: targetUpper },
                meetings: toViews(path, meetings, targetUpper),
            };
        }
    }
    return null;
}

function toViews(
    path: readonly FedPathMeeting[],
    meetings: readonly { decisionDate: string; hasProjections: boolean }[],
    currentUpper: number
): FedPathMeetingView[] {
    return path.map(entry => ({
        meeting: entry.meeting,
        hasProjections:
            meetings.find(meeting => meeting.decisionDate === entry.meeting)
                ?.hasProjections ?? false,
        expectedRate: entry.expectedRate,
        outcomes: entry.outcomes.map(outcome => ({
            steps: Math.round(
                (outcome.upper - currentUpper) / TARGET_STEP_PERCENT
            ),
            lower: outcome.lower,
            upper: outcome.upper,
            prob: outcome.prob,
        })),
    }));
}
