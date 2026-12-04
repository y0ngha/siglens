import { cn } from '@/shared/lib/cn';

interface GuidePageHeaderProps {
    readonly title: string;
    /** 제목 아래 한 단락. 없으면 머리 아래 여백도 두지 않는다(뒤따르는 안내 상자가 자기 여백을 가진다). */
    readonly intro?: string;
}

/**
 * 가이드 허브·분류 허브·안내 페이지의 머리. 이 페이지들에서 h1은 여기서만 나온다 — 목록 절은 h2,
 * 카드 제목은 h3라, 검색엔진과 스크린리더의 제목 탐색이 이 h1 하나를 페이지 주제로 읽는다.
 * 두 번째 h1이 생기면 주제가 둘로 갈려 읽히므로 페이지 테스트(`GuidePages.test`)가 h1을 제목으로 단언한다.
 */
export function GuidePageHeader({ title, intro }: GuidePageHeaderProps) {
    return (
        <header
            className={cn('max-w-2xl', intro !== undefined && 'pb-8 sm:pb-10')}
        >
            {/* h1 위 영문 눈썹("CHART GUIDE")은 뺐다 — 한국어 화면에 뜻 없는 영문 대문자 표식이었고, 위의
                브레드크럼이 이미 "차트 가이드"를 말한다. */}
            <h1 className="text-3xl font-bold tracking-tight text-secondary-50 sm:text-4xl">
                {title}
            </h1>
            {intro === undefined ? null : (
                <p className="mt-4 text-[15px] leading-7 text-secondary-300 sm:text-base">
                    {intro}
                </p>
            )}
        </header>
    );
}
