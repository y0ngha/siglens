import { useTranslations } from 'next-intl';
import { HEADING_SUBSECTION } from '@/shared/lib/typographyStyles';
import { MarkdownText } from '@/shared/ui/MarkdownText';
import { useConclusionTitles } from '../hooks/useConclusionTitles';
import { SectionCard } from '../ui/section/SectionCard';
import { splitConclusion } from '../utils/splitConclusion';

interface IntegratedConclusionProps {
    text: string;
}

/**
 * 축별 요약을 묶어 한 페이지의 최종 결론을 제시하는 focal 섹션. 형제 축 요약과
 * 구분되도록 primary 톤 카드를 쓴다. 본문이 비면 렌더하지 않는다. 세 단락으로 온 결론은 단락마다 제목을 붙인다.
 */
export function IntegratedConclusion({ text }: IntegratedConclusionProps) {
    const t = useTranslations('widgets.overall');
    const titles = useConclusionTitles();
    if (!text) return null;
    const parts = splitConclusion(text);
    return (
        <SectionCard
            headingId="overall-integrated-conclusion-heading"
            title={t('IntegratedConclusion.85f201')}
            tone="focal"
        >
            {parts === null ? (
                <MarkdownText className="text-sm">{text}</MarkdownText>
            ) : (
                <div className="flex flex-col gap-4">
                    {parts.map(part => (
                        <div key={part.id} className="flex flex-col gap-1">
                            <h3 className={HEADING_SUBSECTION}>
                                {titles[part.id]}
                            </h3>
                            <MarkdownText className="text-sm">
                                {part.text}
                            </MarkdownText>
                        </div>
                    ))}
                </div>
            )}
        </SectionCard>
    );
}
