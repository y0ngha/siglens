/**
 * 브리핑이 지목한 섹터명을 이 시장의 실제 섹터로 거르는 순수 헬퍼.
 */
import type { MarketSectorData } from '@y0ngha/siglens-core';
import type { ClientDashboardScope } from '@/shared/config/dashboardScope';

/** 화이트리스트를 통과한 섹터. 표시 문자열은 `symbol`로 카탈로그에서 다시 찾는다. */
export interface BriefingSector {
    symbol: string;
    name: string;
}

/**
 * 브리핑이 지목한 섹터명 중 **이 시장에 실제로 존재하는 것만** 남긴다.
 *
 * 프롬프트가 섹터 행을 `한국어명 (티커)`로 싣고 "목록 밖 이름을 쓰지 말라"고 못박지만
 * 모델 출력이라 규칙 준수가 보증은 아니다. 화면 앞단에서 한 번 더 거른다.
 *
 * `leadingSectors`/`laggingSectors`는 티커가 아니라 **표시용 한국어명**이다. 심볼로
 * 비교하면 정상 출력이 전부 걸러진다.
 *
 * 허용 목록은 `sectorEtfs`뿐이다 — 모델에 준 섹터 행이 이 배열로만 만들어진다.
 * `signalSectors`를 합치면 상장 ETF가 없는 미국 가상 테마(양자·우주)가 통과해,
 * 이 가드가 막으려던 "지어낸 이름"이 새어 들어온다.
 *
 * 이름이 아니라 **심볼을 함께 돌려준다.** 이름을 그대로 내보내면 영어 페이지에서
 * 번역된 문장 옆에 한국어 섹터명이 붙는다. 번역하면 `koreanName` 기준 비교가 깨지므로
 * 표시는 심볼로 카탈로그에서 다시 찾는다.
 */
export function filterKnownSectors(
    names: readonly string[],
    scope: ClientDashboardScope
): BriefingSector[] {
    const symbolByName = new Map(
        scope.sectorEtfs.map(sector => [sector.koreanName, sector.symbol])
    );
    return names.flatMap(name => {
        const symbol = symbolByName.get(name);
        return symbol === undefined ? [] : [{ symbol, name }];
    });
}

/** 섹터 줄의 방향. 브리핑의 `leadingSectors`는 `up`, `laggingSectors`는 `down`이다. */
export type BriefingSectorDirection = 'up' | 'down';

/**
 * 섹터 줄 라벨. `moved`는 "상승 섹터·하락 섹터", `lessMoved`는 그 방향으로 움직인 섹터가 하나도 없는 날의
 * "덜 내린 섹터·덜 오른 섹터"다.
 */
export interface BriefingSectorLineView {
    readonly label: 'moved' | 'lessMoved';
    readonly sectors: readonly BriefingSector[];
}

/**
 * 브리핑이 고른 섹터 줄을 오늘 실제 등락과 맞춘다. 순수 함수다.
 *
 * 모델은 "가장 약한 섹터"를 `laggingSectors`에 담는데, 전 섹터가 오른 날에도 그 줄이 "하락 섹터"로 찍혀
 * 오른 섹터를 하락이라 부르는 화면이 됐다(2026-12 한국 시장 실측). 문구는 core 프롬프트 산출이라 여기서는
 * 라벨과 목록만 고친다.
 *
 * - 등락을 아는 섹터가 하나도 없으면(시세 조회 실패) 모델 출력과 기본 라벨 그대로다.
 * - 그 방향으로 움직인 섹터가 하나라도 있으면 기본 라벨로 두고, 반대로 움직였다고 확인된 섹터만 뺀다.
 * - 그 방향으로 움직인 섹터가 하나도 없으면 목록은 그대로 두고 라벨을 `lessMoved`로 바꾼다.
 */
export function resolveBriefingSectorLine(
    sectors: readonly BriefingSector[],
    direction: BriefingSectorDirection,
    changes: ReadonlyMap<string, number> | undefined
): BriefingSectorLineView {
    const movedThisWay = (change: number): boolean =>
        direction === 'up' ? change > 0 : change < 0;
    const known = sectors.filter(sector => changes?.has(sector.symbol));
    if (changes === undefined || known.length === 0) {
        return { label: 'moved', sectors };
    }
    const anyMoved = known.some(sector =>
        movedThisWay(changes.get(sector.symbol) ?? 0)
    );
    if (!anyMoved) return { label: 'lessMoved', sectors };
    return {
        label: 'moved',
        sectors: sectors.filter(sector => {
            const change = changes.get(sector.symbol);
            return change === undefined || movedThisWay(change);
        }),
    };
}

/**
 * 섹터 ETF 심볼 → 오늘 등락률. 시세 조회에 실패한 섹터(가격 0 — `QuotePrice`가 "-"로 그리는 값)는 뺀다. 순수 함수다.
 * 실패한 섹터의 등락률 0을 보합으로 읽으면 "내린 섹터가 없다"로 판정해 라벨을 잘못 바꾼다.
 */
export function sectorChangesOf(
    sectors: Iterable<MarketSectorData>
): ReadonlyMap<string, number> {
    return new Map(
        [...sectors]
            .filter(sector => sector.price !== 0)
            .map(sector => [sector.symbol, sector.changesPercentage])
    );
}
