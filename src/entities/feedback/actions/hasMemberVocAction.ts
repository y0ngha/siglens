'use server';

import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { getDatabaseClient } from '@/shared/db/client';
import { logActionError } from '@/shared/lib/logActionError';
import { DrizzleFeedbackRepository } from '../api';
import type { MemberVocStatusResult } from '../types';

/**
 * 로그인한 회원이 이미 VOC 별점을 남겼는지 돌려준다. 별점 모달이 열리기 직전에만 부른다.
 *
 * 비회원은 DB를 읽지 않고 `alreadyRated: false`다 - 비회원 행에는 식별자가 없어(처리방침) 되짚을
 * 방법이 없고, 비회원은 이 브라우저의 기록(`vocPromptStorage`)으로만 막는다.
 *
 * 실패는 `ok: false`로 돌려준다(SA-1). 호출부는 그때 모달을 **열지 않는다**: 서버가 흔들린 틈에
 * 이미 별점을 남긴 회원에게 다시 묻는 것이 한 번 덜 묻는 것보다 나쁘다. 다음 요청은 평소 간격이
 * 지난 뒤에 다시 확인한다.
 */
export async function hasMemberVocAction(): Promise<MemberVocStatusResult> {
    try {
        const user = await getCurrentUser();
        if (user === null) return { ok: true, alreadyRated: false };

        const { db } = getDatabaseClient();
        const alreadyRated = await new DrizzleFeedbackRepository(
            db
        ).hasMemberVoc(user.id);
        return { ok: true, alreadyRated };
    } catch (error) {
        logActionError('[hasMemberVocAction] Failed to check', error);
        return { ok: false };
    }
}
