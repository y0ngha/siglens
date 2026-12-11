import type { BenchmarkRelease } from '@/entities/benchmark/types';
import type { AiIndexablePath } from '@/shared/config/aiHost';
import type { MarketArticleMarketValue } from '@/shared/db/constants';

export type LlmsHost = 'main' | 'ai';

/**
 * 링크가 어떻게 풀리는지. 링크 존재 가드가 종류마다 실제 라우트 표에 대조하므로, llms.txt의 URL은 이 중
 * 하나로만 만들 수 있다(자유 문자열 금지).
 */
export type LlmsLinkTarget =
    /** 정적 sitemap에 실린 메인 페이지. */
    | { readonly kind: 'mainPage'; readonly path: string }
    | {
          readonly kind: 'mainPageFragment';
          readonly path: string;
          readonly fragment: string;
      }
    /** 프리웜 유니버스 안의 종목 페이지. */
    | { readonly kind: 'symbolPage'; readonly symbol: string }
    /** `next.config.ts` rewrite의 source. */
    | {
          readonly kind: 'rewrite';
          readonly host: LlmsHost;
          readonly path: string;
      }
    | {
          readonly kind: 'publicFile';
          readonly host: LlmsHost;
          readonly path: string;
      }
    | { readonly kind: 'aiPage'; readonly path: AiIndexablePath }
    /** 레포 master의 raw 파일. */
    | { readonly kind: 'repoFile'; readonly repoPath: string }
    /** 색인 대상인 주요 이슈 페이지(`/market/issues/{slug}`). */
    | { readonly kind: 'marketIssue'; readonly slug: string }
    /** 색인 대상인 시장 마감 글(`/market/daily/{us|kr}/{날짜}`). */
    | {
          readonly kind: 'marketArticle';
          readonly market: MarketArticleMarketValue;
          readonly slug: string;
      }
    /** 번들 데이터에서 가져온 외부 URL. */
    | { readonly kind: 'external'; readonly url: string };

export interface LlmsLink {
    readonly title: string;
    /** 절대 URL. 항상 `llmsTargetUrl`이 `target`에서 만든다. */
    readonly url: string;
    readonly note?: string;
    readonly target: LlmsLinkTarget;
}

export interface LlmsSection {
    readonly heading: string;
    readonly links: readonly LlmsLink[];
}

export interface LlmsDocument {
    /** H1. */
    readonly title: string;
    /** 인용문(`>`). */
    readonly summary: string;
    readonly paragraphs: readonly string[];
    readonly sections: readonly LlmsSection[];
}

/** llms.txt에 싣는 주요 이슈 한 건: 호출부가 색인 대상만 골라 넘긴다(noindex 페이지를 안내 파일에 올리지 않는다). */
export interface LlmsIssueEntry {
    readonly slug: string;
    readonly title: string;
    readonly note: string;
}

/** llms.txt에 싣는 가장 최근 마감 글 한 건: 호출부가 색인 대상 글만 골라 넘긴다(noindex 페이지를 안내 파일에 올리지 않는다). */
export interface LlmsMarketArticleEntry {
    readonly market: MarketArticleMarketValue;
    readonly slug: string;
    readonly title: string;
}

export interface LlmsInputs {
    readonly siteUrl: string;
    readonly aiSiteUrl: string;
    readonly benchmark: BenchmarkRelease | null;
    readonly backtestRunId: string;
    readonly publicApiEnabled: boolean;
    /** 지금의 주요 이슈(최대 3건). 메인 호스트 본문에만 쓰인다. */
    readonly activeIssues: readonly LlmsIssueEntry[];
    /** 시장별로 가장 최근 색인 대상 마감 글(미국, 한국 순서대로 있는 것만). 메인 호스트 본문에만 쓰인다. */
    readonly latestCloseArticles: readonly LlmsMarketArticleEntry[];
    /** 시장 용어 해설 허브(`/guide/macro`)가 색인 대상인가(색인 대상 해설 3개 이상, 사이트맵과 같은 판정). */
    readonly macroGuideIndexable: boolean;
}
