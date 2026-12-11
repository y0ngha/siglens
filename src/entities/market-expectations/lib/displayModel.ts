import type {
    ConsensusComparison,
    ExpectationReflection,
} from '@y0ngha/siglens-core';
import type { CalendarEstimateRow } from '@/entities/market-expectations/lib/consensus';
import type {
    FedPathView,
    ZqContractInput,
} from '@/entities/market-expectations/lib/fedPath';
import type {
    ExpectationFamily,
    ExpectationOutcome,
    ExpectationScalar,
    ExpectationSource,
    ExpectationSourceKind,
    MarketExpectation,
} from '@/entities/market-expectations/model';

/**
 * `/market/expectations`가 그리는 값의 모양. 문장은 여기 없다: 문구는 화면 계층이 카탈로그로 만들고 여기는 "무엇을
 * 보여 줄지"만 구조로 담는다(번역 키를 만들 수 있게 종류와 인자만 둔다). 값은 전부 JSON으로 직렬화되는 것만 쓴다 —
 * 데이터 캐시(`unstable_cache`)가 저장한다.
 */

/** 한 행이 무엇에 대한 기대인가. */
export type MeaningSpec =
    | { readonly kind: 'fomc'; readonly date: string }
    /**
     * 그 회의 뒤의 목표 범위(오늘부터 누적). 금리 선물이 주는 경로는 앞선 회의 결정을 거쳐 온 값이라 두 번째 이후
     * 회의는 "그 회의의 결정"이 아니라 "그 회의 뒤 어디에 있나"로 읽어야 한다.
     */
    | { readonly kind: 'fomcAfter'; readonly date: string }
    | {
          readonly kind: 'macro';
          readonly series:
              | 'cpi'
              | 'cpiYoy'
              | 'coreCpiYoy'
              | 'payrolls'
              | 'unemployment';
          /** `YYYY-MM`. */
          readonly period: string;
      }
    | { readonly kind: 'gdp'; readonly date: string }
    /** 한국은행·일본은행·ECB의 회의별 금리 결정. `date`는 회의 날짜(티커에 적힌 날, `YYYY-MM-DD`). */
    | {
          readonly kind: 'centralBank';
          readonly bank: CentralBank;
          readonly date: string;
      }
    /** 한 해 동안 연준이 몇 번 내릴지(`year`는 `YYYY`). */
    | { readonly kind: 'fedCutsYear'; readonly year: string }
    /**
     * 활성 이슈에 붙는 사건 확률 중 이름을 아는 것. `date`는 대상 날(`YYYY-MM-DD`)이나 달(`YYYY-MM`)이다. 이름을 모르는
     * 사건(Polymarket 지정학)은 `raw`로 출처가 준 원래 질문을 그대로 쓴다.
     */
    | {
          readonly kind: 'event';
          readonly topic: EventTopic;
          readonly date: string;
      }
    | {
          readonly kind: 'price';
          readonly series: PriceSeries;
          /** `YYYY-MM-DD`(결과가 정해지는 날). */
          readonly date: string;
      }
    | { readonly kind: 'bond'; readonly series: BondSeries }
    | { readonly kind: 'cftc'; readonly code: string }
    /** 코인 파생: 내재 변동성(DVOL)과 무기한 선물 펀딩비. `asset`은 `BTC`처럼 출처가 준 코드다. */
    | {
          readonly kind: 'crypto';
          readonly metric: 'dvol' | 'funding';
          readonly asset: string;
      }
    /** 알려진 이름이 없는 대상: 출처가 준 질문·이름을 그대로 쓴다. */
    | { readonly kind: 'raw'; readonly text: string };

export type CentralBank = 'bok' | 'boj' | 'ecb';

export type EventTopic = 'shutdown' | 'tariffs';

export type PriceSeries =
    | 'spxWeek'
    | 'spxMonth'
    | 'ndxMonth'
    | 'us10yWeek'
    | 'us10yMonth'
    | 'goldDay'
    | 'goldYear'
    | 'btcYear'
    | 'btcMonthMax';

export type BondSeries = 'T10YIE' | 'T5YIFR' | 'T10Y2Y' | 'T10Y3M';

/** ⓘ에 들어갈 설명의 종류. */
export type TipKind =
    | 'fedFutures'
    | 'prediction'
    | 'breakeven'
    | 'curveSpread'
    | 'cftc'
    | 'dvol'
    | 'funding';

