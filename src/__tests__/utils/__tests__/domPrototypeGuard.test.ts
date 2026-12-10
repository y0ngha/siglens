import { describe, expect, it } from 'vitest';
import { snapshotDomPrototypes } from '../domPrototypeGuard';

/** 전역 생성자 하나를 가진 가짜 전역. 프로토타입 체인(Base → Widget)을 함께 본다. */
function fakeGlobal() {
    class Base {
        focus(): string {
            return 'base-focus';
        }
    }
    class Widget extends Base {
        scroll(): string {
            return 'scroll';
        }
    }
    return { target: { Widget, notAClass: 1 }, Widget, Base };
}

describe('snapshotDomPrototypes', () => {
    it('덮어쓴 메서드를 원래 값으로 되돌린다', () => {
        const { target, Widget } = fakeGlobal();
        const restore = snapshotDomPrototypes(target);
        Widget.prototype.scroll = () => 'mocked';
        restore();
        expect(new Widget().scroll()).toBe('scroll');
    });

    it('부모 프로토타입에 새로 붙인 속성은 지운다', () => {
        const { target, Base } = fakeGlobal();
        const restore = snapshotDomPrototypes(target);
        Object.defineProperty(Base.prototype, 'added', {
            value: 1,
            configurable: true,
        });
        restore();
        expect(Object.hasOwn(Base.prototype, 'added')).toBe(false);
    });

    it('지운 원래 속성을 되살린다', () => {
        const { target, Base, Widget } = fakeGlobal();
        const restore = snapshotDomPrototypes(target);
        Reflect.deleteProperty(Base.prototype, 'focus');
        restore();
        expect(new Widget().focus()).toBe('base-focus');
    });

    it('플래그만 바뀐 속성도 원래 설명자로 되돌린다', () => {
        const { target, Widget } = fakeGlobal();
        const restore = snapshotDomPrototypes(target);
        Object.defineProperty(Widget.prototype, 'scroll', { enumerable: true });
        restore();
        expect(
            Object.getOwnPropertyDescriptor(Widget.prototype, 'scroll')
                ?.enumerable
        ).toBe(false);
    });

    it('configurable이 아닌 새 속성은 건드리지 못하고 남긴다', () => {
        const { target, Widget } = fakeGlobal();
        const restore = snapshotDomPrototypes(target);
        Object.defineProperty(Widget.prototype, 'locked', { value: 1 });
        restore();
        expect(Object.hasOwn(Widget.prototype, 'locked')).toBe(true);
    });

    it('생성자의 정적 멤버를 바꾸거나 붙여도 되돌린다', () => {
        class Url {
            static createObjectURL(): string {
                return 'real';
            }
        }
        const restore = snapshotDomPrototypes({ Url });
        Url.createObjectURL = () => 'mocked';
        Object.defineProperty(Url, 'revokeAll', {
            value: () => undefined,
            configurable: true,
        });
        restore();
        expect(Url.createObjectURL()).toBe('real');
        expect(Object.hasOwn(Url, 'revokeAll')).toBe(false);
    });

    it('Object.prototype은 기록하지도 되돌리지도 않는다', () => {
        const { target } = fakeGlobal();
        const restore = snapshotDomPrototypes(target);
        Object.defineProperty(Object.prototype, '__guardProbe', {
            value: 1,
            configurable: true,
        });
        try {
            restore();
            expect(Object.hasOwn(Object.prototype, '__guardProbe')).toBe(true);
        } finally {
            Reflect.deleteProperty(Object.prototype, '__guardProbe');
        }
    });
});
