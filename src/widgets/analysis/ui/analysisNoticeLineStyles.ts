import { cn } from '@/shared/lib/cn';
import { SURFACE_NESTED } from '@/shared/lib/surfaceStyles';

/** 결론 카드 위에 놓이는 안내 한 줄의 모양. 두 안내(상품 종류, 분봉 범위)가 함께 떠도 같은 모양이다. */
export const ANALYSIS_NOTICE_LINE = cn(
    SURFACE_NESTED,
    'px-3 py-2 text-xs leading-relaxed text-secondary-300'
);
