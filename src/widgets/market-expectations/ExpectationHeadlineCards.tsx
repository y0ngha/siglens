import type { HeadlineCardModel } from '@/entities/market-expectations/lib/displayModel';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { createExpectationText } from '@/widgets/market-expectations/lib/expectationText';

interface ExpectationHeadlineCardsProps {
    /** 많아야 3장(금리, 가장 가까운 발표, 기대 인플레이션). 값이 없는 카드는 입력에 없다. */
    readonly cards: readonly HeadlineCardModel[];
    /** 카드 묶음의 접근성 이름. */
    readonly label: string;
}

/** 페이지 맨 위의 핵심 3장. 각 카드는 "무엇에 대한 기대인가"와 가장 높은 결과(또는 값) 하나만 보인다. */
export async function ExpectationHeadlineCards({
    cards,
    label,
}: ExpectationHeadlineCardsProps) {
    if (cards.length === 0) return null;
    const text = await createExpectationText();
    return (
        <ul aria-label={label} className="mt-6 grid gap-3 sm:grid-cols-3">
            {cards.map(card => (
                <li key={card.id} className={`${SURFACE_CARD} p-4`}>
                    <p className="text-xs text-secondary-400">
                        {text.meaning(card.meaning)}
                    </p>
                    {card.value.kind === 'outcome' ? (
                        <>
                            <p className="mt-2 text-xl font-semibold text-secondary-50">
                                {text.outcomeLabel(card.value.label)}
                            </p>
                            <p className="font-mono text-2xl font-semibold text-secondary-50 tabular-nums">
                                {card.value.pct}%
                            </p>
                        </>
                    ) : (
                        <>
                            <p className="mt-2 font-mono text-2xl font-semibold text-secondary-50 tabular-nums">
                                {text.scalarText(
                                    card.value.scalarKind,
                                    card.value.value
                                )}
                            </p>
                            {card.value.position !== null && (
                                <p className="text-xs text-secondary-400">
                                    {text.position(card.value.position)}
                                </p>
                            )}
                        </>
                    )}
                    <p className="mt-2 text-xs text-secondary-400">
                        {text.sourceTag(card.sourceKind)}
                    </p>
                </li>
            ))}
        </ul>
    );
}
