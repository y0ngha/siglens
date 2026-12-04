/**
 * 벤치마크 본문에서 통계와 내부 표기(신뢰구간, Holm p, λ, L1~L5)를 접어 두는 틀.
 */
import type { ReactNode } from 'react';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

interface Props {
    /** 접힌 줄에 보이는 이름. 누르면 일어나는 일로 쓴다("통계 자세히 보기"). */
    readonly summary: string;
    readonly children: ReactNode;
}

/**
 * 처음 온 사람이 읽을 결과는 바깥에 두고, 숫자를 검증하려는 사람이 볼 통계는 `<details>` 안에 둔다. 접힌
 * `<details>`의 본문도 서버 HTML에 그대로 있어 크롤러가 읽는다(`display:none`이 아니다).
 */
export function BenchmarkDetails({ summary, children }: Props) {
    return (
        <details className="group">
            <summary
                className={cn(
                    BUTTON_OUTLINE,
                    'h-11 cursor-pointer list-none px-4 text-sm [&::-webkit-details-marker]:hidden'
                )}
            >
                {summary}
                <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="mt-4">{children}</div>
        </details>
    );
}
