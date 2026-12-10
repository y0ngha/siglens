import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * `drizzle/<file>`의 문장들 — `--> statement-breakpoint`로 나눈 SQL 문 목록. DB 테스트가 임시 스키마에 실제
 * 마이그레이션을 적용할 때 쓴다.
 */
export function readMigrationStatements(file: string): string[] {
    return readFileSync(
        path.join(process.cwd(), 'drizzle', file),
        'utf8'
    ).split('--> statement-breakpoint');
}
