import type { ReactElement } from 'react';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';

/** async 서버 컴포넌트를 풀어 RTL로 그린다. 본문 문구는 기본 로케일(ko) 카탈로그다. */
export async function renderServer(element: ReactElement) {
    return renderWithIntl(
        (await resolveAsyncServerTree(element)) as ReactElement
    );
}
