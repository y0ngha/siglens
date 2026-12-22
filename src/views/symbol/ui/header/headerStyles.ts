import { cn } from '@/shared/lib/cn';

/**
 * 종목 헤더(`SymbolLayoutHeader`)와 그 골격(`SymbolHeaderShellFallback`)이 함께 쓰는 위아래 여백. 한쪽만 바뀌면 실제 헤더가
 * 들어올 때 그 아래가 밀린다(DESIGN.md#DS-5).
 *
 * 모바일은 여백을 줄여 그만큼 첫 화면의 본문(차트)에 넘긴다 — 탭 줄의 아래 선이 이미 본문과 나눈다. `md` 이상의 헤더 높이는
 * `--symbol-chrome-h`와 같아야 한다.
 */
export const SYMBOL_HEADER_PADDING = cn('pt-2 md:py-3');
