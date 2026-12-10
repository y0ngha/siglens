import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { GUEST_CHAT_LOG_EFFECTIVE_AT } from '@/shared/config/guestChatLog';
import { guestChatTurns } from '@/shared/db/schema';
import { LOCALES, type Locale } from '@/shared/i18n/locales';
import { readPrivacyPolicy } from './support/privacyPolicyFiles';

/**
 * 비회원 대화 저장(`guest_chat_turns`)이 개인정보처리방침이 적은 문구와 코드가 같은지 본다(CONVENTIONS.md#CS-14).
 * 코드가 방침보다 먼저 켜지지 않게 시행일을 코드 상수로 묶고(상수 = 방침 원문의 시행일), 방침이 저장 항목과
 * "연결하지 않는 것"을 적었는지, 옛 문장("저장하지 않습니다")이 남지 않았는지, 표에 사용자를 가리키는 열이
 * 없는지를 본다. 보관 일수는 `privacyRetention.test.ts`가 코드 상수와 묶는다.
 */
const VERSION = 17;
const readPolicy = (locale: Locale): string =>
    readPrivacyPolicy(VERSION, locale);

function sectionBetween(policy: string, from: number, to: number): string {
    const start = policy.search(new RegExp(`^## ${from}\\.`, 'm'));
    const end = policy.search(new RegExp(`^## ${to}\\.`, 'm'));
    return start === -1 || end === -1 ? '' : policy.slice(start, end);
}

function lineStartingWith(section: string, opening: string): string {
    return section.split('\n').find(line => line.startsWith(opening)) ?? '';
}

interface Phrases {
    readonly sec2Opening: string;
    /** 시행일을 적은 말. */
    readonly effectiveDate: string;
    /** 저장 항목 하나씩. */
    readonly stored: readonly string[];
    /** 연결하지 않는 것과 저장하지 않는 것. */
    readonly notLinked: readonly string[];
    readonly sec4Opening: string;
    /** 옛 문장: 비회원 대화를 저장하지 않는다는 약속. 남아 있으면 안 된다. */
    readonly staleClaim: string;
}

const PHRASES: Record<Locale, Phrases> = {
    ko: {
        sec2Opening: '- 비회원 시그렌즈 AI 대화 기록(',
        effectiveDate: '2026년 12월 17일부터',
        stored: [
            '입력한 질문',
            '답변',
            '도구의 이름과 인자',
            '도구 결과의 짧은 요약',
            '답변한 AI 모델',
            '사용량',
            '응답 상태',
            '화면 언어',
            '저장 시각',
        ],
        notLinked: [
            '결과 원문은 저장하지 않습니다',
            '무작위 대화 키',
            '비회원 식별 쿠키나 IP 주소에서 만들지 않으며',
            '첨부한 이미지는 저장하지 않습니다',
        ],
        sec4Opening: '- 비회원 시그렌즈 AI 대화 기록',
        staleClaim: '비회원의 대화와 첨부 이미지는 서버에 저장하지 않습니다',
    },
    en: {
        sec2Opening: '- Non-member SIGLENS AI conversation records (',
        effectiveDate: 'from December 17, 2026',
        stored: [
            'the question entered',
            'the answer',
            'the names and arguments of the tools',
            'short summaries of the tool results',
            'the AI model that answered',
            'usage',
            'the response status',
            'the display language',
            'the time of storage',
        ],
        notLinked: [
            'the original results are not stored',
            'random conversation key',
            'not created from the non-member identification cookie or the IP address',
            'Attached images are not stored',
        ],
        sec4Opening: '- Non-member SIGLENS AI conversation records',
        staleClaim:
            'Non-member conversations and attached images are not stored on the server',
    },
    ja: {
        sec2Opening: '- 非会員のSIGLENS AI会話記録(',
        effectiveDate: '2026年12月17日から',
        stored: [
            '入力した質問',
            '回答',
            'ツールの名前と引数',
            'ツール結果の短い要約',
            '回答したAIモデル',
            '使用量',
            '応答の状態',
            '表示言語',
            '保存した日時',
        ],
        notLinked: [
            '結果の原文は保存しません',
            '無作為の会話キー',
            '非会員識別クッキーやIPアドレスから作らず',
            '添付した画像は保存しません',
        ],
        sec4Opening: '- 非会員のSIGLENS AI会話記録',
        staleClaim: '非会員の会話と添付画像はサーバーに保存しません',
    },
    zh: {
        sec2Opening: '- 非会员的SIGLENS AI对话记录(',
        effectiveDate: '自2026年12月17日起',
        stored: [
            '输入的问题',
            '回复',
            '工具的名称和参数',
            '工具结果的简短摘要',
            '作答的AI模型',
            '用量',
            '响应状态',
            '界面语言',
            '存储时间',
        ],
        notLinked: [
            '不存储结果原文',
            '随机对话密钥',
            '不由非会员识别Cookie或IP地址生成',
            '附加的图片不会存储',
        ],
        sec4Opening: '- 非会员的SIGLENS AI对话记录',
        staleClaim: '非会员的对话及附加图片不会存储在服务器上',
    },
};

