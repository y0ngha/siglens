import type { ExpectationRowModel } from '@/entities/market-expectations/lib/displayModel';
import { InfoTooltip } from '@/shared/ui/InfoTooltip';
import { createExpectationText } from '@/widgets/market-expectations/lib/expectationText';
import { ProbabilityBars } from './ProbabilityBars';
import { ReflectionBadge } from './ReflectionBadge';

interface ExpectationRowProps {
    readonly row: ExpectationRowModel;
}

/**
 * 시장 기대 한 줄: 무엇에 대한 기대인지(뜻과 ⓘ), 값(확률 막대 또는 숫자), 1주 전 값, 출처 이름.
 *
 * - 출처 이름은 항상 보인다: 금리 선물과 예측시장은 말할 수 있는 범위가 다르다(`sourceKind`).
 * - `ReflectionBadge`는 `futures`일 때만. 예측시장 행은 판정 없이 확률만 보인다.
 * - 거래가 적은 행(`thin`)은 흐리게 그리고 "거래가 적어요"를 적는다. 베팅 사이트 링크는 두지 않는다.
 */
export async function ExpectationRow({ row }: ExpectationRowProps) {
    const text = await createExpectationText();
    const meaning = text.meaning(row.meaning);
    const showReflection =
        row.sourceKind === 'futures' && row.reflection !== null;
    return (
        <li className="border-t border-secondary-700 py-4 first:border-t-0">
            <div className="flex flex-wrap items-center gap-x-1">
                <h3 className="text-sm font-medium text-secondary-100">
                    {meaning}
                </h3>
                <InfoTooltip label={text.tipLabel(meaning)}>
                    <p className="text-secondary-200">{text.tip(row.tip)}</p>
                </InfoTooltip>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-xs text-secondary-400">
                    {text.sourceTag(row.sourceKind)}
                </p>
                {showReflection && row.reflection !== null && (
                    <ReflectionBadge reflection={row.reflection} />
                )}
                {row.thin && (
                    <p className="text-xs text-secondary-400">{text.thin()}</p>
                )}
            </div>
            {row.value.kind === 'outcomes' ? (
                <ProbabilityBars
                    muted={row.thin}
                    bars={row.value.bars.map(bar => ({
                        id: bar.id,
                        label: text.outcomeLabel(bar.label),
                        pct: bar.pct,
                        pctText: bar.belowMin === true ? text.belowMin() : null,
                        weekAgo:
                            bar.weekAgoPct === null
                                ? null
                                : text.weekAgo(
                                      bar.weekAgoBelowMin === true
                                          ? text.belowMin()
                                          : `${bar.weekAgoPct}%`
                                  ),
                    }))}
                />
            ) : (
                <div className="mt-2">
                    <p
                        className={
                            row.thin
                                ? 'font-mono text-lg text-secondary-400 tabular-nums'
                                : 'font-mono text-lg text-secondary-100 tabular-nums'
                        }
                    >
                        {text.scalarText(row.value.scalarKind, row.value.value)}
                    </p>
                    {row.value.weekAgo !== null && (
                        <p className="mt-0.5 text-xs text-secondary-400">
                            {text.weekAgo(
                                text.scalarText(
                                    row.value.scalarKind,
                                    row.value.weekAgo
                                )
                            )}
                        </p>
                    )}
                    {row.value.position !== null && (
                        <p className="mt-0.5 text-xs text-secondary-400">
                            {text.position(row.value.position)}
                        </p>
                    )}
                </div>
            )}
        </li>
    );
}
