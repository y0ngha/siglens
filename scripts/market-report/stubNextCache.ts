/**
 * 로컬 하네스(Next 밖에서 크론 의존성을 직접 부르는 스크립트)용 `next/cache` 대체. **하네스 맨 위에서 가장 먼저 import한다.**
 *
 * Next 밖에는 `incrementalCache`·정적 생성 저장소가 없어 `unstable_cache`와 `revalidateTag`가 불변식 오류를 던진다. 뉴스 적재는
 * `revalidateTag`에서 던지면 AI 분석 단계가 통째로 건너뛰어지고, 경제 캘린더 읽기는 `unstable_cache`에서 던져 빈 목록이 된다 —
 * 그러면 하네스 글에는 뉴스도 일정도 없다. 여기서는 캐시를 거치지 않고 함수를 그대로 부르게 하고(`unstable_cache`), 무효화는 아무것도
 * 하지 않는다. 운영(Next 런타임)에는 영향이 없다: 이 파일은 `scripts/`의 하네스만 import한다.
 */
import Module from 'node:module';

interface ModuleLoader {
    _load(request: string, parent: unknown, isMain: boolean): unknown;
}

const loader = Module as unknown as ModuleLoader;
const originalLoad = loader._load.bind(loader);

const NEXT_CACHE_STUB = {
    // 인자는 그대로 두고 함수만 돌려준다(캐시 키·태그는 쓰지 않는다).
    unstable_cache: <T extends (...args: never[]) => unknown>(fn: T): T => fn,
    unstable_noStore: (): void => undefined,
    revalidateTag: (): void => undefined,
    revalidatePath: (): void => undefined,
    updateTag: (): void => undefined,
};

loader._load = (request, parent, isMain) =>
    request === 'next/cache'
        ? NEXT_CACHE_STUB
        : originalLoad(request, parent, isMain);
