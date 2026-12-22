import type { ReactNode } from 'react';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

interface HomeDisclosureProps {
    /** 다른 자리에서 찾아오는 줄의 앵커 id(`#popular`). */
    readonly id?: string;
    /** 제목(h2)의 id. 안쪽 목록이 `aria-labelledby`로 가리킨다. */
    readonly headingId: string;
    readonly heading: string;
    readonly children: ReactNode;
}

/**
 * 홈 아래쪽의 접힌 한 줄. 홈은 내 종목, 오늘의 시장, 신호 종목까지만 펼쳐 두고, 찾아볼 때만 읽는 구역(지난 시황, 가격대 산정
 * 방식, 기법 목록, 인기 종목, FAQ)은 이 줄로 모은다.
 *
 * 네이티브 `details`라 닫혀 있어도 본문과 내부 링크가 서버 HTML에 그대로 있다. 크롤러가 따라갈 링크는 줄지 않는다.
 * 그룹 이름(`group/home-row`)을 붙여, 안에 든 다른 `details`(FAQ 문항)의 화살표가 바깥 줄을 따라 돌지 않게 한다.
 */
export function HomeDisclosure({
    id,
    headingId,
    heading,
    children,
}: HomeDisclosureProps) {
    return (
        <details id={id} className="group/home-row scroll-mt-20">
            <summary className="flex min-h-14 cursor-pointer touch-manipulation list-none items-center justify-between gap-3 rounded focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                <h2 id={headingId} className={HEADING_SECTION}>
                    {heading}
                </h2>
                <ChevronDownIcon
                    aria-hidden="true"
                    className="size-5 shrink-0 text-secondary-400 transition-transform group-open/home-row:rotate-180 motion-reduce:transition-none"
                />
            </summary>
            <div className="pt-1 pb-6">{children}</div>
        </details>
    );
}
