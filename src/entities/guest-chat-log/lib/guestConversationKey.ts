/**
 * 대화 키는 `randomBytes(16)`의 base64url — 22자. 클라이언트가 되돌려 보내는 값은 이 모양인지만 본다(키를 만드는 것은
 * 서버뿐이고, 모양이 틀린 값은 버리고 새로 만든다).
 */
const KEY_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function isGuestConversationKey(value: unknown): value is string {
    return typeof value === 'string' && KEY_PATTERN.test(value);
}
