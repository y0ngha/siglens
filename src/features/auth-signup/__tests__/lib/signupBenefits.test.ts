import {
    AGENT_LIMITS,
    TIER_CONFIG,
    type TierConfig,
} from '@y0ngha/siglens-core';
import { signupBenefits } from '@/features/auth-signup/lib/signupBenefits';
import { WATCHLIST_MAX_MEMBER } from '@/shared/config/watchlist';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';

/** 가입 회원 등급이 무료와 모든 면에서 같은 설정. 항목이 하나도 없어야 한다. */
const IDENTICAL: TierConfig = {
    ...TIER_CONFIG,
    timeframes: {
        free: TIER_CONFIG.timeframes.free,
        member: TIER_CONFIG.timeframes.free,
        pro: TIER_CONFIG.timeframes.free,
    },
    infoDepth: {
        free: TIER_CONFIG.infoDepth.free,
        member: TIER_CONFIG.infoDepth.free,
        pro: TIER_CONFIG.infoDepth.free,
    },
    models: {
        free: TIER_CONFIG.models.free,
        member: TIER_CONFIG.models.free,
        pro: TIER_CONFIG.models.free,
    },
    // 비회원 하루 공개 한도(가격대 잠금)도 없앤다 — 있으면 무료와 회원이 다르다.
    featureFlags: { ...TIER_CONFIG.featureFlags, enableMeteredReveal: false },
};

/** 비회원과 회원의 시그렌즈 AI 한도가 같은 설정. AI 항목이 없어야 한다. */
const AGENT_IDENTICAL = {
    turnsPerDay: { free: Infinity, member: Infinity, pro: Infinity },
    conversationsMax: { free: 100, member: 100, pro: 100 },
};

