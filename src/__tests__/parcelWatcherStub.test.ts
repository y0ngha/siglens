import { subscribe } from './parcel-watcher-stub';

describe('parcel-watcher-stub', () => {
    it('실물과 같은 모양의 구독을 돌려주고 해제도 던지지 않는다', async () => {
        const subscription = await subscribe();

        await expect(subscription.unsubscribe()).resolves.toBeUndefined();
    });
});
