/**
 * 코드가 직접 하는 스크롤(`scrollIntoView`·`scrollTo`)의 `behavior`. 사용자가 움직임 줄이기를 켰으면 바로 옮기고
 * (`auto`), 아니면 부드럽게 옮긴다(`smooth`). `matchMedia`가 없는 환경(jsdom 등)은 움직임 줄이기가 꺼진 것으로 본다.
 */
export function preferredScrollBehavior(): ScrollBehavior {
    const reduceMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
        false;
    return reduceMotion ? 'auto' : 'smooth';
}