export type OutcomeLabelSpec =
    | {
          readonly kind: 'fed';
          /** 인상은 양수, 동결은 0, 인하는 음수(25bp가 1). */
          readonly steps: number;
          /** 25bp를 넘는 폭이라 `steps`는 최소값. */
          readonly over: boolean;
      }
    /** 목표 범위(%). `fomcAfter` 행의 결과 이름. */
    | {
          readonly kind: 'target';
          readonly lower: number;
          readonly upper: number;
      }
    | {
          readonly kind: 'bounds';
          readonly lower: number | null;
          readonly upper: number | null;
          readonly unit: string;
          /**
           * 같은 사다리의 경계를 이 소수 자릿수로 맞춰 쓴다(`3.9~4.0%`, `4.0~4.1%`). 없으면 있는 그대로다. 사다리
           * 안의 가장 긴 자릿수라서 `buildExpectationsDisplay`가 채우고, 옛 저장 글에는 없다.
           */
          readonly digits?: number;
      }
    /** 예/아니오 시장의 결과. */
    | { readonly kind: 'yesNo'; readonly yes: boolean }
    /** 연간 인하 횟수의 한 칸(`count`번, `orMore`면 그 횟수 이상). */
    | {
          readonly kind: 'count';
          readonly count: number;
          readonly orMore: boolean;
      }
    | { readonly kind: 'raw'; readonly text: string };

/** 한 결과를 막대로 그리는 최소 확률(%). 5%p 단위라 0은 줄을 만들지 않는다. */
export const MIN_BAR_PCT = 5;

export interface OutcomeBarModel {
    readonly id: string;
    readonly label: OutcomeLabelSpec;
    /** 5%p 단위(0~100). */
    readonly pct: number;
    /** 1주 전 값(5%p 단위). 1주 전 기록이 없으면 `null`. */
    readonly weekAgoPct: number | null;
    /** 이어진 작은 구간을 묶은 줄이고 합이 `MIN_BAR_PCT` 미만이다. `pct`는 0이며 화면은 "5% 미만"으로 적는다. */
    readonly belowMin?: true;
    /** 묶은 줄의 1주 전 합이 `MIN_BAR_PCT` 미만이다. `weekAgoPct`는 0이며 화면은 "5% 미만"으로 적는다. */
    readonly weekAgoBelowMin?: true;
}

/** 스칼라 값이 어떤 모양으로 읽히는가. */
export type ScalarKind =
    | 'percent'
    | 'percentPoint'
    | 'netContracts'
    /** 펀딩비: 8시간 정산 한 번당 %(값이 작아 소수 넷째 자리까지 쓴다). */
    | 'fundingRate';

/** 최근 1년 중 이 값이 어디쯤인가("과거 대비 위치"). */
export type ScalarPosition = 'high' | 'mid' | 'low';

export type RowValue =
    | { readonly kind: 'outcomes'; readonly bars: readonly OutcomeBarModel[] }
    | {
          readonly kind: 'scalar';
          readonly scalarKind: ScalarKind;
          readonly value: number;
          readonly weekAgo: number | null;
          readonly position: ScalarPosition | null;
      };

/**
 * 지표 행 옆에 보이는 경제 캘린더 예상치. `comparison`은 예측시장 중심값과 예상치를 견준 결과이고, 구간이 비교하기에
 * 어울리지 않거나 단위가 다르면 `null`이라 예상치 숫자만 보인다.
 */
export interface RowEstimate {
    readonly value: number;
    readonly unit: string;
    readonly comparison: ConsensusComparison | null;
}

export interface ExpectationRowModel {
    readonly id: string;
    readonly meaning: MeaningSpec;
    readonly tip: TipKind;
    readonly sourceKind: ExpectationSourceKind;
    /** 거래가 적은 시장: 화면에서 흐리게 보이고 결론에 쓰지 않는다. */
    readonly thin: boolean;
    /** `sourceKind`가 `futures`일 때만 값이 있다. 예측시장은 "가격에 반영"이라 말할 수 없다. */
    readonly reflection: ExpectationReflection | null;
    readonly value: RowValue;
    /** 이 값을 받은 시각 ISO. */
    readonly asOf: string;
    /** 원본 항목의 `subject`(`cpi-yoy:2026-11`). 캘린더 행과 이어 줄 때 접두사를 읽는다. 금리 선물 줄은 `fomc:<날짜>`다. */
    readonly subject?: string;
    /** 결과가 정해지는 시각 ISO. 모르면 `null`이고 옛 저장 값에는 없다. */
    readonly resolvesAt?: string | null;
    /** 예측시장의 원래 질문 문장. 사건 구역이 이름과 함께 보인다. 다른 출처는 `null`이다. */
    readonly question?: string | null;
    /** 물가·고용 행의 캘린더 예상치. 캘린더가 없거나 맞는 발표가 없으면 생략한다. */
    readonly estimate?: RowEstimate;
}

export type SectionId =
    | 'rates'
    | 'macro'
    | 'prices'
    | 'events'
    | 'bonds'
    | 'positioning'
    | 'crypto';

export interface DisplaySection {
    readonly id: SectionId;
    readonly rows: readonly ExpectationRowModel[];
    /** 행들 중 가장 늦은 `asOf`. */
    readonly asOf: string;
    /** 금리 구역만: 지금 목표 범위(%). */
    readonly currentTarget: {
        readonly lower: number;
        readonly upper: number;
    } | null;
}

