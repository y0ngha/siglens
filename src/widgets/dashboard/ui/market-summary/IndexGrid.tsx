/**
 * 시장 요약 패널의 지수 카드 그리드.
 */
import type { MarketIndexData } from '@y0ngha/siglens-core';
import type { ClientDashboardScope } from '@/shared/config/dashboardScope';
import { quotePrefixFor } from '@/shared/lib/priceFormat';
import { INDEX_GRID_CLASS } from '../../utils/marketGridClasses';
import { IndexCard } from './IndexCard';

interface IndexGridProps {
    indices: readonly MarketIndexData[];
    scope: ClientDashboardScope;
}

/**
 * 지수 카드는 링크가 아닌 정보 카드라 경계 없는 면이다(DESIGN.md#DS-20). 누르는 섹터 카드와 모양으로 갈린다.
 * 지수 값은 포인트라 통화 기호를 붙이지 않는다(`^`로 시작하는 공급자 심볼). 환율·ETF는
 * 그 시장의 통화를 쓴다.
 */
export function IndexGrid({ indices, scope }: IndexGridProps) {
    return (
        <div className={INDEX_GRID_CLASS}>
            {indices.map(index => (
                <IndexCard
                    key={index.fmpSymbol}
                    data={index}
                    currencySymbol={quotePrefixFor(
                        index.fmpSymbol,
                        scope.currencySymbol
                    )}
                    // 지수는 이름이 먼저다. `GSPC`·`IXIC` 같은 공급자 코드는 읽는 사람에게 뜻이 없어
                    // 이름(S&P 500, 나스닥 종합)을 주 제목으로, 코드를 작은 보조 글자로 둔다.
                    tickerIsReadable={false}
                />
            ))}
        </div>
    );
}
