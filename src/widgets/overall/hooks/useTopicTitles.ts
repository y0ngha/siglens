import { useTranslations } from 'next-intl';
import {
    isFundKind,
    type InstrumentKind,
} from '@/entities/ticker/lib/fundKind';
import type { PlainTopicId } from '../utils/splitPlainByTopic';

/**
 * 쉬운 글의 주제 제목. 종목 화면의 탭 이름을 그대로 쓴다 — 더 보고 싶으면 같은 이름의 탭으로 가면 된다. 키를 변수로
 * 넘기면 이 화면의 문구 묶음에서 빠지므로(`AnalysisViewToggle` 참고) 하나씩 적는다.
 *
 * @param instrumentKind - 상품 종류. 펀드면 탭 줄(`useSymbolRailLabels`)처럼 기업 주제의 이름이 "펀드"다. 모르면 `undefined`이고
 *   "기업"이다.
 */
export function useTopicTitles(
    instrumentKind: InstrumentKind | undefined
): Record<PlainTopicId, string> {
    const t = useTranslations('shared.symbolTab');
    return {
        chart: t('chart'),
        company: isFundKind(instrumentKind) ? t('fundGroup') : t('company'),
        news: t('news'),
        options: t('options'),
        flows: t('flows'),
        overall: t('overall'),
    };
}
