import { describe, expect, it } from 'vitest';
import { isOptInFlagEnabled } from '../optInEnvFlag';

describe('isOptInFlagEnabled', () => {
    it('미설정과 빈 값은 꺼짐이다', () => {
        expect(isOptInFlagEnabled(undefined)).toBe(false);
        expect(isOptInFlagEnabled('')).toBe(false);
        expect(isOptInFlagEnabled('   ')).toBe(false);
    });

    it.each(['true', '1', 'on', 'yes', ' TRUE ', 'Yes'])(
        '%j는 켠다(대소문자·공백 무관)',
        value => {
            expect(isOptInFlagEnabled(value)).toBe(true);
        }
    );

    it.each(['false', '0', 'off', 'no', 'enabled', 'y'])(
        '%j는 켜지 않는다',
        value => {
            expect(isOptInFlagEnabled(value)).toBe(false);
        }
    );
});
