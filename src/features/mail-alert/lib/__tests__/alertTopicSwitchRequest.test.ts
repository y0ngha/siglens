const actions = vi.hoisted(() => ({
    add: vi.fn(),
    remove: vi.fn(),
}));
vi.mock('@/entities/mail-alert/actions/addMailAlertTopicAction', () => ({
    addMailAlertTopicAction: actions.add,
}));
vi.mock('@/entities/mail-alert/actions/removeMailAlertTopicAction', () => ({
    removeMailAlertTopicAction: actions.remove,
}));

import type { MailAlertTopic } from '@/entities/mail-alert/model';
import { requestAlertTopicSwitch } from '@/features/mail-alert/lib/alertTopicSwitchRequest';

const TOPIC: MailAlertTopic = { kind: 'symbol', symbol: 'AAPL' };
const LINK = { s: 'sub-1', sig: 'abc' };

beforeEach(() => {
    vi.clearAllMocks();
});

describe('requestAlertTopicSwitch', () => {
    describe('켜기', () => {
        it('코드 없이 더하는 요청을 보내고, 신청되면 saved다', async () => {
            actions.add.mockResolvedValue({
                status: 'subscribed',
                maskedEmail: 'm***@example.com',
            });

            await expect(requestAlertTopicSwitch(TOPIC, true)).resolves.toEqual(
                { kind: 'saved' }
            );
            expect(actions.add).toHaveBeenCalledWith(TOPIC);
            expect(actions.remove).not.toHaveBeenCalled();
        });

        it('서명 링크가 있어도 켜는 요청에는 싣지 않는다(링크의 권한은 지우는 것뿐)', async () => {
            actions.add.mockResolvedValue({
                status: 'subscribed',
                maskedEmail: 'm***@example.com',
            });

            await requestAlertTopicSwitch(TOPIC, true, LINK);

            expect(actions.add).toHaveBeenCalledExactlyOnceWith(TOPIC);
        });

        it.each(['limit_reached', 'needs_code', 'invalid', 'unavailable'])(
            '신청되지 않은 결과(%s)는 그 상태를 담은 failed다',
            async status => {
                actions.add.mockResolvedValue({ status });

                await expect(
                    requestAlertTopicSwitch(TOPIC, true)
                ).resolves.toEqual({ kind: 'failed', status });
            }
        );
    });

    describe('끄기', () => {
        it('링크 값을 그대로 실어 지우는 요청을 보내고, ok면 saved다', async () => {
            actions.remove.mockResolvedValue({ status: 'ok' });

            await expect(
                requestAlertTopicSwitch(TOPIC, false, LINK)
            ).resolves.toEqual({ kind: 'saved' });
            expect(actions.remove).toHaveBeenCalledWith(TOPIC, LINK);
            expect(actions.add).not.toHaveBeenCalled();
        });

        it('이미 없는 항목(not_found)은 끄려던 목적이 이뤄진 것이라 saved다', async () => {
            actions.remove.mockResolvedValue({ status: 'not_found' });

            await expect(
                requestAlertTopicSwitch(TOPIC, false)
            ).resolves.toEqual({ kind: 'saved' });
        });

        it('마지막 받을 것을 꺼 구독자 행이 지워지면(subscriber_removed) stopped다', async () => {
            actions.remove.mockResolvedValue({ status: 'subscriber_removed' });

            await expect(
                requestAlertTopicSwitch(TOPIC, false)
            ).resolves.toEqual({ kind: 'stopped' });
        });

        it.each(['invalid', 'unavailable'] as const)(
            '%s는 그 상태를 담은 failed다',
            async status => {
                actions.remove.mockResolvedValue({ status });

                await expect(
                    requestAlertTopicSwitch(TOPIC, false)
                ).resolves.toEqual({ kind: 'failed', status });
            }
        );
    });
});
