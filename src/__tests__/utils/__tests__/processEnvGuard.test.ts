import { describe, expect, it } from 'vitest';
import { snapshotProcessEnv } from '../processEnvGuard';

describe('snapshotProcessEnv', () => {
    it('새로 생긴 키는 지우고, 바뀐 값과 지워진 키는 되돌린다', () => {
        const env: Record<string, string | undefined> = {
            KEEP: 'a',
            CHANGE: 'b',
            REMOVE: 'c',
        };
        const restore = snapshotProcessEnv(env);
        env.ADDED = 'x';
        env.CHANGE = 'changed';
        delete env.REMOVE;
        restore();
        expect(env).toEqual({ KEEP: 'a', CHANGE: 'b', REMOVE: 'c' });
    });

    it('기록 뒤 바뀐 것이 없으면 아무것도 바꾸지 않는다', () => {
        const env: Record<string, string | undefined> = { A: '1' };
        const restore = snapshotProcessEnv(env);
        restore();
        expect(env).toEqual({ A: '1' });
    });
});