describe('signupBenefits', () => {
    it('실제 등급 설정에서 일곱 항목을 화면 순서대로 돌려준다(가격대가 맨 앞)', () => {
        expect(signupBenefits()).toEqual([
            { kind: 'levels' },
            { kind: 'timeframes', from: '5Min', to: '1Week' },
            { kind: 'detail' },
            { kind: 'models', count: 5 },
            { kind: 'emailReport' },
            { kind: 'agent' },
            { kind: 'watchlist', max: WATCHLIST_MAX_MEMBER },
        ]);
    });

    /**
     * 분석의 하루 사용 한도는 등급 간 차이가 없어 약속할 것이 없다. 시그렌즈 AI의 질문 횟수만 다르다
     * (`AGENT_LIMITS.turnsPerDay`: 비회원은 하루 몇 번, 회원은 제한 없음) — 그래서 횟수 문구는 AI 항목
     * 하나에만 있고, 나머지 항목과 "무제한" 같은 단정은 없다.
     */
    it('횟수 문구는 시그렌즈 AI 항목에만 있고, 다른 항목은 사용량·한도를 약속하지 않는다', () => {
        expect(Number.isFinite(AGENT_LIMITS.turnsPerDay.free)).toBe(true);
        expect(AGENT_LIMITS.turnsPerDay.member).toBe(Infinity);
        const { agent, ...rest } =
            MESSAGE_CATALOGS.ko.features['auth-signup'].SignupBenefits;
        expect(agent).toContain('횟수');
        const others = JSON.stringify(rest);
        ['한도', '무제한', '횟수', '하루'].forEach(word => {
            expect(others).not.toContain(word);
        });
        expect(agent).not.toContain('무제한');
    });

    it('시그렌즈 AI 한도가 비회원과 같으면 AI 항목이 없다', () => {
        const kinds = signupBenefits(
            TIER_CONFIG,
            undefined,
            undefined,
            AGENT_IDENTICAL
        ).map(b => b.kind);
        expect(kinds).not.toContain('agent');
    });

    it('질문 횟수만 다르고 대화 저장이 같으면 AI 항목이 없다(문구가 둘을 함께 약속한다)', () => {
        const kinds = signupBenefits(TIER_CONFIG, undefined, undefined, {
            turnsPerDay: AGENT_LIMITS.turnsPerDay,
            conversationsMax: AGENT_IDENTICAL.conversationsMax,
        }).map(b => b.kind);
        expect(kinds).not.toContain('agent');
    });

    it('대화 저장만 다르고 회원도 횟수 제한이 있으면 AI 항목이 없다', () => {
        const kinds = signupBenefits(TIER_CONFIG, undefined, undefined, {
            turnsPerDay: { free: 10, member: 30, pro: 30 },
            conversationsMax: AGENT_LIMITS.conversationsMax,
        }).map(b => b.kind);
        expect(kinds).not.toContain('agent');
    });

    it('core가 회원 등급에 열어 둔 주기라도 siglens 화면 목록(TIMEFRAMES) 밖이면 범위에 넣지 않는다', () => {
        const [, first] = signupBenefits({
            ...TIER_CONFIG,
            timeframes: {
                ...TIER_CONFIG.timeframes,
                member: [...TIER_CONFIG.timeframes.member, '1Month' as never],
            },
        });
        expect(first).toEqual({
            kind: 'timeframes',
            from: '5Min',
            to: '1Week',
        });
    });

    it('시간 프레임이 무료와 같으면 시간 프레임 항목이 없다', () => {
        const kinds = signupBenefits({
            ...TIER_CONFIG,
            timeframes: IDENTICAL.timeframes,
        }).map(b => b.kind);
        expect(kinds).not.toContain('timeframes');
        expect(kinds).toContain('detail');
    });

    it('분석 상세 항목이 무료와 같으면 상세 분석 항목이 없다', () => {
        const kinds = signupBenefits({
            ...TIER_CONFIG,
            infoDepth: IDENTICAL.infoDepth,
        }).map(b => b.kind);
        expect(kinds).not.toContain('detail');
    });

    it('분석 상세 제한이 꺼져 있으면(무료도 전부 볼 수 있어) 상세 분석 항목이 없다', () => {
        const kinds = signupBenefits({
            ...TIER_CONFIG,
            featureFlags: {
                ...TIER_CONFIG.featureFlags,
                enableInfoDepthRestrictions: false,
            },
        }).map(b => b.kind);
        expect(kinds).not.toContain('detail');
    });

    it('시간 프레임 제한이 꺼져 있으면 시간 프레임 항목이 없다', () => {
        const kinds = signupBenefits({
            ...TIER_CONFIG,
            featureFlags: {
                ...TIER_CONFIG.featureFlags,
                enableTimeframeRestrictions: false,
            },
        }).map(b => b.kind);
        expect(kinds).not.toContain('timeframes');
    });

    it('로그인해야 쓰는 모델이 없으면 모델 항목이 없다', () => {
        const kinds = signupBenefits({
            ...TIER_CONFIG,
            models: IDENTICAL.models,
        }).map(b => b.kind);
        expect(kinds).not.toContain('models');
    });

    it('모델 수는 로그인 전용 모델만 센다', () => {
        const models = signupBenefits().find(b => b.kind === 'models');
        expect(models).toEqual({ kind: 'models', count: 5 });
    });

    it('무료 등급도 메일 리포트를 받으면 메일 리포트는 혜택이 아니다', () => {
        const kinds = signupBenefits(TIER_CONFIG, [
            'free',
            'member',
            'pro',
        ]).map(b => b.kind);
        expect(kinds).not.toContain('emailReport');
    });

    it('가입 회원 등급이 메일 리포트 대상이 아니면 항목이 없다', () => {
        const kinds = signupBenefits(TIER_CONFIG, ['pro']).map(b => b.kind);
        expect(kinds).not.toContain('emailReport');
    });

    it('비회원 하루 공개 한도가 꺼져 있으면(가격대가 모두 열려) 가격대 항목이 없다', () => {
        const kinds = signupBenefits({
            ...TIER_CONFIG,
            featureFlags: {
                ...TIER_CONFIG.featureFlags,
                enableMeteredReveal: false,
            },
        }).map(b => b.kind);
        expect(kinds).not.toContain('levels');
        expect(kinds).toContain('timeframes');
    });

    it('등급 설정이 모두 같아도 회원만 쓰는 보유종목 관리 항목은 남는다', () => {
        expect(
            signupBenefits(
                IDENTICAL,
                ['free', 'member'],
                undefined,
                AGENT_IDENTICAL
            )
        ).toEqual([{ kind: 'watchlist', max: WATCHLIST_MAX_MEMBER }]);
    });
});
