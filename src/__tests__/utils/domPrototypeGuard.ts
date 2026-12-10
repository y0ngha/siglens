/**
 * 전역 클래스(생성자와 그 프로토타입)의 지금 상태를 기록하고, 그 상태로 되돌리는 함수를 돌려준다.
 *
 * `dom` 프로젝트는 vmForks 풀로 돈다(vitest.config.ts). 테스트 파일마다 새 vm 컨텍스트를 만들지만
 * happy-dom은 워커당 한 번만 불러오므로 `HTMLElement.prototype` 같은 DOM 클래스 프로토타입은 같은
 * 워커의 파일끼리 공유된다. 한 파일이 `HTMLElement.prototype.scrollIntoView = vi.fn()`이나
 * `URL.createObjectURL = vi.fn()`(생성자의 정적 멤버)처럼 바꾸고 되돌리지 않으면 뒤에 도는 파일이 그 값을
 * 본다. 파일이 끝날 때 되돌려 파일 사이의 격리를 지킨다.
 *
 * 값과 접근자뿐 아니라 설명자 플래그(writable 등)까지 같아야 같은 속성으로 본다.
 * `configurable: false`인 속성은 지우거나 되돌릴 수 없으므로, 테스트가 프로토타입에 새 속성을
 * 정의할 때는 `configurable: true`로 정의해야 한다.
 */
const DESCRIPTOR_FIELDS = [
    'value',
    'get',
    'set',
    'writable',
    'enumerable',
    'configurable',
] as const;

const sameDescriptor = (
    left: PropertyDescriptor,
    right: PropertyDescriptor
): boolean => DESCRIPTOR_FIELDS.every(field => left[field] === right[field]);

/** 접근만으로 던지는 전역 getter가 있다(happy-dom의 일부 API). 그런 전역은 없는 것으로 본다. */
function readGlobal(globals: Record<string, unknown>, name: string): unknown {
    try {
        return globals[name];
    } catch {
        return undefined;
    }
}

/** `target`의 전역 생성자들과 그 프로토타입 체인(`Object.prototype` 제외). */
function collectPrototypes(target: object): Set<object> {
    const globals = target as Record<string, unknown>;
    const prototypes = new Set<object>();
    // CONVENTIONS.md#CP-6 예외: 수백 개 전역 생성자의 프로토타입 체인을 한 번 훑으며 집합에 모은다.
    for (const name of Object.getOwnPropertyNames(target)) {
        const value = readGlobal(globals, name);
        if (typeof value !== 'function') continue;
        // 생성자 자신도 기록한다: 정적 멤버(`URL.createObjectURL`)도 같은 워커의 파일끼리 공유된다.
        prototypes.add(value);
        let prototype: unknown = (value as { prototype?: unknown }).prototype;
        while (
            prototype !== null &&
            typeof prototype === 'object' &&
            prototype !== Object.prototype
        ) {
            prototypes.add(prototype);
            prototype = Object.getPrototypeOf(prototype);
        }
    }
    return prototypes;
}

export function snapshotDomPrototypes(target: object = globalThis): () => void {
    const snapshot = new Map(
        [...collectPrototypes(target)].map(prototype => [
            prototype,
            new Map(
                Reflect.ownKeys(prototype).flatMap(key => {
                    const descriptor = Object.getOwnPropertyDescriptor(
                        prototype,
                        key
                    );
                    return descriptor
                        ? [
                              [key, descriptor] as [
                                  PropertyKey,
                                  PropertyDescriptor,
                              ],
                          ]
                        : [];
                })
            ),
        ])
    );

    return () => {
        for (const [prototype, descriptors] of snapshot) {
            for (const key of Reflect.ownKeys(prototype)) {
                const original = descriptors.get(key);
                const current = Object.getOwnPropertyDescriptor(prototype, key);
                if (!current?.configurable) continue;
                if (!original) Reflect.deleteProperty(prototype, key);
                else if (!sameDescriptor(original, current))
                    Object.defineProperty(prototype, key, original);
            }
            // 지워진 원래 속성을 되살린다(예: `delete HTMLElement.prototype.focus`).
            for (const [key, original] of descriptors) {
                if (!Object.prototype.hasOwnProperty.call(prototype, key))
                    Object.defineProperty(prototype, key, original);
            }
        }
    };
}
