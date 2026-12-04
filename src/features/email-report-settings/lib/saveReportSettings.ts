/**
 * @file 수신 설정을 바꾸는 즉시 저장하는 한 번의 흐름(`useEmailReportSettingsForm`이 부른다)과 그 값 모양.
 */

import type {
    EmailReportSettingsView,
    RawEmailReportSettingsInput,
    SaveEmailReportSettingsResult,
    Weekday,
} from '@/entities/email-report/model';

/** 화면이 바로 저장하는 세 값. 시간대는 폼이 처음 정한 값을 그대로 쓴다. */
export interface ReportSettingsDraft {
    readonly enabled: boolean;
    readonly daysOfWeek: Weekday[];
    readonly sendHour: number;
}

/** 저장된 설정에서 화면 값만 꺼낸다. */
export function reportSettingsDraftOf(
    settings: Pick<
        EmailReportSettingsView,
        'enabled' | 'daysOfWeek' | 'sendHour'
    >
): ReportSettingsDraft {
    return {
        enabled: settings.enabled,
        daysOfWeek: settings.daysOfWeek,
        sendHour: settings.sendHour,
    };
}

/** {@link saveReportSettingsDraft}가 화면·저장소·알림과 주고받는 통로. 훅이 만들어 넘긴다. */
export interface SaveReportSettingsContext {
    /** 저장 요청. 입력 오류는 던지지 않고 `status: 'error'` 결과로 온다. */
    readonly save: (
        input: RawEmailReportSettingsInput
    ) => Promise<SaveEmailReportSettingsResult>;
    readonly timezone: string;
    /** 화면이 보여 주는 값을 바꾼다. */
    readonly show: (draft: ReportSettingsDraft) => void;
    /** 마지막으로 서버가 확인해 준 값. 실패하면 이 값으로 되돌린다. */
    readonly getSaved: () => ReportSettingsDraft;
    readonly setSaved: (draft: ReportSettingsDraft) => void;
    /** 결과 한 문장(성공 문구 또는 실패 이유). */
    readonly notify: (message: string) => void;
    /** 꺼짐에서 켜짐으로 저장에 성공했을 때 한 번(수신 동의가 기록된 순간). */
    readonly onEnabled: () => void;
    /** 요청 자체가 실패했을 때(네트워크 단절 등)의 문구. */
    readonly failureText: string;
    /** 저장이 가는 동안 `true`. 어떤 경로로 끝나든 `false`로 되돌린다. */
    readonly setSaving: (saving: boolean) => void;
    /**
     * 이 저장이 가는 동안 화면 값이 다시 바뀌어 다음 저장이 기다리고 있는지. 그렇다면 이 저장의 결과로 화면을 덮거나
     * 알리지 않는다 — 기다리는 저장이 최신 값을 보내고 그 결과를 알린다. 없으면 늘 `false`다.
     */
    readonly isSuperseded?: () => boolean;
}

/**
 * 바뀐 값을 화면에 먼저 보이고 저장한다. 성공하면 서버가 돌려준 값으로 화면과 기준값을 맞추고 `successText`를
 * 알린다. 실패하면 마지막으로 저장된 값으로 되돌리고 이유를 알린다(DESIGN.md#DS-21). 저장 요청의 실패는 던지지
 * 않는다. 저장 중 표시는 어떤 경로로 끝나든(통로의 콜백이 던져도) 내린다 — 남으면 그 뒤의 변경이 모두 막힌다.
 */
export async function saveReportSettingsDraft(
    ctx: SaveReportSettingsContext,
    next: ReportSettingsDraft,
    successText: string
): Promise<void> {
    ctx.setSaving(true);
    try {
        await applyReportSettingsDraft(ctx, next, successText);
    } finally {
        ctx.setSaving(false);
    }
}

async function applyReportSettingsDraft(
    ctx: SaveReportSettingsContext,
    next: ReportSettingsDraft,
    successText: string
): Promise<void> {
    ctx.show(next);
    const result = await ctx
        .save({ ...next, timezone: ctx.timezone })
        .catch(() => null);
    const superseded = ctx.isSuperseded?.() ?? false;
    if (result === null || result.status !== 'ok') {
        // 기다리는 저장이 이 변경까지 담은 최신 값을 다시 보낸다 — 되돌리거나 알리지 않는다.
        if (superseded) return;
        ctx.show(ctx.getSaved());
        ctx.notify(result === null ? ctx.failureText : result.message);
        return;
    }
    const saved = reportSettingsDraftOf(result.settings);
    if (saved.enabled && !ctx.getSaved().enabled) ctx.onEnabled();
    ctx.setSaved(saved);
    if (superseded) return;
    ctx.show(saved);
    ctx.notify(successText);
}
