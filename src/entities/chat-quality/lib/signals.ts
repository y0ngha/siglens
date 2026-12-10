/**
 * 질문 본문에서 읽는 욕설·불만 신호. 일부러 작은 목록이다 — 정밀한 분류가 아니라 지난주와 견주는 거친 지표다.
 * 소문자로 바꾼 본문에 부분 문자열로 맞춘다.
 */
const PROFANITY_KEYWORDS: readonly string[] = [
    '씨발',
    '시발',
    'ㅅㅂ',
    '병신',
    '좆',
    '개새',
    'fuck',
    'shit',
    'bullshit',
];

const COMPLAINT_KEYWORDS: readonly string[] = [
    '틀렸',
    '틀려',
    '잘못',
    '엉터리',
    '쓸모없',
    '도움이 안',
    '거짓말',
    '말이 안',
    '이상해',
    '못 알아',
    '답답',
    'wrong',
    'useless',
    'not working',
    "doesn't work",
    'nonsense',
];

const includesAny = (text: string, keywords: readonly string[]): boolean =>
    keywords.some(keyword => text.includes(keyword));

export const hasProfanity = (question: string): boolean =>
    includesAny(question.toLowerCase(), PROFANITY_KEYWORDS);

export const hasComplaint = (question: string): boolean =>
    includesAny(question.toLowerCase(), COMPLAINT_KEYWORDS);

/** 같은 질문 비교용 정규화 — 공백·구두점·대소문자 차이를 접는다. */
export function normalizeQuestion(question: string): string {
    return question
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '')
        .trim();
}
