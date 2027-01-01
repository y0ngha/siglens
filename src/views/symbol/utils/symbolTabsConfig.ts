/**
 * 탭 레일(`SymbolTabs`)·브레드크럼(`SymbolLayoutHeader`)·`[symbol]` 레이아웃이 함께 읽는 탭 정의 —
 * 각자 탭 목록을 들면 노출되는 탭과 링크가 갈린다.
 */
import { listingHasFundData } from '@/entities/fund-profile/lib/listingHasFundData';
import {
    type AssetCategory,
    classifyAssetStrict,
} from '@/entities/ticker/lib/assetClassification';
import {
    type InstrumentKind,
    isFundKind,
} from '@/entities/ticker/lib/fundKind';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import {
    type MarketProfileId,
    type TabKey,
} from '@/shared/config/marketProfile/types';
import type { AssetInfo } from '@/shared/lib/types';

/**
 * Single source of truth for the symbol analysis tabs. Kept in a non-`'use client'`
 * module so both the client component (`SymbolTabs`) and server-rendered fallback
 * (`SymbolTabsSkeleton`, used by the RSC layout's PPR shell) can import it without
 * pulling in client-only modules.
 *
 * 라벨은 여기 두지 않는다 — 번역자를 인자로 받는 모듈에서 `t()`를 부르면 추출기가
 * 이 파일을 건너뛴다(`noTranslatorParamCall` 가드). 탭 라벨은 `useSymbolTabLabels`가
 * 리터럴 키로 만든다.
 *
 * 순서: `chart`는 라우트 루트라 첫째, `overall`은 다른 탭을 요약하는 유일한 탭이라 둘째(390px
 * 폭에서 스와이프 없이 보이는 자리), `position`은 마지막이다. 나머지는 예전 상대 순서를 지킨다.
 * URL·canonical·색인 규칙은 순서와 무관하다.
 */
export const TABS = [
    { key: 'chart', hrefBuilder: (s: string) => `/${s}` },
    {
        key: 'overall',
        hrefBuilder: (s: string) => `/${s}/overall`,
    },
    {
        key: 'news',
        hrefBuilder: (s: string) => `/${s}/news`,
    },
    {
        key: 'fundamental',
        hrefBuilder: (s: string) => `/${s}/fundamental`,
    },
    {
        key: 'financials',
        hrefBuilder: (s: string) => `/${s}/financials`,
    },
    {
        key: 'congress',
        hrefBuilder: (s: string) => `/${s}/congress`,
    },
    {
        key: 'flows',
        hrefBuilder: (s: string) => `/${s}/flows`,
    },
    {
        key: 'options',
        hrefBuilder: (s: string) => `/${s}/options`,
    },
    {
        key: 'fear-greed',
        hrefBuilder: (s: string) => `/${s}/fear-greed`,
    },
    {
        key: 'position',
        hrefBuilder: (s: string) => `/${s}/position`,
    },
] as const;

/** `TABS`의 한 항목. */
type SymbolTab = (typeof TABS)[number];

interface RailItemDef {
    readonly key: string;
    /** 이 칸에 묶이는 탭. 순서가 칸 안의 칩 순서이고, 이 종목에서 보이는 첫째가 칸의 목적지다. */
    readonly members: readonly TabKey[];
}

/**
 * 탭 줄(`SymbolTabs`)에만 쓰는 묶음. 주소·`TABS`·`SYMBOL_SUB_TAB_KEYS`·브레드크럼·`CrossLinkCards`·JSON-LD는
 * 지금처럼 탭 하나씩이고, 줄만 여러 탭을 한 칸으로 접는다. 묶음 안의 페이지는 제목 아래 칩 줄
 * (`SymbolTabGroupChips`)로 구성원을 오간다.
 *
 * 배열 순서가 곧 줄 순서다. `position`(내 위치)은 어느 칸에도 없다 — 보유 회원만 내용이 있는 화면이라 줄에서
 * 뺐고, 차트 탭의 보유 요약(`PositionStatusSummary`)이 그 페이지로 잇는다. 주소는 그대로다.
 */
export const RAIL_ITEMS = [
    { key: 'chart', members: ['chart'] },
    { key: 'overall', members: ['overall'] },
    { key: 'news', members: ['news'] },
    { key: 'fear-greed', members: ['fear-greed'] },
    { key: 'company', members: ['fundamental', 'financials'] },
    { key: 'flowGroup', members: ['flows', 'options', 'congress'] },
] as const satisfies readonly RailItemDef[];

/** 탭 줄 한 칸의 키. 라벨은 `useSymbolRailLabels`가 푼다. */
export type RailKey = (typeof RAIL_ITEMS)[number]['key'];

/** 이 종목의 탭 줄 한 칸. */
export interface RailEntry {
    readonly key: RailKey;
    /** 칸의 링크 목적지 — 이 종목에서 보이는 첫 구성원. */
    readonly target: SymbolTab;
    /** 이 종목에서 보이는 구성원 전부(묶음 순서, `target` 포함). */
    readonly tabs: readonly SymbolTab[];
}

/**
 * 보이는 탭 키(`symbolTabKeys`)를 탭 줄 칸으로 접는다. 보이는 구성원이 하나도 없는 칸은 빠진다(코인은 기업·수급
 * 칸이 없다).
 */
export function railEntriesFor(visible: readonly TabKey[]): RailEntry[] {
    const shown = new Set(visible);
    return RAIL_ITEMS.flatMap((item): RailEntry[] => {
        const members: readonly TabKey[] = item.members;
        const tabs = members.flatMap(member =>
            shown.has(member) ? TABS.filter(tab => tab.key === member) : []
        );
        const [target] = tabs;
        return target === undefined ? [] : [{ key: item.key, target, tabs }];
    });
}