/**
 * 첫 화면 세 장. `strongest`는 얇지 않은 줄 중 가장 높은 결과의 확률이 큰 것, `biggestMove`는 1주 전 대비 한 결과의 확률이
 * 가장 크게 바뀐 것, `nearestEvent`는 결과가 가장 먼저 정해지는 큰 일정(금리 결정·물가·고용·GDP)이다. 값을 못 고르면
 * `none`이라 카드 자리는 남고 이유만 보인다(1주 전 기록이 아직 없거나 바뀐 것이 없다).
 */
export interface HeadlineCardModel {
    readonly id: 'strongest' | 'biggestMove' | 'nearestEvent';
    readonly value: HeadlineCardValue;
}

export type HeadlineCardValue =
    | {
          readonly kind: 'outcome';
          readonly meaning: MeaningSpec;
          readonly sourceKind: ExpectationSourceKind;
          readonly label: OutcomeLabelSpec;
          readonly pct: number;
          /** 1주 전 값(5%p 단위). 기록이 없으면 `null`. */
          readonly weekAgoPct: number | null;
          /** 금리 선물 줄에만 값이 있다. */
          readonly reflection: ExpectationReflection | null;
          /** 결과가 정해지는 날 `YYYY-MM-DD`. 모르면 `null`. */
          readonly date: string | null;
      }
    | { readonly kind: 'none'; readonly reason: 'noWeekAgo' | 'noChange' };

export type TitleDirection = 'hike' | 'hold' | 'cut';

/** 제목에 쓰는 사실: 가장 가까운 회의의 가장 높은 결과. */
export interface TitleFact {
    /** 결정일 `YYYY-MM-DD`. */
    readonly meeting: string;
    readonly direction: TitleDirection;
    /** 5%p 단위. */
    readonly pct: number;
    readonly sourceKind: ExpectationSourceKind;
}

export interface TrackRecordModel {
    readonly total: number;
    readonly withinExpected: number;
    readonly outside: number;
    readonly outsideReactionMeasured: number;
    readonly outsideWithBigReaction: number;
}

export interface ExpectationsDisplay {
    /** 구역들의 `asOf` 중 가장 늦은 것. 구역이 없으면 `null`. */
    readonly asOf: string | null;
    readonly headline: readonly HeadlineCardModel[];
    readonly sections: readonly DisplaySection[];
    readonly trackRecord: TrackRecordModel | null;
    readonly titleFact: TitleFact | null;
    /** 한국어 화면을 색인해도 되는가: 금리 구역이 26시간 안이고 구역이 3개 이상. */
    readonly indexable: boolean;
}

/* 입력: 저장소에서 읽은 값. E2의 저장소 모양과 구조가 맞는 최소 필드만 둔다. */

export interface LatestInput {
    readonly asOf: string;
    readonly items: readonly MarketExpectation[];
}

export interface ZqRawInput {
    readonly asOf: string;
    readonly contracts: readonly ZqContractInput[];
}

/** 약 1주 전 스냅샷 한 줄(`ExpectationSnapshotRow`의 일부). */
export interface WeekAgoInput {
    readonly source: ExpectationSource;
    readonly outcomes: readonly ExpectationOutcome[] | null;
    readonly scalar: ExpectationScalar | null;
}

/** 기록된 결과 한 건(`ExpectationOutcomeRecord`의 일부). */
export interface OutcomeRecordInput {
    readonly hitBucket: boolean | null;
    readonly indexReaction: Readonly<
        Record<string, { readonly change: number; readonly unit: 'pct' | 'bp' }>
    > | null;
}

export type LatestByFamily = Readonly<
    Partial<Record<ExpectationFamily, LatestInput | null>>
>;

export interface ExpectationsDisplayInput {
    readonly now: Date;
    /** 코인 파생 구역을 낼지. 생략하면 `CRYPTO_DERIVS_PUBLIC_DISPLAY`를 따른다(테스트는 이 값으로 켜고 끈다). */
    readonly showCryptoDerivs?: boolean;
    readonly latest: LatestByFamily;
    readonly zqRaw: ZqRawInput | null;
    /** 대상(`subject`)별 1주 전 스냅샷. */
    readonly weekAgo: Readonly<Record<string, readonly WeekAgoInput[]>>;
    /** 1주 전 시점의 금리 경로(1주 전 월물로 계산). */
    readonly weekAgoFedPath: FedPathView | null;
    readonly outcomes: readonly OutcomeRecordInput[];
    /**
     * 경제 캘린더의 예정 발표(예상치 포함). 있으면 물가·고용 행 옆에 예상치가 붙는다. 못 읽었거나 생략하면 예상치 없이
     * 그린다(나머지는 그대로). 화면 값은 데이터 캐시에 저장되므로 읽는 쪽(`assembleExpectationsDisplay`)이 캐시 안에서 읽는다.
     */
    readonly calendar?: readonly CalendarEstimateRow[];
}
