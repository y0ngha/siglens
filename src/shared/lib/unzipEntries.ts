import { unzipSync } from 'fflate';
import { UnzipSingleError, type UnzippedEntry } from './unzipSingle';

/**
 * 여러 파일이 든 zip(DART `document.xml`: 본문 XML과 첨부)을 풀어 파일들을 돌려준다. 디렉터리 엔트리는 뺀다.
 *
 * `unzipSingle`과 같은 방식으로 크기를 묶는다: 엔트리마다 헤더의 `originalSize`가 `maxBytesPerEntry`를 넘거나 파일이
 * `maxEntries`개를 넘으면 **풀기 전에** `UnzipSingleError`를 던진다. `pick`이 거짓인 엔트리는 풀지 않는다(첨부 그림 등).
 */
export function unzipEntries(
    zip: Uint8Array,
    options: {
        maxBytesPerEntry: number;
        maxEntries: number;
        pick?: (name: string) => boolean;
    }
): UnzippedEntry[] {
    // fflate의 `filter`는 엔트리를 풀기 전에 이름·선언 크기를 볼 수 있는 유일한 곳이라 여기서 센다. 풀고 나서 세면
    // 상한을 넘는 zip도 다 푼 뒤라 메모리 할당을 막지 못한다(`unzipSingle`과 같은 방식).
    const names: string[] = [];
    const files = unzipSync(zip, {
        filter: file => {
            if (file.name.endsWith('/')) return false;
            if (options.pick !== undefined && !options.pick(file.name)) {
                return false;
            }
            names.push(file.name);
            if (names.length > options.maxEntries) {
                throw new UnzipSingleError(
                    `zip has more than ${options.maxEntries} files`
                );
            }
            if (file.originalSize > options.maxBytesPerEntry) {
                throw new UnzipSingleError(
                    `zip entry ${file.name} is ${file.originalSize} bytes (limit ${options.maxBytesPerEntry})`
                );
            }
            return true;
        },
    });
    return names.flatMap(name => {
        const data = files[name];
        return data === undefined ? [] : [{ name, data }];
    });
}
