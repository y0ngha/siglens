import { isExplainerEnabled } from '../explainerEnabled';

describe('isExplainerEnabled', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('미설정·빈 문자열은 꺼짐이다(기본 꺼짐)', () => {
        vi.stubEnv('EXPLAINER_ENABLED', undefined);
        expect(isExplainerEnabled()).toBe(false);
        vi.stubEnv('EXPLAINER_ENABLED', '');
        expect(isExplainerEnabled()).toBe(false);
    });

    it.each(['true', '1', 'on', 'yes', ' TRUE ', 'Yes'])(
        '%s 는 켠다',
        value => {
            vi.stubEnv('EXPLAINER_ENABLED', value);
            expect(isExplainerEnabled()).toBe(true);
        }
    );

    it.each(['false', '0', 'off', 'no', 'enabled', 'y', '2'])(
        '%s 는 켜지 않는다(허용 값만 켠다)',
        value => {
            vi.stubEnv('EXPLAINER_ENABLED', value);
            expect(isExplainerEnabled()).toBe(false);
        }
    );
});
