import type { QuoteRow } from '@/entities/market-article/model';
import { formatSymbolLabel } from '@/entities/ticker/lib/ticker';
import { cn } from '@/shared/lib/cn';
import {
    formatPrefixedMoney,
    formatSignedPercent,
    signColorClass,
} from '@/shared/lib/priceFormat';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

export interface QuoteTableLabels {
    /** 스크린리더용 표 이름. 보이는 제목은 호출부 섹션 제목이 맡는다. */
    readonly caption: string;
    readonly name: string;
    readonly price: string;
    readonly change: string;
    /**
     * "전 거래일 같은 시각 대비" 열의 머리글. 스냅샷 v2에서만 있다 — 값이 있는 행이 하나라도 있고 이 라벨이 있을 때만
     * 열을 그린다(v1 글은 열이 없다).
     */
    readonly vsSameTime?: string;
}

interface QuoteTableProps {
    readonly labels: QuoteTableLabels;
    readonly rows: readonly QuoteRow[];
    /** 가격 앞에 붙일 기호(`$`). */
    readonly currencySymbol: string;
    /** 이름을 종목 페이지(`/XLK`)로 잇는가. 금 선물처럼 종목 페이지가 없는 행은 `false`. */
    readonly linkSymbols: boolean;
    /** 심볼별 가격 앞 기호. 없으면 모든 행에 `currencySymbol`을 쓴다(지수 포인트·원화 환율이 섞인 표는 호출부가 가른다). */
    readonly currencyFor?: (symbol: string) => string;
    /** 가격의 소수 자릿수. 기본 2(달러), 원화 종가처럼 소수 단위가 없는 표는 0. */
    readonly priceFractionDigits?: number;
    /**
     * 이름 옆에 종목 코드(`(091160.KS)`)를 붙이는가. 코드가 독자에게 뜻이 없는 표(코스피 업종 ETF)는 `false`다.
     * 기본값은 `linkSymbols`를 따른다: 종목 페이지로 잇는 행의 코드(`XLK`)는 실제 티커라 뜻이 있고, 잇지 않는 행(환율 `USDKRW`,
     * 선물 `KS200FUT`·`ES=F`, 금 `GCUSD`)의 코드는 내부 표기라 독자에게 뜻이 없다.
     */
    readonly showSymbolCode?: boolean;
}

/** 제목의 등락(`나스닥 0.16% 상승`)과 같은 소수 둘째 자리다. 표와 제목의 숫자가 갈리지 않게 한다. */
const CHANGE_FRACTION_DIGITS = 2;
const CELL = 'px-3 py-2.5';
const NUMERIC_CELL = cn(CELL, 'text-right font-mono tabular-nums');

/** 가격 0은 조회 실패의 신호다(`QuotePrice`와 같다) — `$0`으로 그리지 않고 `-`로 둔다. */
function isMissingQuote(row: QuoteRow): boolean {
    return row.price === 0;
}

/**
 * 시세 표(섹터 ETF, 금). 지수는 카드(`IndexCard`)를 쓰고 이 표는 쓰지 않는다.
 *
 * 등락률은 색과 함께 부호 글자(`+`, `-`)로도 방향을 말한다(색만으로 전달하지 않는다).
 * 서버 렌더라 JS 없는 크롤러도 표 전체를 읽는다.
 */
export function QuoteTable({
    labels,
    rows,
    currencySymbol,
    linkSymbols,
    currencyFor,
    priceFractionDigits,
    showSymbolCode = linkSymbols,
}: QuoteTableProps) {
    // 값이 하나도 없는 열은 그리지 않는다 — 전부 `-`인 열은 정보가 없다.
    const showSameTime =
        labels.vsSameTime !== undefined &&
        rows.some(row => row.vsPrevSameTimePct !== undefined);
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-72 text-sm">
                <caption className="sr-only">{labels.caption}</caption>
                <thead>
                    <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {labels.name}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-right font-medium')}
                        >
                            {labels.price}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-right font-medium')}
                        >
                            {labels.change}
                        </th>
                        {showSameTime && (
                            <th
                                scope="col"
                                className={cn(CELL, 'text-right font-medium')}
                            >
                                {labels.vsSameTime}
                            </th>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => {
                        const label = showSymbolCode
                            ? formatSymbolLabel(row.symbol, row.nameKo)
                            : row.nameKo;
                        const missing = isMissingQuote(row);
                        return (
                            <tr
                                key={row.symbol}
                                className="border-b border-secondary-700 last:border-b-0"
                            >
                                <th
                                    scope="row"
                                    className={cn(
                                        CELL,
                                        'text-left font-normal text-secondary-100'
                                    )}
                                >
                                    {linkSymbols ? (
                                        <Link
                                            href={`/${row.symbol}`}
                                            prefetch={false}
                                            className="tap-target rounded text-primary-300 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                                        >
                                            {label}
                                        </Link>
                                    ) : (
                                        label
                                    )}
                                </th>
                                <td
                                    className={cn(
                                        NUMERIC_CELL,
                                        'text-secondary-100'
                                    )}
                                >
                                    {missing
                                        ? '-'
                                        : formatPrefixedMoney(
                                              row.price,
                                              currencyFor?.(row.symbol) ??
                                                  currencySymbol,
                                              priceFractionDigits
                                          )}
                                </td>
                                <td
                                    className={cn(
                                        NUMERIC_CELL,
                                        missing
                                            ? 'text-secondary-400'
                                            : signColorClass(row.changePct)
                                    )}
                                >
                                    {missing
                                        ? '-'
                                        : formatSignedPercent(
                                              row.changePct,
                                              CHANGE_FRACTION_DIGITS
                                          )}
                                </td>
                                {showSameTime && (
                                    <td
                                        className={cn(
                                            NUMERIC_CELL,
                                            row.vsPrevSameTimePct === undefined
                                                ? 'text-secondary-400'
                                                : signColorClass(
                                                      row.vsPrevSameTimePct
                                                  )
                                        )}
                                    >
                                        {row.vsPrevSameTimePct === undefined
                                            ? '-'
                                            : formatSignedPercent(
                                                  row.vsPrevSameTimePct,
                                                  CHANGE_FRACTION_DIGITS
                                              )}
                                    </td>
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
