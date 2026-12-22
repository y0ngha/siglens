'use client';

import { useTranslations } from 'next-intl';
import { useAuthReturnHref } from '@/shared/hooks/useAuthReturnHref';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { splitParagraphs } from '@/shared/lib/splitParagraphs';
import { LocaleLink } from './LocaleLink';
import { MoreDetails } from './MoreDetails';
import { PlainSectionList, type PlainSection } from './PlainSectionList';

/** 이보다 짧은 글은 접지 않는다 — 두 문단을 접으면 숨는 것보다 누르는 수고가 크다. */
const MIN_PARAGRAPHS_TO_FOLD = 3;

interface PlainAnalysisViewProps {
    /** 평이화 산문. 문단은 빈 줄로 구분된다. */
    text: string;
    /**
     * 티어 게이트로 가려진 정보가 있는지. 비어 있지 않으면 하단에 잠금 안내를 붙인다.
     *
     * 원본 뷰는 필드별 잠금 카드로 이걸 표현하지만 쉽게보기에는 카드가 없다.
     * 안내를 빠뜨리면 무료 사용자는 산문이 원본보다 부실하다고만 느끼고, 잠긴 항목이
     * 있다는 사실 자체를 알 수 없다.
     */
    hasLockedDetails: boolean;
    /**
     * 잠금 안내에서 가입 링크를 뺀다. 같은 화면 위쪽에 가입 주 버튼이 이미 있을 때(종목 화면의 비회원) 켠다 —
     * 가입 요청이 한 화면에 겹치지 않게 한다. 안내 문장은 그대로 남아 잠긴 항목이 있다는 사실은 알린다.
     */
    hideSignupCta?: boolean;
    /** 주제별로 나눈 글. 주면 `text` 대신 주제마다 제목과 첫 문장을 보이고 나머지를 접는다. */
    sections?: readonly PlainSection[] | null;
    /** 첫 문단만 펼치고 나머지를 접는다. 같은 화면 위쪽에 핵심이 이미 있는 자리(차트 탭)가 쓴다. */
    foldRest?: boolean;
    /** 원본보기로 전환. pill과 같은 전역 상태를 바꾼다. */
    onShowRaw: () => void;
    className?: string;
}

interface PlainParagraphsProps {
    paragraphs: readonly string[];
}

function PlainParagraphs({ paragraphs }: PlainParagraphsProps) {
    return (
        <div className="flex flex-col gap-3">
            {paragraphs.map((paragraph, index) => (
                <p
                    // 문단은 AI 텍스트를 분할한 정적 목록이라 정체성이 없고 재정렬되지 않는다.
                    // react-doctor-disable-next-line react-doctor/no-array-index-as-key
                    key={index}
                    className="text-sm leading-7 text-secondary-200"
                >
                    {paragraph}
                </p>
            ))}
        </div>
    );
}

/**
 * 평이화된 분석문을 문단으로 렌더한다. 주제별로 나눈 글(`sections`)이나 접기(`foldRest`)를 주면 그 모양으로 낸다.
 *
 * 마크다운을 파싱하지 않는다 — 프롬프트가 마크다운을 금지하고, 가드를 통과한
 * 산출물은 평문 문단이다. 렌더러를 끼우면 모델이 실수로 흘린 `**`가 굵게 표시되어
 * 오히려 규칙 위반을 감춘다.
 */
export function PlainAnalysisView({
    text,
    hasLockedDetails,
    hideSignupCta = false,
    sections = null,
    foldRest = false,
    onShowRaw,
    className,
}: PlainAnalysisViewProps) {
    const t = useTranslations('widgets.analysis.viewToggle');
    const signupHref = useAuthReturnHref('/signup');
    const paragraphs = splitParagraphs(text);

    if (paragraphs.length === 0) return null;

    const isFolded = foldRest && paragraphs.length >= MIN_PARAGRAPHS_TO_FOLD;
    const [opening, ...rest] = paragraphs;
    const prose = isFolded ? (
        <>
            <PlainParagraphs paragraphs={[opening]} />
            <MoreDetails label={t('fullText')}>
                <PlainParagraphs paragraphs={rest} />
            </MoreDetails>
        </>
    ) : (
        <PlainParagraphs paragraphs={paragraphs} />
    );

    return (
        <div className={cn('flex flex-col gap-4', className)}>
            {sections === null ? (
                prose
            ) : (
                <PlainSectionList sections={sections} />
            )}

            {hasLockedDetails && (
                // 누르는 것이 아닌 안내 상자라 경계선을 두지 않는다(DESIGN.md#DS-20). 경계는 안의 가입 링크(테두리)에만 있다.
                <div className="flex flex-col gap-2 rounded-lg bg-secondary-900/50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-secondary-400">
                        {t('lockedNotice')}
                    </p>
                    {/*
                     * 기본값이 쉽게보기라 무료 사용자 대부분이 이 화면에 먼저 닿는다.
                     * 원본 뷰의 가입 유도 카드가 여기엔 없으므로, 안내만 남기면
                     * 전환 경로가 "원본으로 전환" 한 단계 뒤로 밀린다(리뷰 라운드 1
                     * 권고). 링크를 같은 줄에 둔다.
                     */}
                    {/*
                     * 모바일에서는 전체 너비다. `flex-wrap`으로 두던 때는 안내
                     * 문구가 접히면서 버튼만 왼쪽에 덩그러니 남아, 카드 안쪽
                     * 우측이 비는 어긋난 배치가 됐다(실증 스크린샷). 좁은 화면은
                     * 세로로 쌓고 넓어지면 한 줄로 돌아간다.
                     */}
                    {!hideSignupCta && (
                        <LocaleLink
                            href={signupHref}
                            // 가입 페이지로 가는 잠긴 요소 클릭 — 가입 퍼널의 게이트다.
                            onClick={() =>
                                trackFunnelEvent('gate_clicked', {
                                    gate: 'locked_detail',
                                })
                            }
                            // 테두리다. 같은 화면 위쪽 "한눈에 보기" 카드의 "가입하고 가격대 보기"가 채움 주 버튼이라
                            // 이 링크까지 채우면 한 화면에 주 버튼이 둘이 된다(DESIGN.md#DS-20).
                            className={cn(
                                BUTTON_OUTLINE,
                                'min-h-11 w-full px-3 text-xs whitespace-nowrap sm:w-auto'
                            )}
                        >
                            {t('lockedCta')}
                        </LocaleLink>
                    )}
                </div>
            )}

            <button
                type="button"
                onClick={onShowRaw}
                /*
                 * 모서리와 너비를 위 잠금 안내 카드에 맞춘다. `rounded`(4px)와
                 * `rounded-lg`(8px)가 섞여 있었고, 안내는 전체 너비인데 이 버튼만
                 * `self-start`라 우측이 어긋나 보였다.
                 */
                className={cn(
                    'border-border-control text-secondary-300 hover:border-primary-500 hover:text-secondary-100',
                    'focus-visible:ring-primary-500 min-h-11 w-full cursor-pointer touch-manipulation rounded-lg border px-3 py-2 text-xs font-medium transition-colors focus-visible:ring-1 focus-visible:outline-none sm:w-auto sm:self-start'
                )}
            >
                {t('cta')}
            </button>
        </div>
    );
}
