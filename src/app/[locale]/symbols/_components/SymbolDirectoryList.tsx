import type { SymbolDirectorySection } from '@/shared/lib/symbolDirectory';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface SymbolDirectoryListProps {
    readonly sections: readonly SymbolDirectorySection[];
    /** 섹션 `labelKey`를 현재 로케일 라벨로 바꾼다 — 서버 번역자를 감싼 함수. */
    readonly labelOf: (key: SymbolDirectorySection['labelKey']) => string;
}

/**
 * `/symbols`의 자산군별 링크 목록. 각 링크는 크롤러가 내부 링크로 발견하도록 `<a>`로 남긴다.
 */
export function SymbolDirectoryList({
    sections,
    labelOf,
}: SymbolDirectoryListProps) {
    return (
        <>
            {sections.map(section => (
                <section key={section.id} className="space-y-3">
                    <h2
                        id={`symbols-${section.id}`}
                        // 자산군 칩(`page.tsx`)의 앵커 대상 — sticky 헤더(56px) 아래로 숨지 않게.
                        className="scroll-mt-20 text-lg font-semibold text-secondary-100"
                    >
                        {labelOf(section.labelKey)}
                        <span className="ml-2 text-sm font-normal text-secondary-500">
                            {section.items.length}
                        </span>
                    </h2>
                    <ul
                        aria-labelledby={`symbols-${section.id}`}
                        className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-4"
                    >
                        {section.items.map(item => (
                            <li key={item.symbol} className="min-w-0">
                                <Link
                                    href={`/${item.symbol}`}
                                    // 400여 개 링크에 prefetch가 붙으면 진입만으로
                                    // 수백 개 `_rsc` 요청이 나간다(화면에 보이는 링크당 대략 하나).
                                    // 다시 재려면 `prefetch`를 켠 채 `/symbols`를 열고 DevTools
                                    // Network를 `_rsc`로 걸러 요청 수를 센다.
                                    prefetch={false}
                                    // `삼성바이오로직스 (207940.KS)`가 말줄임으로 잘리면 어느 종목인지 알 수
                                    // 없다 — 모든 폭에서 줄바꿈한다(한글은 어절 단위 `break-keep`, 긴 티커는
                                    // `wrap-break-word`). `sm` 세 칸에서도 말줄임은 긴 ETF 이름의 티커를 자른다.
                                    // `py-3`으로 한 줄 링크도 44px 높이(DESIGN.md#DS-23)라 줄 간격을 두지 않는다.
                                    // 공포 탐욕 허브의 종목 목록(`FearGreedRouteBody`)과 같은 규칙이다.
                                    className="block rounded py-3 text-sm wrap-break-word break-keep text-secondary-300 transition-colors hover:text-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                                >
                                    {item.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </>
    );
}
