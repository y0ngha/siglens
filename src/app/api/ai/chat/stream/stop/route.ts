import 'server-only';
import { constants } from 'node:http2';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { readGuestId } from '@/shared/api/guestId';
import { isBot } from '@/shared/api/isBot';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { guestSubject } from '@/shared/lib/guestSubject';
import { requestTurnStop } from '../../turnStop';

const {
    HTTP_STATUS_FORBIDDEN,
    HTTP_STATUS_NO_CONTENT,
    HTTP_STATUS_UNAUTHORIZED,
} = constants;

export const dynamic = 'force-dynamic';

/** 스트림 라우트와 같은 출처 검사 — 인증이 아니라 사이트 밖 호출을 거르는 첫 필터다. */
const AI_ORIGIN = new URL(AI_SITE_URL).origin;

/**
 * 사용자가 누른 중지. 연결이 끊겨도 턴은 서버에서 끝까지 돌기 때문에(답변 이어 받기), 클라이언트는 스트림을 끊기 전에
 * 이 요청으로 "이 사용자의 지금 턴을 멈춰라"를 남긴다. 주체는 스트림 라우트와 같은 규칙이다(회원 id, 비회원은
 * `siglens_guest` 쿠키). 본문 `{ startedAt }`(그 턴의 `meta.startedAt`)이 있으면 그 턴만 멈춘다 — 중지가 늦게 닿아도
 * 바로 다음에 보낸 턴을 멈추지 않게. 없으면(`meta` 전 중지) 요청 시각보다 먼저 시작한 턴을 멈춘다.
 * Redis가 없거나 저장에 실패해도 204다. 그때 끊긴 턴은 끝까지 돌고 턴 잠금을 쥐고 있어, 중지 직후 새 질문은
 * `server_busy`가 날 수 있다(클라이언트는 결과를 보지 않는다).
 */
export async function POST(request: Request): Promise<Response> {
    if (isBot(request.headers) || request.headers.get('Origin') !== AI_ORIGIN)
        return Response.json(
            { error: 'bot' },
            { status: HTTP_STATUS_FORBIDDEN }
        );
    const user = await getCurrentUser();
    let subject: string;
    if (user === null) {
        const guestId = await readGuestId();
        if (guestId === null)
            return Response.json(
                { error: 'unauthenticated' },
                { status: HTTP_STATUS_UNAUTHORIZED }
            );
        subject = guestSubject(guestId);
    } else {
        subject = user.id;
    }
    const raw: unknown = await request.json().catch(() => null);
    const startedAt =
        typeof raw === 'object' && raw !== null
            ? Reflect.get(raw, 'startedAt')
            : undefined;
    await requestTurnStop(
        subject,
        typeof startedAt === 'number' && Number.isSafeInteger(startedAt)
            ? { turnStartedAt: startedAt }
            : { now: Date.now() }
    );
    return new Response(null, { status: HTTP_STATUS_NO_CONTENT });
}