/** `current` 탭이 들어 있는 칸. 어느 칸에도 없는 탭(`position`)이거나 이 종목에서 안 보이면 `undefined`. */
export function railEntryOf(
    visible: readonly TabKey[],
    current: TabKey
): RailEntry | undefined {
    return railEntriesFor(visible).find(entry =>
        entry.tabs.some(tab => tab.key === current)
    );
}

/**
 * 탭 목록을 가르는 자산 종류. 확실한 신호(지수 접두사, ETF 목록, `classifyAssetStrict`)를 먼저 보고, 나머지는 서버가 정한
 * 상품 종류(`loadPageInstrumentProfile`)로 펀드인지 가린다: 페이지 본문, 분석 안내, 분석 캐시 키와 같은 값이다. 목록의
 * ETF는 이름을 읽지 못해도 상품 종류가 펀드라(`resolveInstrumentProfile`) 둘이 어긋나지 않는다. 둘 다 모르면 주식으로 본다(전체 탭).
 */
export function assetCategoryOf(
    assetInfo: AssetInfo | null | undefined,
    instrumentKind: InstrumentKind | undefined
): AssetCategory {
    const certain = assetInfo
        ? classifyAssetStrict(assetInfo.symbol, assetInfo.fmpSymbol)
        : 'stock';
    return certain === 'stock' && isFundKind(instrumentKind) ? 'etf' : certain;
}

/** 회사가 아닌 자산(ETF·지수)에서 빼는 탭. 재무제표는 회사의 손익·재무상태표라 ETF·지수에는 영영 없다. */
const COMPANY_ONLY_TABS: ReadonlySet<TabKey> = new Set<TabKey>(['financials']);

/** 이 자산의 탭 줄에서 뺄 탭인가. */
function isHiddenTab(
    key: TabKey,
    profile: MarketProfileId,
    assetCategory: AssetCategory
): boolean {
    if (assetCategory === 'stock') return false;
    if (COMPANY_ONLY_TABS.has(key)) return true;
    // 펀드의 펀더멘털 탭은 펀드 구성과 보수 화면이다. 그 데이터가 없는 상장이면 빈 화면으로 이끌지 않는다.
    return (
        key === 'fundamental' &&
        assetCategory === 'etf' &&
        !listingHasFundData(profile)
    );
}

/**
 * Tabs visible for a given market profile, in canonical order.
 *
 * `assetCategory`가 `stock`이 아니면(ETF·지수) 회사 전용 탭(재무제표)을 뺀다. 미국 ETF는 미국 주식 프로필을
 * 그대로 쓰므로 프로필만으로는 갈리지 않는다 — 예전에는 SPY의 재무제표 탭이 "재무 데이터를 일시적으로 불러올 수
 * 없어요"라는 거짓 장애 안내를 보였다. 판정은 `assetCategoryOf`가 한다.
 *
 * 한국 상장 펀드는 펀더멘털(펀드) 탭도 뺀다. 구성과 보수를 주는 공급자가 없다(`listingHasFundData`). 뺀 탭도 주소로 들어오면
 * 페이지는 열린다. 그때 탭 줄에는 켜진 칸이 없다.
 */
export function tabsFor(
    profile: MarketProfileId,
    assetCategory: AssetCategory
): (typeof TABS)[number][] {
    const allowed = new Set(getDescriptor(profile).tabs);
    return TABS.filter(
        t => allowed.has(t.key) && !isHiddenTab(t.key, profile, assetCategory)
    );
}

/**
 * 이 종목의 탭 레일에 보이는 탭 키. 페이지가 `CrossLinkCards`(`tabKeys`)에 넘겨 레일과 하단 링크가 같은 탭을
 * 말하게 한다. `instrumentKind`는 페이지와 레이아웃이 `loadPageInstrumentProfile`로 읽은 값이다.
 */
export function symbolTabKeys(
    profile: MarketProfileId,
    assetInfo: AssetInfo | null | undefined,
    instrumentKind: InstrumentKind | undefined
): TabKey[] {
    return tabsFor(profile, assetCategoryOf(assetInfo, instrumentKind)).map(
        tab => tab.key
    );
}

/** 차트(종목 루트 `/{T}`)를 뺀 하위 탭 — 브레드크럼에서 종목명 다음 셋째 마디가 되는 탭들. */
export type SymbolSubTabKey = Exclude<TabKey, 'chart'>;

function isSubTabKey(key: TabKey): key is SymbolSubTabKey {
    return key !== 'chart';
}

/** `TABS` 순서 그대로의 하위 탭 키. */
export const SYMBOL_SUB_TAB_KEYS: readonly SymbolSubTabKey[] = TABS.map(
    tab => tab.key
).filter(isSubTabKey);

const SYMBOL_SUB_TAB_KEY_SET: ReadonlySet<string> = new Set<string>(
    SYMBOL_SUB_TAB_KEYS
);

function isSubTabSegment(segment: string): segment is SymbolSubTabKey {
    return SYMBOL_SUB_TAB_KEY_SET.has(segment);
}

/**
 * `useSelectedLayoutSegment()`가 돌려준 세그먼트가 하위 탭이면 그 키, 아니면 null —
 * 차트(`null`)나 알 수 없는 세그먼트면 브레드크럼 셋째 마디를 그리지 않는다.
 */
export function subTabOfSegment(
    segment: string | null
): SymbolSubTabKey | null {
    return segment !== null && isSubTabSegment(segment) ? segment : null;
}
