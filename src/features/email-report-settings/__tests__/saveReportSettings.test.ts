import type {
    EmailReportSettingsView,
    SaveEmailReportSettingsResult,
} from '@/entities/email-report/model';
import {
    reportSettingsDraftOf,
    saveReportSettingsDraft,
    type ReportSettingsDraft,
    type SaveReportSettingsContext,
} from '@/features/email-report-settings/lib/saveReportSettings';

const SAVED: ReportSettingsDraft = {
    enabled: false,
    daysOfWeek: [1],
    sendHour: 8,
};
const NEXT: ReportSettingsDraft = {
    enabled: true,
    daysOfWeek: [1, 4],
    sendHour: 19,
};

function view(draft: ReportSettingsDraft): EmailReportSettingsView {
    return { ...draft, timezone: 'Europe/Paris', isSaved: true };
}

/** 화면 값과 기준값을 기억하는 가짜 통로. `shown`은 화면이 거쳐 간 값들이다. */
function context(
    save: SaveReportSettingsContext['save'],
    saved: ReportSettingsDraft = SAVED
) {
    const state = {
        saved,
        shown: [] as ReportSettingsDraft[],
        saving: [] as boolean[],
    };
    const notify = vi.fn();
    const onEnabled = vi.fn();
    const ctx: SaveReportSettingsContext = {
        save,
        timezone: 'Europe/Paris',
        show: draft => {
            state.shown.push(draft);
        },
        getSaved: () => state.saved,
        setSaved: draft => {
            state.saved = draft;
        },
        notify,
        onEnabled,
        failureText: '요청 실패 문구',
        setSaving: saving => {
            state.saving.push(saving);
        },
    };
    return { ctx, state, notify, onEnabled };
}

describe('reportSettingsDraftOf', () => {
    it('설정에서 화면이 저장하는 세 값만 꺼낸다', () => {
        expect(reportSettingsDraftOf(view(NEXT))).toEqual(NEXT);
    });
});

