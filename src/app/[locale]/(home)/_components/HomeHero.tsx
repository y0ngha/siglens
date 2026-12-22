import { SymbolSearchPanel } from '@/features/ticker-search/ui/SymbolSearchPanel';
import type { Locale } from '@/shared/i18n/locales';
import { BUTTON_CHIP, LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { brandIntroName, SYMBOLS_PATH } from '@/shared/lib/seo';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { HeroIllustration } from '@/widgets/home/HeroIllustration';

/** 히어로 문구. i18n 추출기가 `page.tsx`의 `t()` 호출로 키를 수집하므로 번역은 페이지가 맡는다. */
export interface HomeHeroCopy {
    /** H1 첫 구절 — 종목 하나를 넣으면 무엇을 얻는지 한 문장으로 말한다. 둘째 구절은 로케일 브랜드명이다. */
    readonly headline: string;
    /** 검색 아래 소개 한 문장(보조지표 개수가 들어간 문장, 개수 0이면 숫자 없는 변형). 제목을 되풀이하지 않는다. */
    readonly intro: string;
    /** 인기 종목 칩 줄의 이름표. */
    readonly popularLabel: string;
    /** 칩 줄 끝의 `/symbols` 링크 글자. */
    readonly popularAll: string;
}

/** 검색 아래 칩 하나. 이름은 페이지가 로케일에 맞게 찾아 넘긴다. */
export interface HomeHeroPopularItem {
    readonly symbol: string;
    readonly name: string;
}

interface HomeHeroProps {
    readonly locale: Locale;
    readonly copy: HomeHeroCopy;
    readonly popular: readonly HomeHeroPopularItem[];
    /**
     * 히어로 바로 아래에 종목 카드가 서는가. 참이면 모바일(`sm` 미만)에서 인기 종목 칩과 소개 문장을 감춘다 — 카드 위의
     * 이름표가 같은 종목으로 가는 칩이고, 그 자리만큼 카드가 올라와 첫 화면에서 실제 결과가 보인다.
     */
    readonly hasCardsBelow?: boolean;
}

/**
 * 홈 히어로 — H1, 종목 검색(최근 검색 칩 포함), 인기 종목 칩, 소개 한 문장, 일러스트(이 순서).
 *
 * 홈에 온 사람이 기대하는 한 가지는 "내 종목 찾기"다. 그래서 검색이 제목 바로 아래에 오고 채움 모양의
 * "검색"을 가진 유일한 컨트롤이다. 처음 온 사람이 무엇을 칠지 몰라도 누를 것이 있게 검색 바로 아래에 인기 종목
 * 칩을 둔다(테두리, 이동). 소개 문장은 검색 뒤로 내려도 서버 HTML에 그대로 있다(크롤러용 본문 유지).
 * 시그렌즈 AI 입구는 헤더의 "AI에게 묻기"가 맡는다 — 히어로에 두 번째 입구를 두지 않는다.
 *
 * 서버 컴포넌트다. 문구는 이미 번역된 문자열로 받아 이 컴포넌트는 배치만 맡는다.
 */
export function HomeHero({
    locale,
    copy,
    popular,
    hasCardsBelow = false,
}: HomeHeroProps) {
    const hiddenOnMobile = hasCardsBelow && 'max-sm:hidden';
    return (
        <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-10">
            <div className="sm:text-center lg:text-left">
                {/*
                    제목 크기는 뷰포트가 아니라 자기 글상자 폭을 따른다. `lg`에서 히어로가 2단으로 갈리며
                    텍스트 컬럼이 좁아지는데 `vw` 기준 clamp은 그걸 볼 수 없다. 래퍼를 컨테이너로 삼아
                    `cqw`를 쓰면 한 규칙으로 전 구간이 맞는다.

                    제목은 한 문장("종목 하나를 넣으면 지켜볼 가격대를 정리해 드려요", 24자)이라 예전 명사구
                    제목보다 두 배쯤 길다. 같은 크기로 두면 모바일 첫 화면을 제목이 다 쓰므로 크기를 한 단계 낮췄다:
                    `lg` 글상자(약 620px)에서 6cqw는 37px쯤이라 문장이 `text-balance`로 두 줄, 브랜드 줄까지 세 줄이다.
                    상한 2.75rem은 글상자 최대치(`max-w-2xl` 672px)에서 도달하지 않는 안전장치다. 모바일은 1.5rem 고정이고
                    브랜드 줄은 본문 크기다 — 아래 종목 카드가 첫 화면에 들어와야 한다. 로케일마다 규칙을 나누지 않는다.

                    두 구절은 모든 폭에서 줄을 나눈다. 둘째 구절은 브랜드명(`brandIntroName`)이다 — H1에 한글
                    표기가 들어가야 "시그렌즈" 검색이 홈으로 온다.
                */}
                <div className="@container sm:mx-auto sm:max-w-2xl lg:mx-0">
                    <h1 className="text-2xl leading-[1.2] font-bold tracking-tight text-balance text-secondary-50 sm:text-[clamp(1.75rem,6cqw,2.75rem)]">
                        {copy.headline}{' '}
                        <span className="block text-primary-300 max-sm:mt-1 max-sm:text-sm">
                            {brandIntroName(locale)}
                        </span>
                    </h1>
                </div>
                {/* 홈 건너뛰기 링크(`page.tsx`의 `#search`)의 대상이다. `tabIndex={-1}`이 없으면 링크가 해시만 바꾸고 DOM 포커스는
                    body에 남는다. SC 2.4.1 자체는 랜드마크(main 1개 + 라벨된 nav)로 충족된다. `scroll-mt-24`는
                    점프한 검색창이 sticky 헤더 아래로 숨지 않게 한다(앵커 대상의 사이트 관례).
                    `data-home-hero-search`는 `globals.css`의 `body:has(...)` 규칙이 읽어 홈에서 헤더 검색을 감춘다. 한 화면에
                    검색창이 둘이면 어느 쪽이 주 행동인지 흐려진다. 표식이 서버 HTML에 있어야 그 규칙이 첫 페인트부터 맞는다. */}
                <div
                    id="search"
                    data-home-hero-search=""
                    tabIndex={-1}
                    className="mt-4 flex w-full scroll-mt-24 justify-center focus:outline-none sm:mt-7 lg:justify-start"
                >
                    <SymbolSearchPanel
                        className="max-w-2xl lg:max-w-none"
                        showSubmitHint
                    />
                </div>
                {/* 무엇을 칠지 모르는 첫 방문자의 다음 행동. 검색 빈 화면과 같은 인기 종목에서 몇 개만 칩으로 두고,
                    끝의 "전체 보기"가 인기 종목 화면(`/symbols`)으로 간다. 칩은 이동이라 채움이 아니라 테두리다. */}
                {popular.length > 0 && (
                    <div
                        className={cn(
                            'mt-4 flex flex-wrap items-center gap-2 sm:justify-center lg:justify-start',
                            hiddenOnMobile
                        )}
                    >
                        <span className="text-xs text-secondary-400">
                            {copy.popularLabel}
                        </span>
                        {popular.map(({ symbol, name }) => (
                            <Link
                                key={symbol}
                                href={`/${symbol}`}
                                // 칩 여러 개가 한꺼번에 렌더된다 — 종목 페이지 RSC를 칩마다 미리 받지 않는다.
                                prefetch={false}
                                className={BUTTON_CHIP}
                            >
                                {name}
                            </Link>
                        ))}
                        <Link
                            href={SYMBOLS_PATH}
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {copy.popularAll}
                            <span aria-hidden="true">→</span>
                        </Link>
                    </div>
                )}
                {/* `data-home-hero-guest-only`: 회원과 다시 온 사람은 `lg` 미만에서 감춘다(`globals.css`) — 관심종목이 첫 화면에 들게. */}
                <p
                    data-home-hero-guest-only=""
                    className={cn(
                        'mt-4 text-base leading-relaxed text-secondary-400 sm:mx-auto sm:max-w-2xl sm:text-lg lg:mx-0',
                        hiddenOnMobile
                    )}
                >
                    {copy.intro}
                </p>
            </div>
            {/*
                일러스트는 텍스트 컬럼(H1, 소개, 검색) 뒤에 온다. 모바일에서 장식 그림이
                H1과 검색 상자보다 먼저 와 첫 화면을 차지하던 문제를 바로잡았다 — 읽는 순서도
                H1, 검색, 일러스트다. `lg` 이상은 그리드가 텍스트를 왼쪽, 일러스트를 오른쪽에 두므로
                배치가 같다. `lg` 미만은 그리드가 한 열이라 그림이 텍스트 아래 ~265px을 차지할
                뿐 정보가 없다 — 클래스로 첫 페인트부터 숨겨 모바일 높이를 줄인다(모바일 LCP는 이미
                텍스트다). `HeroIllustration`이 `width`/`height`를 내려 자리를 미리 잡아 CLS는 없다.
            */}
            <div className="hidden lg:block">
                <HeroIllustration className="mx-auto h-auto w-full max-w-md lg:max-w-none" />
            </div>
        </div>
    );
}
