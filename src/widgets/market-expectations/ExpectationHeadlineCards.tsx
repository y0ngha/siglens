import type { HeadlineCardModel } from '@/entities/market-expectations/lib/displayModel';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { createExpectationText } from '@/widgets/market-expectations/lib/expectationText';
import { ReflectionBadge } from './ReflectionBadge';

interface ExpectationHeadlineCardsProps {
    /**
     * 많아야 3장: 시장이 가장 강하게 믿는 것, 지난 한 주 가장 크게 바뀐 것, 가장 가까운 큰 일정. 1주 전 기록이 없으면
     * 둘째 카드는 이유만 보이고, 오지 않은 큰 일정이 없으면 셋째 카드는 입력에 없다.
     */
    readonly cards: readonly HeadlineCardModel[];
    /** 카드 묶음의 접근성 이름. */
    readonly label: string;
}

/**
 * 페이지 맨 위의 핵심 3장. 카드마다 무엇에 대한 기대인지, 지금 값, 1주 전 값, 선물 줄이면 반영 정도를 보인다.
 * 값을 못 고른 카드(`none`)는 자리를 두고 이유 한 줄만 적는다.
 */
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
                    <p className="text-xs font-medium text-secondary-300">
                        {text.headlineTitle(card.id)}
                    </p>
                    {card.value.kind === 'outcome' ? (
                        <>
                            <p className="mt-2 text-xs text-secondary-400">
                                {text.meaning(card.value.meaning)}
                            </p>
                            <p className="mt-1 text-xl font-semibold text-secondary-50">
                                {text.outcomeLabel(card.value.label)}
                            </p>
                            <p className="font-mono text-2xl font-semibold text-secondary-50 tabular-nums">
                                {card.value.pct}%
                            </p>
                            {card.value.weekAgoPct !== null && (
                                <p className="text-xs text-secondary-400">
                                    {text.weekAgo(`${card.value.weekAgoPct}%`)}
                                </p>
                            )}
                            {card.id === 'nearestEvent' &&
                                card.value.date !== null && (
                                    <p className="text-xs text-secondary-400">
                                        {text.cardDate(card.value.date)}
                                    </p>
                                )}
                            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                                <p className="text-xs text-secondary-400">
                                    {text.sourceTag(card.value.sourceKind)}
                                </p>
                                {card.value.reflection !== null && (
                                    <ReflectionBadge
                                        reflection={card.value.reflection}
                                    />
                                )}
                            </div>
                        </>
                    ) : (
                        <p className="mt-2 text-sm text-secondary-300">
                            {text.headlineNone(card.value.reason)}
                        </p>
                    )}
                </li>
            ))}
        </ul>
    );
}