describe('saveReportSettingsDraft', () => {
    it('바뀐 값을 응답 전에 화면에 먼저 보이고, 시간대를 붙여 저장한다', async () => {
        const pending = Promise.withResolvers<SaveEmailReportSettingsResult>();
        const save = vi.fn(() => pending.promise);
        const { ctx, state } = context(save);

        const running = saveReportSettingsDraft(ctx, NEXT, '성공 문구');

        expect(state.shown).toEqual([NEXT]);
        expect(save).toHaveBeenCalledWith({
            ...NEXT,
            timezone: 'Europe/Paris',
        });
        pending.resolve({ status: 'ok', settings: view(NEXT) });
        await running;
    });

    it('성공하면 서버가 돌려준 값으로 화면과 기준값을 맞추고 성공 문구를 알린다', async () => {
        // 화면은 고른 순서(목, 월)로 보냈고 서버는 정렬해(월, 목) 돌려준다 — 화면이 서버 값을 따른다.
        const { ctx, state, notify } = context(async () => ({
            status: 'ok',
            settings: view(NEXT),
        }));

        await saveReportSettingsDraft(
            ctx,
            { ...NEXT, daysOfWeek: [4, 1] },
            '성공 문구'
        );

        expect(state.saved).toEqual(NEXT);
        expect(state.shown.at(-1)).toEqual(NEXT);
        expect(notify).toHaveBeenCalledExactlyOnceWith('성공 문구');
    });

    it('서버가 오류 결과를 돌려주면 마지막 저장값으로 되돌리고 그 이유를 알린다', async () => {
        const { ctx, state, notify, onEnabled } = context(async () => ({
            status: 'error',
            code: 'invalid_days',
            message: '요일을 하나 이상 골라 주세요.',
        }));

        await saveReportSettingsDraft(ctx, NEXT, '성공 문구');

        expect(state.shown).toEqual([NEXT, SAVED]);
        expect(state.saved).toEqual(SAVED);
        expect(notify).toHaveBeenCalledExactlyOnceWith(
            '요일을 하나 이상 골라 주세요.'
        );
        expect(onEnabled).not.toHaveBeenCalled();
    });

    it('요청이 던지면 던지지 않고 되돌린 뒤 일반 실패 문구를 알린다', async () => {
        const { ctx, state, notify } = context(async () => {
            throw new Error('network');
        });

        await expect(
            saveReportSettingsDraft(ctx, NEXT, '성공 문구')
        ).resolves.toBeUndefined();

        expect(state.shown).toEqual([NEXT, SAVED]);
        expect(notify).toHaveBeenCalledExactlyOnceWith('요청 실패 문구');
    });

    describe('기다리는 다음 저장이 있을 때(isSuperseded)', () => {
        it('성공해도 기준값만 맞추고 화면을 덮거나 알리지 않는다(켜짐 기록은 남긴다)', async () => {
            const { ctx, state, notify, onEnabled } = context(async () => ({
                status: 'ok',
                settings: view(NEXT),
            }));

            await saveReportSettingsDraft(
                { ...ctx, isSuperseded: () => true },
                NEXT,
                '성공 문구'
            );

            expect(state.saved).toEqual(NEXT);
            expect(state.shown).toEqual([NEXT]);
            expect(notify).not.toHaveBeenCalled();
            expect(onEnabled).toHaveBeenCalledOnce();
        });

        it('실패해도 되돌리거나 알리지 않는다(다음 저장이 최신 값을 다시 보낸다)', async () => {
            const { ctx, state, notify } = context(async () => {
                throw new Error('network');
            });

            await saveReportSettingsDraft(
                { ...ctx, isSuperseded: () => true },
                NEXT,
                '성공 문구'
            );

            expect(state.shown).toEqual([NEXT]);
            expect(state.saved).toEqual(SAVED);
            expect(notify).not.toHaveBeenCalled();
        });
    });

    describe('저장 중 표시', () => {
        it('요청이 가는 동안 켜고 끝나면 내린다', async () => {
            const pending =
                Promise.withResolvers<SaveEmailReportSettingsResult>();
            const { ctx, state } = context(() => pending.promise);

            const running = saveReportSettingsDraft(ctx, NEXT, '성공 문구');
            expect(state.saving).toEqual([true]);
            pending.resolve({ status: 'ok', settings: view(NEXT) });
            await running;

            expect(state.saving).toEqual([true, false]);
        });

        it('실패해도 내린다', async () => {
            const { ctx, state } = context(async () => {
                throw new Error('network');
            });

            await saveReportSettingsDraft(ctx, NEXT, '성공 문구');

            expect(state.saving).toEqual([true, false]);
        });

        it('알림 콜백이 던져도 내린다(남으면 그 뒤의 변경이 모두 막힌다)', async () => {
            const { ctx, state, notify } = context(async () => ({
                status: 'ok',
                settings: view(NEXT),
            }));
            notify.mockImplementation(() => {
                throw new Error('toast unavailable');
            });

            await expect(
                saveReportSettingsDraft(ctx, NEXT, '성공 문구')
            ).rejects.toThrow('toast unavailable');

            expect(state.saving).toEqual([true, false]);
        });
    });

    describe('켜짐 알림(onEnabled)', () => {
        const okWith = (draft: ReportSettingsDraft) => async () =>
            ({ status: 'ok', settings: view(draft) }) as const;

        it('꺼짐에서 켜짐으로 저장되면 한 번 부른다', async () => {
            const { ctx, onEnabled } = context(okWith(NEXT));

            await saveReportSettingsDraft(ctx, NEXT, '성공 문구');

            expect(onEnabled).toHaveBeenCalledTimes(1);
        });

        it('이미 켜져 있던 설정의 요일만 바꾸면 부르지 않는다', async () => {
            const { ctx, onEnabled } = context(okWith(NEXT), {
                ...SAVED,
                enabled: true,
            });

            await saveReportSettingsDraft(ctx, NEXT, '성공 문구');

            expect(onEnabled).not.toHaveBeenCalled();
        });

        it('끄는 저장에는 부르지 않는다', async () => {
            const off = { ...NEXT, enabled: false };
            const { ctx, onEnabled } = context(okWith(off), NEXT);

            await saveReportSettingsDraft(ctx, off, '성공 문구');

            expect(onEnabled).not.toHaveBeenCalled();
        });
    });
});
