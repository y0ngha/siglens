import { DrizzleGuestChatLogRepository } from '@/entities/guest-chat-log/api';
import {
    buildGuestChatTurns,
    type GuestTurnOutcome,
} from '@/entities/guest-chat-log/lib/buildGuestChatTurns';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { afterWithDrain } from '@/shared/lib/afterWithDrain';

interface RecordGuestChatTurnParams {
    /** 서버가 정한 대화 키. */
    readonly conversationKey: string;
    readonly question: string;
    readonly locale: Locale;
    readonly model: string;
    readonly outcome: GuestTurnOutcome;
}

/**
 * 끝난 비회원 턴을 `guest_chat_turns`에 적는다 — 응답을 먼저 보낸 뒤 `after()`(`afterWithDrain`, 배포 중 인스턴스 교체가
 * 쓰기를 고아로 만들지 않게 drain 대기 포함)에서 돈다. 저장이 실패하거나 예약 자체가 실패해도 로그만 남기고 삼킨다:
 * 답변은 이미 나갔고, 이 기록은 품질 점검용이라 답변을 막거나 바꿀 이유가 없다. 이 함수는 던지지 않는다.
 *
 * 부르기 전에 `isGuestChatLogActive`(시행일·스위치)를 확인하는 것은 호출자 몫이다.
 */
export function recordGuestChatTurn(params: RecordGuestChatTurnParams): void {
    try {
        afterWithDrain(async () => {
            try {
                const rows = buildGuestChatTurns(
                    {
                        question: params.question,
                        locale: params.locale,
                        model: params.model,
                    },
                    params.outcome
                );
                const { db } = getDatabaseClient();
                await new DrizzleGuestChatLogRepository(db).insertTurns(
                    params.conversationKey,
                    rows
                );
            } catch (error) {
                console.error(
                    '[guest-chat-log] save failed:',
                    redactDbErrorForLog(error)
                );
            }
        });
    } catch (error) {
        console.error(
            '[guest-chat-log] schedule failed:',
            redactDbErrorForLog(error)
        );
    }
}
