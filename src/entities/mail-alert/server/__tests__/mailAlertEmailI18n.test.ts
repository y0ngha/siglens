const { getTranslations } = vi.hoisted(() => ({ getTranslations: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock('next-intl/server', () => ({ getTranslations }));

import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
    getMailAlertDisclaimer,
    getMailAlertEmailTranslator,
} from '../mailAlertEmailI18n';

describe('알림 메일 번역자', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('로케일을 명시한 알림 메일 네임스페이스 번역자를 만든다', async () => {
        const translator = vi.fn();
        getTranslations.mockResolvedValue(translator);

        await expect(getMailAlertEmailTranslator('en')).resolves.toBe(
            translator
        );

        expect(getTranslations).toHaveBeenCalledWith({
            locale: 'en',
            namespace: 'entities.mail-alert.email',
        });
    });

    it('면책 고지는 사이트 공통 법무 문구를 그 로케일로 읽는다', async () => {
        getTranslations.mockResolvedValue((key: string) => `T(${key})`);

        await expect(getMailAlertDisclaimer('ja')).resolves.toBe(
            'T(investmentDisclaimer)'
        );

        expect(getTranslations).toHaveBeenCalledWith({
            locale: 'ja',
            namespace: 'shared.lib.legal',
        });
    });

    /**
     * 번역자를 목으로 바꾸면 네임스페이스가 틀려도 통과한다(예전 `shared.legal`이 그랬다 — 실제
     * 메일에는 키 문자열이 그대로 찍혔다). 읽는 경로가 모든 로케일 카탈로그에 실재하는지 따로 고정한다.
     */
    it.each(['ko', 'en', 'ja', 'zh'])(
        '%s 카탈로그에 면책 고지 경로가 있다',
        locale => {
            const catalog: unknown = JSON.parse(
                readFileSync(
                    path.join(process.cwd(), 'messages', `${locale}.json`),
                    'utf8'
                )
            );
            const value = [
                'shared',
                'lib',
                'legal',
                'investmentDisclaimer',
            ].reduce<unknown>(
                (node, key) =>
                    typeof node === 'object' && node !== null
                        ? (node as Record<string, unknown>)[key]
                        : undefined,
                catalog
            );
            expect(typeof value).toBe('string');
        }
    );
});
