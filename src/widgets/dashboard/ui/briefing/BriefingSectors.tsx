/**
 * 브리핑의 섹터 블록 — 강세·약세 섹터 줄과 서술 문장. 줄 라벨은 그날 실제 등락에 맞춘다.
 */
import { useTranslations } from 'next-intl';
import {
    resolveBriefingSectorLine,
    type BriefingSector,
} from '../../utils/briefingSectors';
import { BriefingSectorLine } from './BriefingSectorLine';

interface BriefingSectorsProps {
    leadingSectors: readonly BriefingSector[];
    laggingSectors: readonly BriefingSector[];
    performanceDescription: string;
    /** 섹터 ETF 심볼 → 오늘 등락률(%). 라벨을 실제 등락에 맞춘다(`resolveBriefingSectorLine`). */
    sectorChanges?: ReadonlyMap<string, number>;
}

/**
 * 섹터명 줄이 전부 걸러져도 서술 문장은 남긴다 — 그 문장은 요약 데이터에서 직접 나온
 * 것이라(섹터 한국어명 + 실제 등락률) 근거가 있고 카드에서 가장 정보량이 많은 줄이다.
 * 이 조건을 섹터명 유무와 묶으면 한국 페이지가 제목·테마만 남은 빈 카드가 된다.
 */
export function BriefingSectors({
    leadingSectors,
    laggingSectors,
    performanceDescription,
    sectorChanges,
}: BriefingSectorsProps) {
    const t = useTranslations('widgets.dashboard');
    const leading = resolveBriefingSectorLine(
        leadingSectors,
        'up',
        sectorChanges
    );
    const lagging = resolveBriefingSectorLine(
        laggingSectors,
        'down',
        sectorChanges
    );
    // 키는 리터럴로 부른다(I18N.md#I18-18).
    const leadingLabel =
        leading.label === 'moved'
            ? t('BriefingCard.e1760c')
            : t('BriefingCard.lessFallen');
    const laggingLabel =
        lagging.label === 'moved'
            ? t('BriefingCard.7bd647')
            : t('BriefingCard.lessRisen');
    const isEmpty =
        leadingSectors.length === 0 &&
        laggingSectors.length === 0 &&
        !performanceDescription;
    if (isEmpty) return null;
    return (
        <div className="flex flex-col gap-1">
            {/* "덜 내린·덜 오른" 줄은 방향 색을 쓰지 않는다 — 초록 "덜 내린 섹터"는 오른 것으로 읽힌다. */}
            <BriefingSectorLine
                label={leadingLabel}
                sectors={leading.sectors}
                toneClass={
                    leading.label === 'moved'
                        ? 'text-ui-success-text'
                        : 'text-secondary-200'
                }
            />
            <BriefingSectorLine
                label={laggingLabel}
                sectors={lagging.sectors}
                toneClass={
                    lagging.label === 'moved'
                        ? 'text-ui-danger-text'
                        : 'text-secondary-200'
                }
            />
            {performanceDescription && (
                <p className="text-xs text-secondary-500">
                    {performanceDescription}
                </p>
            )}
        </div>
    );
}
