import 'server-only';
import { randomBytes } from 'node:crypto';

/**
 * 비회원 대화 키 — 서버가 만든 128비트 무작위 값(base64url 22자). 쿠키(`siglens_guest`)나 IP 주소, 그 해시에서
 * 만들지 않는다. 같은 입력에서 같은 키가 나오면 대화 기록이 그 식별자로 이어지기 때문이다(방침 v17 §2).
 */
export function generateGuestConversationKey(): string {
    return randomBytes(16).toString('base64url');
}
