import { describe, expect, it } from 'vitest';
import {
    IGNORE_REASON_PREFIX,
    IGNORER_PLUGIN_NAME,
    ignoreReason,
    strykerPlugins,
} from '../strykerIgnorer.mjs';

interface FakeNode {
    type: string;
    [key: string]: unknown;
}
interface FakePath {
    node: FakeNode;
    parentPath?: FakePath;
}

const identifier = (name: string): FakeNode => ({ type: 'Identifier', name });
const member = (object: string, property: string): FakeNode => ({
    type: 'MemberExpression',
    object: identifier(object),
    property: identifier(property),
});
const call = (callee: FakeNode, args: FakeNode[] = []): FakeNode => ({
    type: 'CallExpression',
    callee,
    arguments: args,
});
const under = (node: FakeNode, parent?: FakePath): FakePath => ({
    node,
    parentPath: parent,
});

describe('ignoreReason', () => {
    it('console.* 호출 문장 자체를 건너뛴다', () => {
        const statement: FakeNode = {
            type: 'ExpressionStatement',
            expression: call(member('console', 'log')),
        };
        expect(ignoreReason(under(statement))).toBe(
            `${IGNORE_REASON_PREFIX}console`
        );
    });

    it('console.* 호출 안쪽 노드도 건너뛴다', () => {
        const consoleCall = call(member('console', 'error'));
        const argument = under(
            { type: 'BinaryExpression' },
            under(consoleCall)
        );
        expect(ignoreReason(argument)).toBe(`${IGNORE_REASON_PREFIX}console`);
    });

    it('console이 아닌 객체의 메서드 호출은 건너뛰지 않는다', () => {
        const logger = call(member('logger', 'log'));
        expect(
            ignoreReason(under({ type: 'BinaryExpression' }, under(logger)))
        ).toBeUndefined();
    });

    it('setTimeout의 지연 인자(두 번째부터)를 건너뛴다', () => {
        const delay = { type: 'NumericLiteral', value: 100 };
        const callback = { type: 'ArrowFunctionExpression' };
        const timer = call(identifier('setTimeout'), [callback, delay]);
        expect(ignoreReason(under(delay, under(timer)))).toBe(
            `${IGNORE_REASON_PREFIX}timer`
        );
    });

    it('setInterval의 지연 인자도 건너뛴다', () => {
        const delay = { type: 'NumericLiteral', value: 1 };
        const timer = call(identifier('setInterval'), [
            { type: 'ArrowFunctionExpression' },
            delay,
        ]);
        expect(ignoreReason(under(delay, under(timer)))).toBe(
            `${IGNORE_REASON_PREFIX}timer`
        );
    });

    it('타이머의 콜백(첫 번째 인자)은 건너뛰지 않는다', () => {
        const callback = { type: 'ArrowFunctionExpression' };
        const timer = call(identifier('setTimeout'), [
            callback,
            { type: 'NumericLiteral', value: 5 },
        ]);
        expect(ignoreReason(under(callback, under(timer)))).toBeUndefined();
    });

    it('일반 함수 호출의 인자는 건너뛰지 않는다', () => {
        const arg = { type: 'NumericLiteral', value: 1 };
        const other = call(identifier('compute'), [arg, arg]);
        expect(ignoreReason(under(arg, under(other)))).toBeUndefined();
    });
});

describe('strykerPlugins', () => {
    it('Ignore 종류 플러그인 하나를 이름과 함께 등록한다', () => {
        expect(strykerPlugins).toHaveLength(1);
        expect(strykerPlugins[0]).toMatchObject({
            kind: 'Ignore',
            name: IGNORER_PLUGIN_NAME,
        });
        expect(strykerPlugins[0].value.shouldIgnore).toBe(ignoreReason);
    });
});
