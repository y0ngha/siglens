import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Locale } from '@/shared/i18n/locales';

/**
 * 방침 시드(`db/seeds/terms/privacy`)의 원문을 판·로케일로 읽는다. 가드가 방침 문구와 코드를 맞대어 볼 때 쓴다.
 * 한국어가 원문(`v17.md`)이고 나머지는 `v17.<locale>.md`다.
 */
const PRIVACY_DIR = path.resolve(process.cwd(), 'db/seeds/terms/privacy');

export function readPrivacyPolicy(version: number, locale: Locale): string {
    return readFileSync(
        path.join(
            PRIVACY_DIR,
            locale === 'ko' ? `v${version}.md` : `v${version}.${locale}.md`
        ),
        'utf8'
    );
}
