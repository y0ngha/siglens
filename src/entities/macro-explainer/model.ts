/** 해설 글의 근거로 쓸 수 있는 공식 발행처 한 곳. 호스트는 정확히 같거나 그 하위 도메인일 때만 맞는다. */
export interface OfficialPublisher {
    readonly id: string;
    /** 글에 적는 이름(한국어). */
    readonly name: string;
    readonly hosts: readonly string[];
}

/** 근거 문서 한 건을 읽은 결과(공식 발행처가 확인된 문서만). */
export interface OfficialDocument {
    readonly url: string;
    readonly publisher: string;
    readonly title: string;
    readonly text: string;
}

/** 주제가 다루는 시장. 가이드 목록에서 미국·한국 지표를 나눠 보일 때 쓴다. */
export type ExplainerMarket = 'us' | 'kr';

/**
 * 용어 해설 주제 한 건. 사람이 고른 목록(`explainerTopics.ts`)에서 온다: 주제마다 공식 근거 주소를 사람이 정해 두므로
 * 모델이 근거를 지어내거나 공식이 아닌 곳을 가리킬 수 없다.
 */
export interface ExplainerTopic {
    /** 시도 기록의 키이자 중복 판정 키. 소문자 ASCII와 `-`. */
    readonly key: string;
    /** 가이드 항목 slug. `key`와 같다. */
    readonly slug: string;
    readonly titleKo: string;
    readonly market: ExplainerMarket;
    /** 같은 뜻의 다른 이름. 이미 있는 글과 겹치는지 볼 때 쓴다. */
    readonly aliases: readonly string[];
    /**
     * 경제 캘린더의 지표 이름(FMP 영문 원문의 기본형)에 맞는 패턴. 시장 글이 지표 이름으로 해설을 이을 때 쓴다
     * (`guideSlugsForIndicators`). 캘린더에 영문 이름이 없는 주제(한국 지표·화면 전용 개념)는 아무것도 맞지 않는 패턴이다.
     */
    readonly calendarPattern: RegExp;
    /**
     * 같이 읽으면 좋은 다른 주제의 slug(2~4개, 목록 안에 있고 자기 자신이 아니다. 테스트가 고정한다). 저장할 때
     * `guide_entries.related`에 실려 "관련 가이드" 카드가 된다. 아직 발행되지 않은 주제는 카탈로그에 없어 화면에서 빠진다.
     */
    readonly related: readonly string[];
    /** 공식 근거 주소. 모두 허용 목록 발행처여야 한다(테스트가 고정한다). */
    readonly sources: readonly string[];
}

/** 시도 한 번의 결과. 대기열이 같은 주제를 몇 번까지 다시 시도할지 센다. */
export type ExplainerOutcome =
    | 'verified'
    | 'audit_failed'
    | 'rejected'
    | 'error'
    | 'no_sources';

/** `guide_entries.generation`에 싣는 검증 기록. 글이 어떤 근거와 모델로 만들어졌는지 남긴다. */
export interface GenerationRecord {
    readonly model: string;
    readonly promptVersions: {
        readonly write: string;
        readonly verify: string;
    };
    readonly sources: readonly {
        readonly id: string;
        readonly publisher: string;
        readonly url: string;
        readonly title: string;
    }[];
    readonly truncatedSourceIds: readonly string[];
    /** 읽기 감사 결과. 감사 모델이 없으면 `null`. */
    readonly audit: {
        readonly model: string | null;
        readonly ok: boolean;
        readonly notes: string;
    } | null;
    readonly softIssues: readonly string[];
    /**
     * 발행 직전 SEO 자가 점검 결과(제목·설명 길이, 직전 생성 해설과의 근접 중복). 이유가 있으면 글은 공개하되
     * 색인하지 않는다(`noindex`, sitemap 제외. `audit_passed_at`은 감사 결과대로 채운다). 점검 전의 옛 행에는 없다.
     */
    readonly seo?: {
        readonly reasons: readonly string[];
        readonly similarity: number | null;
    };
}

/** 이번 주 발행 목록 한 줄. */
export interface PublishedExplainer {
    readonly slug: string;
    readonly title: string;
    readonly generatedAt: Date;
}
