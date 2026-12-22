import { useTranslations } from 'next-intl';
import type { ConclusionPartId } from '../utils/splitConclusion';

/** 종합 결론 세 단락의 제목. 키를 변수로 넘기면 이 화면의 문구 묶음에서 빠져 하나씩 적는다(`useTopicTitles`와 같다). */
export function useConclusionTitles(): Record<ConclusionPartId, string> {
    const t = useTranslations('widgets.overall.IntegratedConclusion');
    return {
        verdict: t('verdict'),
        evidence: t('evidence'),
        change: t('change'),
    };
}