/** 시행일(KST)을 방침이 쓰는 로케일별 표기로. */
function formatEffectiveDate(locale: Locale): string {
    const kst = new Date(
        Date.parse(GUEST_CHAT_LOG_EFFECTIVE_AT) + 9 * 3_600_000
    );
    const [y, m, d] = [
        kst.getUTCFullYear(),
        kst.getUTCMonth() + 1,
        kst.getUTCDate(),
    ];
    if (locale === 'en') {
        const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', {
            month: 'long',
            timeZone: 'UTC',
        });
        return `${month} ${d}, ${y}`;
    }
    return locale === 'ko' ? `${y}년 ${m}월 ${d}일` : `${y}年${m}月${d}日`;
}

describe('비회원 대화 저장 시행일', () => {
    it('코드 상수는 방침 v17 원문의 시행일과 같다(코드가 방침보다 먼저 켜지지 않는다)', () => {
        const match = /^effectiveDate:\s*(\S+)\s*$/m.exec(readPolicy('ko'));

        expect(match?.[1]).toBeDefined();
        expect(Date.parse(GUEST_CHAT_LOG_EFFECTIVE_AT)).toBe(
            Date.parse(match?.[1] ?? '')
        );
    });

    it.each(LOCALES)('%s 방침이 같은 날짜를 적는다', locale => {
        expect(readPolicy(locale)).toContain(formatEffectiveDate(locale));
    });
});

describe.each(LOCALES)(
    '개인정보처리방침 비회원 대화 저장 문구 (%s)',
    locale => {
        const policy = readPolicy(locale);
        const phrases = PHRASES[locale];

        it('§2 항목: 시행일, 저장 항목, 연결하지 않는 것', () => {
            const bullet = lineStartingWith(
                sectionBetween(policy, 2, 3),
                phrases.sec2Opening
            );

            expect(bullet).not.toBe('');
            expect(bullet).toContain(phrases.effectiveDate);
            phrases.stored.forEach(phrase => expect(bullet).toContain(phrase));
            phrases.notLinked.forEach(phrase =>
                expect(bullet).toContain(phrase)
            );
        });

        it('§4 보유 항목이 있다(90일은 privacyRetention 가드가 코드 상수와 묶는다)', () => {
            expect(
                lineStartingWith(
                    sectionBetween(policy, 4, 5),
                    phrases.sec4Opening
                )
            ).not.toBe('');
        });

        it('"비회원 대화는 저장하지 않는다"는 옛 문장이 남아 있지 않다', () => {
            expect(policy).not.toContain(phrases.staleClaim);
        });
    }
);

describe('guest_chat_turns 열', () => {
    /**
     * 방침 §2가 적은 저장 항목에 대응하는 열만 허용한다. 사용자를 가리키는 열(회원 id, 쿠키 식별자, IP, 해시)이
     * 새로 생기면 이 목록을 바꾸게 되므로, 방침의 "연결하지 않는다"를 고치지 않고는 통과할 수 없다.
     */
    const ALLOWED = [
        'id',
        'conversation_key',
        'seq',
        'role',
        'content',
        'tool_calls',
        'tool_result_summary',
        'model',
        'usage',
        'status',
        'locale',
        'created_at',
    ];

    it('허용 목록과 같다', () => {
        expect(
            getTableConfig(guestChatTurns)
                .columns.map(column => column.name)
                .toSorted()
        ).toEqual(ALLOWED.toSorted());
    });
});
