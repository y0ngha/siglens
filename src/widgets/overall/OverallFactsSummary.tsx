import type {
    OverallAnalysisResponse,
    OverallScenario,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { HEADING_SUBSECTION } from '@/shared/lib/typographyStyles';
import { useConclusionTitles } from './hooks/useConclusionTitles';
import { splitConclusion } from './utils/splitConclusion';

interface OverallFactsSummaryProps {
    symbol: string;
    analysis: OverallAnalysisResponse;
}

const SCENARIO_LABEL: Record<OverallScenario['name'], string> = {
    bullish: 'scenario.bullish',
    neutral: 'scenario.neutral',
    bearish: 'scenario.bearish',
};

/**
 * 종합 분석의 결정적 텍스트를 크롤 가능한 SSR HTML로 노출한다. 종합 탭의 Suspense
 * fallback으로 쓰인다 — `OverallContent`는 이제 서버에서 렌더되므로(`useUrlSearchParam`)
 * 이 경로는 서버 렌더가 suspend하는 예외에서만 HTML에 남는 안전망이다.
 *
 * 노출 필드: headlineKo(헤드라인), integratedConclusionKo(4축 종합 결론),
 * scenarios[](강세·중립·약세 시나리오 — 조건·가격대), riskFactorsKo[](위험 요인).
 * 이 텍스트는 OverallContent가 done 상태에서 렌더하는 내용과 동일하므로
 * 클로킹이 아니다 — hydration 전에 같은 텍스트가 노출될 뿐이다.
 */
export function OverallFactsSummary({
    symbol,
    analysis,
}: OverallFactsSummaryProps) {
    const t = useTranslations('widgets.overall');
    const tLabel = useTranslations('shared.enumLabel');
    const titles = useConclusionTitles();
    const conclusion = splitConclusion(analysis.integratedConclusionKo);
    return (
        <section
            aria-label={t('OverallFactsSummary.sectionLabel', { v0: symbol })}
            className="space-y-4"
        >
            <h2 className="sr-only">
                {t('OverallFactsSummary.9a8ae8', { v0: symbol })}
            </h2>
            <p className="text-sm leading-relaxed text-secondary-300">
                {analysis.headlineKo}
            </p>
            {conclusion === null ? (
                <p className="text-sm leading-relaxed text-secondary-400">
                    {analysis.integratedConclusionKo}
                </p>
            ) : (
                conclusion.map(part => (
                    <div key={part.id} className="space-y-1">
                        <h3 className={HEADING_SUBSECTION}>
                            {titles[part.id]}
                        </h3>
                        <p className="text-sm leading-relaxed text-secondary-400">
                            {part.text}
                        </p>
                    </div>
                ))
            )}
            {analysis.scenarios.length > 0 && (
                <ul className="space-y-2">
                    {analysis.scenarios.map(scenario => (
                        <li
                            key={scenario.name}
                            className="text-sm text-secondary-400"
                        >
                            <span className="font-medium text-secondary-300">
                                {tLabel(SCENARIO_LABEL[scenario.name])}:
                            </span>{' '}
                            {scenario.triggerConditionKo}:{' '}
                            {scenario.priceRangeKo}
                        </li>
                    ))}
                </ul>
            )}
            {analysis.riskFactorsKo.length > 0 && (
                <ul className="space-y-1">
                    {analysis.riskFactorsKo.map(risk => (
                        <li key={risk} className="text-sm text-secondary-400">
                            {risk}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
