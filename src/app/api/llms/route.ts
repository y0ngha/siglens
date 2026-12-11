import { buildLlmsDocument } from '@/app/api/llms/_lib/buildLlmsDocument';
import {
    LLMS_TXT_CACHE_CONTROL,
    LLMS_TXT_CONTENT_TYPE,
} from '@/app/api/llms/_lib/constants';
import { llmsInputs } from '@/app/api/llms/_lib/llmsInputs';
import { loadLlmsIssues } from '@/app/api/llms/_lib/loadLlmsIssues';
import {
    loadLlmsLatestCloseArticles,
    loadLlmsMacroGuideIndexable,
} from '@/app/api/llms/_lib/loadLlmsMarket';
import type { LlmsHost } from '@/app/api/llms/_lib/model';
import { renderLlmsTxt } from '@/app/api/llms/_lib/renderLlmsTxt';
import { isAiHost } from '@/shared/config/aiHost';

// 호스트마다 본문이 다르다(Host 헤더) — 정적으로 굳힐 수 없다. 본문은 상수와 번들 데이터, 그리고 메인 호스트의 활성 이슈
// (데이터 캐시, 6시간 + 태그 무효화)로 만든다.
export const dynamic = 'force-dynamic';

/** `/llms.txt`(rewrite). 메인과 ai 호스트가 서로 다른 안내 파일을 받는다. 색인은 막고(noindex) 수집은 막지 않는다. */
export async function GET(request: Request): Promise<Response> {
    const host: LlmsHost = isAiHost(request.headers.get('host'))
        ? 'ai'
        : 'main';
    // ai 호스트 본문에는 시장 콘텐츠(이슈, 최근 마감 글, 시장 용어 해설)가 없다 — 읽지 않는다.
    const [activeIssues, latestCloseArticles, macroGuideIndexable] =
        host === 'main'
            ? await Promise.all([
                  loadLlmsIssues(),
                  loadLlmsLatestCloseArticles(),
                  loadLlmsMacroGuideIndexable(),
              ])
            : [[], [], false];
    const body = renderLlmsTxt(
        buildLlmsDocument(
            host,
            llmsInputs({
                activeIssues,
                latestCloseArticles,
                macroGuideIndexable,
            })
        )
    );
    return new Response(body, {
        headers: {
            'Content-Type': LLMS_TXT_CONTENT_TYPE,
            'Cache-Control': LLMS_TXT_CACHE_CONTROL,
            'X-Robots-Tag': 'noindex',
        },
    });
}
