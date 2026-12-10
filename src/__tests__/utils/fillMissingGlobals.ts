/**
 * `source`의 값 중 `target`에 없는 이름만 `target`에 정의한다. 이미 있는 이름은 건드리지 않는다.
 * `source`가 ESM 네임스페이스(`import * as x`)면 따라오는 `default` 키는 API가 아니므로 건너뛴다.
 *
 * vmForks 풀에서는 전역이 happy-dom 창이라 Node가 전역으로 주는 Web Streams 일부(`TextDecoderStream` 등)가
 * 없다. 브라우저와 Node 모두 전역으로 제공하는 API이므로 dom 셋업이 빠진 것만 Node 구현(`node:stream/web`)으로
 * 채운다(vitest.setup.dom.ts). forks 풀에서는 이미 있어 아무것도 바꾸지 않는다.
 */
export function fillMissingGlobals(
    target: object,
    source: Record<string, unknown>
): string[] {
    const added = Object.keys(source).filter(
        name => name !== 'default' && !(name in target)
    );
    for (const name of added) {
        Object.defineProperty(target, name, {
            value: source[name],
            writable: true,
            configurable: true,
        });
    }
    return added;
}
