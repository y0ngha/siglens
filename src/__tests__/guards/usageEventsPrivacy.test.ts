import { describe, expect, it } from 'vitest';
import { PRIVACY_POLICY_V19_EFFECTIVE_AT } from '@/shared/config/privacyPolicyV19';
import { LOCALES, type Locale } from '@/shared/i18n/locales';
import {
    FUNNEL_PATHS,
    isFunnelEventPayload,
} from '@/shared/lib/funnel/funnelEvents';
import { LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY } from '@/shared/lib/storageKeys';
import { defined } from '@/shared/test-utils/defined';
import { readPrivacyPolicy } from './support/privacyPolicyFiles';

/**
 * 분석 결과 노출(`analysis_seen`)과 화면 이동 클릭(`path_clicked`)이 방침 v19가 적은 것과 같은지 본다
 * (CONVENTIONS.md#CS-14). 코드가 방침보다 먼저 켜지지 않게 시행일을 상수로 묶고, 방침이 "종목과 주소는 기록하지
 * 않는다"고 적은 그대로 context가 닫혀 있는지(빈 객체, 닫힌 이동 목록) 카탈로그 검증기로 확인한다. 방침 문구는
 * 수집 항목(§2), 보유 기간(§4), 브라우저 저장 항목(§7)을 로케일마다 본다.
 */
const VERSION = 19;

interface Phrases {
    /** §2 "서비스 이용 행태" 불릿의 머리. */
    readonly usageBullet: string;
    /** §4 같은 항목의 보유 기간 불릿 머리. */
    readonly retentionBullet: string;
    readonly seen: string;
    readonly pathClick: string;
    readonly pathLimit: string;
    readonly retentionSeen: string;
    readonly retentionPath: string;
    /** §7 `siglens:funnel:meter-shown` 불릿의 설명. */
    readonly storage: string;
}

const PHRASES: Record<Locale, Phrases> = {
    ko: {
        usageBullet: '- 서비스 이용 행태:',
        retentionBullet: '- 서비스 이용 행태(',
        seen: '분석 결과가 화면에 보인 사실',
        pathClick: '서비스 안에서 화면 사이를 이동한 클릭',
        pathLimit:
            '정해진 목록에서 고른 이동 종류만 기록하며 종목과 주소는 기록하지 않습니다',
        retentionSeen: '분석 결과 노출',
        retentionPath: '화면 이동 클릭',
        storage:
            '분석 결과와 하루 무료 전체 공개 안내의 노출을 이미 기록한 종목 코드와 종류',
    },
    en: {
        usageBullet: '- Service usage behavior:',
        retentionBullet: '- Service usage behavior (',
        seen: 'the fact that an analysis result was shown on screen',
        pathClick: 'clicks that moved between screens within the service',
        pathLimit:
            'only the kind of move, chosen from a fixed list, is recorded, not the symbol or the address',
        retentionSeen: 'analysis result impressions',
        retentionPath: 'clicks moving between screens',
        storage:
            'The symbol codes and kinds for which an analysis result impression or a daily free full view notice impression has already been recorded',
    },
    ja: {
        usageBullet: '- サービス利用行動:',
        retentionBullet: '- サービス利用行動(',
        seen: '分析結果が画面に表示された事実',
        pathClick: 'サービス内で画面間を移動したクリック',
        pathLimit:
            '決められた一覧から選んだ移動の種類のみを記録し、銘柄とアドレスは記録しません',
        retentionSeen: '分析結果の表示',
        retentionPath: '画面移動のクリック',
        storage:
            '分析結果と1日の無料フル公開案内の表示をすでに記録した銘柄コードと種類',
    },
    zh: {
        usageBullet: '- 服务使用行为:',
        retentionBullet: '- 服务使用行为(',
        seen: '分析结果显示在页面上的事实',
        pathClick: '在服务内于页面之间移动的点击',
        pathLimit: '仅记录从固定列表中选取的移动类型,不记录股票代码和地址',
        retentionSeen: '分析结果的展示',
        retentionPath: '页面间移动的点击',
        storage: '已记录分析结果及每日免费完整公开提示展示的股票代码及类型',
    },
};

const bulletStartingWith = (policy: string, head: string): string =>
    policy.split('\n').find(line => line.startsWith(head)) ?? '';

describe('분석 결과 노출·화면 이동 클릭 ↔ 개인정보처리방침 v19', () => {
    it('시행일 상수가 방침 원문의 시행일과 같다', () => {
        const match = /^effectiveDate:\s*(\S+)\s*$/m.exec(
            readPrivacyPolicy(VERSION, 'ko')
        );
        expect(Date.parse(PRIVACY_POLICY_V19_EFFECTIVE_AT)).toBe(
            Date.parse(defined(match?.[1]))
        );
    });

    it.each(LOCALES)(
        '%s: 수집 항목·보유 기간·브라우저 저장 항목이 두 기록을 적는다',
        locale => {
            const policy = readPrivacyPolicy(VERSION, locale);
            const phrases = PHRASES[locale];

            const usage = bulletStartingWith(policy, phrases.usageBullet);
            for (const phrase of [
                phrases.seen,
                phrases.pathClick,
                phrases.pathLimit,
            ])
                expect(usage).toContain(phrase);

            const retention = bulletStartingWith(
                policy,
                phrases.retentionBullet
            );
            expect(retention).toContain(phrases.retentionSeen);
            expect(retention).toContain(phrases.retentionPath);

            const storage = bulletStartingWith(policy, `- ${phrases.storage}`);
            expect(storage).toContain(
                `\`${LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY}\``
            );
        }
    );

    it('analysis_seen의 context는 빈 객체만 통과한다(종목·시간 프레임·주소를 싣지 않는다)', () => {
        expect(
            isFunnelEventPayload({ event: 'analysis_seen', context: {} })
        ).toBe(true);
        for (const extra of ['symbol', 'timeframe', 'url', 'path'])
            expect(
                isFunnelEventPayload({
                    event: 'analysis_seen',
                    context: { [extra]: 'AAPL' },
                })
            ).toBe(false);
    });

    it('이동 종류는 닫힌 목록이고 그 밖의 값과 여분 키는 거부한다', () => {
        expect(FUNNEL_PATHS).toEqual([
            'guide_symbol',
            'tab_chart',
            'chart_overall',
            'symbol_ai',
            'strip_chart',
            'chip_ai',
        ]);
        for (const path of FUNNEL_PATHS)
            expect(
                isFunnelEventPayload({
                    event: 'path_clicked',
                    context: { path },
                })
            ).toBe(true);
        for (const context of [
            { path: '/AAPL' },
            { path: 'news_symbol' },
            {},
            { path: 'tab_chart', symbol: 'AAPL' },
            { path: 'tab_chart', url: '/AAPL' },
            { kind: 'tab_chart' },
        ])
            expect(
                isFunnelEventPayload({ event: 'path_clicked', context })
            ).toBe(false);
    });
});
