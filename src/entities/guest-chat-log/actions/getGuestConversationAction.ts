'use server';

import type { ChatMessageView } from '@/entities/chat-conversation/model';
import { isGuestChatLogActive } from '@/shared/api/guestChatLogEnabled';
import { isGuestChatResumeEffective } from '@/shared/config/guestChatResume';
import { getDatabaseClient } from '@/shared/db/client';
import { logActionError } from '@/shared/lib/logActionError';
import { DrizzleGuestChatLogRepository } from '../api';
import { isGuestConversationKey } from '../lib/guestConversationKey';
import { toGuestMessageViews } from '../lib/toGuestMessageViews';

/** 다시 보여 줄 최근 행 수. 비회원 하루 질문 한도보다 넉넉하다. */
const GUEST_CONVERSATION_ROW_LIMIT = 200;

/**
 * 같은 브라우저가 들고 있는 대화 키로 비회원 대화(질문과 답)를 읽는다. 키는 서버가 만든 128비트 무작위 값이라 키를
 * 가진 브라우저만 읽을 수 있고, 쿠키·IP와는 연결하지 않는다(방침 v18). 방침 시행 전, 저장 스위치가 꺼졌을 때, 키
 * 모양이 틀리거나 DB가 실패하면 `null`이다. 없는 키는 빈 목록이다.
 */
export async function getGuestConversationAction(
    key: string
): Promise<ChatMessageView[] | null> {
    try {
        const now = new Date();
        if (
            !isGuestChatResumeEffective(now.getTime()) ||
            !isGuestChatLogActive(now)
        )
            return null;
        // 서버 액션 인자는 선언 타입과 무관하게 런타임에 임의 JSON이 올 수 있다.
        if (!isGuestConversationKey(key)) return null;
        const rows = await new DrizzleGuestChatLogRepository(
            getDatabaseClient().db
        ).listConversation(key, GUEST_CONVERSATION_ROW_LIMIT);
        return toGuestMessageViews(rows);
    } catch (error) {
        logActionError('[getGuestConversationAction] read failed', error);
        return null;
    }
}
