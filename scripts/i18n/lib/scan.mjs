import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');

const HANGUL = /[가-힣]/;

/** 키 해시 길이. 현재 1,071키 규모에서 충돌 확률은 무시할 수준이고, 충돌 시 `keyFor`가 늘린다. */
const HASH_LENGTH = 6;

/**
 * 번역 대상이 아닌 경로.
 *
 * - 테스트: 픽스처 문자열이 카탈로그를 오염시킨다.
 * - `src/app/api`: 서버 로그·에러 코드. 사용자에게 렌더되지 않는다.
 * - `src/features/agent-tools/`: 에이전트 도구의 실행기·설명·결과 안내문. 화면이 아니라
 *   모델에게 보내는 텍스트이고, `src/app/api/ai/chat/tools/`에서 옮겨 오기 전과 같은 범위다.
 * - `scripts`, `db`: 운영 스크립트.
 * - `src/app/not-found.tsx`: 루트 레이아웃 바깥에서 자체 문서를 렌더한다.
 *   로케일을 알 수 없는 자리라(어떤 라우트에도 매칭되지 않은 URL) ko·en 병기
 *   정적 문구를 쓴다 — `global-error.tsx`와 같은 이유.
 * - `global-error.tsx`: 루트 레이아웃을 대체하므로 `NextIntlClientProvider`가
 *   트리에 없다. 여기서 `useTranslations`를 부르면 최후의 에러 경계가 그 자체로
 *   던져 `reset()`에 도달할 수 없다. 로케일도 알 수 없어 ko·en 병기 정적 문구를
 *   쓰는데, 추출기가 그 한국어를 다시 키로 뽑으면 같은 사고가 재발한다.
 * - `entities/analysis-plain/lib/`: LLM 프롬프트 본문과 재시도 지적 문구.
 *   화면이 아니라 모델에게 보내는 한국어라 번역 대상이 아니다. 로케일별로 갈리는
 *   것은 프롬프트가 지정하는 **출력 언어**이지 프롬프트 자체가 아니다.
 * - `entities/chat-conversation/model.ts`: SIGLENS AI 대화의 기본 제목.
 *   카탈로그 키가 아니라 **생성 시점 로케일로 DB 행에 저장되는 값**이라 렌더 시점에
 *   번역할 수 없다(제목은 사용자가 바꿀 수도 있다). 4개 로케일 문구를 코드의
 *   `DEFAULT_TITLE_BY_LOCALE` 맵이 이미 전부 들고 있으므로 미번역 문자열이 아니다.
 * - `entities/llm-provider/api/agent/fake.ts`: E2E 전용 가짜 프로바이더의 고정 답변.
 *   `isE2E()`일 때만 쓰이며 운영 경로에서는 렌더되지 않는다.
 * - `shared/api/dart/fakeDartClient.ts`: E2E·테스트 전용 가짜 DART의 응답 행(회사명·보고서명 등 원천 데이터).
 *   `isE2E()`일 때만 cron이 쓰고, 화면은 DB에 저장된 값을 원문 그대로 보인다(번역 대상 아님).
 * - `entities/investor-flows/lib/dartSourceTokens.ts`: OpenDART 응답 값과 맞대는 한국어 토큰(`일반`·`약식`·`등기`).
 *   화면 문구가 아니라 매칭용 데이터라 번역하면 파싱이 깨진다.
 * - `entities/kr-valuation/lib/dartSourceTokens.ts`: OpenDART 주식의 총수 표의 행 구분(`보통주`·`우선주`·`합계`). 같은 이유의 매칭용 데이터다.
 * - `entities/kr-earnings/lib/`: OpenDART 잠정 실적 공시의 보고서명·표 항목(`영업(잠정)실적`·`매출액`·`당해실적`·`흑자전환`)과 맞대는
 *   한국어 토큰이다. 같은 이유의 매칭용 데이터라 화면에 렌더되지 않는다.
 * - `entities/x-posts/lib/companyName.ts`: 회사 이름과 X 계정 표시 이름을 견줄 때 떼는 법인 형태·표시 낱말(`주식회사`·`공식`). 화면 문구가 아니라 매칭용 데이터다.
 * - `src/shared/config/guideLinks.generated.ts`: 스킬 frontmatter의 한국어 `name`·탐지 id를
 *   가이드 경로로 잇는 생성 매핑(`yarn guide:links`). 키는 스킬 파일의 원문과 글자까지 같아야
 *   조회가 되는 **데이터**라 번역 대상이 아니고, 화면에 그대로 렌더되지도 않는다.
 * - `src/shared/config/guideLive.ts`: howto 본문을 나누는 앵커 제목(`## 시그렌즈에서 확인하는 법`).
 *   시드 마크다운의 제목과 글자까지 맞대는 **매칭용 데이터**라 번역하면 분할이 깨진다(howto는 ko 전용).
 * - `src/shared/config/marketArticle.ts`: 시장 글 생성 모델에 넘기는 지수 이름(`나스닥`·`다우`). 화면 문구가 아니라 모델 입력이라 번역 대상이 아니다.
 * - `entities/market-expectations/lib/deriveAnalysisMarketContext.ts`: 분석 프롬프트의 시장 기대 블록에 들어가는 이름(`FOMC 금리 결정`·`동결`·`25bp 인상`). 화면 문구가 아니라 모델 입력이고 core 블록 렌더러가 한국어 이름을 전제한다(분석 산출물의 언어는 프롬프트가 따로 지정한다).
 * - `entities/market-expectations/lib/expectationsToolView.ts`: SiglensAI 도구 `get_market_expectations`의 결과 문장(`meaning`·`summary`·`동결 (hold)`). 화면 문구가 아니라 모델이 읽는 값이다. 한국어와 영어 이름을 함께 두어 모델이 방향을 거꾸로 읽지 않게 한다(사용자 언어 답변은 모델이 만든다).
 * - `entities/market-issue/lib/krOutletNames.ts`: 한국 매체의 도메인 → 한국어 이름 표(`hankyung.com` → `한국경제`). 이슈 타임라인·브리프 입력의 발행처 이름으로 저장·전달되는 ko 전용 데이터라 화면이 렌더 시점에 번역하는 문구가 아니다(이슈 본문은 한국어 전용).
 * - `entities/market-news/lib/krTickersInTitle.ts`: 한국어 기사 제목에서 종목 이름을 찾을 때 쓰는 이름과 뒤따르는 말. 화면 문구가 아니라 매칭용 데이터다.
 * - `entities/market-article/lib/earningsDetail.ts`: 시장 글 생성 모델이 읽는 실적 결과 문장 재료(`주당순이익 1.23달러(예상 …)`, `정규장 +3.20%`). 화면 문구가 아니라 모델 입력이고 값은 한국어 글 데이터다. 아침 요약 메일은 한국어로 저장된 글 요약·이슈 제목을 모든 로케일에 그대로 싣는 것과 같은 방식으로 이 문자열을 싣고, 메일의 머리글·줄 문형은 카탈로그(`entities.mail-alert.email`)에서 로케일별로 번역한다.
 * - `entities/market-article/lib/remarkSpeakers.ts`: 인물 발언 요지 입력의 인물 이름·직함(`트럼프`·`연준 의장`)과 한국어 기사 제목을 맞대는 별칭 정규식. 글 생성 모델 입력이자 기사 매칭용 데이터라 번역하면 매칭이 깨진다.
 * - `entities/macro-explainer/lib/{auditPrompt,buildGeneratedGuide,explainerTopics,officialPublishers}.ts`, `entities/macro-explainer/api/deepseekExplainerAudit.ts`:
 *   용어 해설 크론의 **ko 전용 데이터**다. 읽기 감사 모델에 보내는 프롬프트(모델 입력), 해설 주제의 한국어 제목·별칭(생성 글의 ko 본문 행에
 *   저장되는 값), 글에 적는 발행처 이름과 "출처" 구역 제목(같은 ko 본문), 운영자 로그·메일에 실리는 감사 메모다. 화면이 렌더 시점에 번역하는
 *   문구가 아니고, 생성 글은 ko 행만 만든다(다른 로케일은 ko 본문으로 폴백).
 * - `src/entities/news-article/lib/koreanNewsNames.ts`: 네이버 뉴스에 보내는 검색어. 어느 로케일에서 불러도 한국어로 검색해야 한다.
 * - `src/entities/market-news/api/naverMarketNewsClient.ts`: 네이버 뉴스에 보내는 날짜 검색어(`코스피 24일`). 위와 같은 이유다.
 * - `templates/operator-mail/` 디렉터리(엔티티마다, `email-report/templates/`와 같은 자리): 운영자 한 사람에게만 가는 알림 메일(문의, VOC, 피드백 일일 요약) 본문.
 *   이용자에게 렌더되지 않고 수신자가 운영자로 고정이라 한국어 고정 문구가 설계다.
 * - `src/app/lp/`, `src/views/lp/`: 한국어 Google Ads 전용 랜딩(noindex).
 *   로케일 세그먼트도 카탈로그도 없이 한국어를 하드코딩하는 것이 설계다 — 다른
 *   로케일판이 존재하지 않고, 문구가 광고 심사(암호화폐 단어 금지)에 맞춰 고정돼
 *   있다.
 */
const EXCLUDE_RE =
    /(__tests__|__integration__|\.test\.|\.spec\.|src\/app\/api\/|src\/features\/agent-tools\/|\/test-utils\/|global-error\.tsx|src\/app\/not-found\.tsx|src\/app\/lp\/|src\/views\/lp\/|src\/entities\/analysis-plain\/lib\/|src\/entities\/chat-conversation\/model\.ts|src\/entities\/llm-provider\/api\/agent\/fake\.ts|src\/shared\/api\/dart\/fakeDartClient\.ts|src\/entities\/investor-flows\/lib\/dartSourceTokens\.ts|src\/entities\/kr-valuation\/lib\/dartSourceTokens\.ts|src\/entities\/kr-earnings\/lib\/|src\/entities\/x-posts\/lib\/companyName\.ts|src\/entities\/market-expectations\/lib\/deriveAnalysisMarketContext\.ts|src\/entities\/market-issue\/lib\/krOutletNames\.ts|src\/entities\/market-news\/api\/naverMarketNewsClient\.ts|src\/entities\/market-news\/lib\/krTickersInTitle\.ts|src\/entities\/news-article\/lib\/koreanNewsNames\.ts|src\/entities\/market-article\/lib\/(?:earningsDetail|remarkSpeakers|remarkSubject|matchRemarks)\.ts|src\/entities\/market-expectations\/lib\/expectationsToolView\.ts|src\/shared\/config\/guideLinks\.generated\.ts|src\/shared\/config\/guideLive\.ts|src\/shared\/config\/marketArticle\.ts|src\/entities\/macro-explainer\/(?:lib\/(?:auditPrompt|buildGeneratedGuide|explainerTopics|officialPublishers)|api\/deepseekExplainerAudit)\.ts|\/operator-mail\/)/;

/** 파일 경로 → 메시지 네임스페이스. */
export function namespaceFor(relPath) {
    const parts = relPath.replace(/^src\//, '').split('/');
    const layer = parts[0];
    if (layer === 'app') {
        // `app/[locale]/[symbol]/news/page.tsx` → `app.symbol`
        // `app/[locale]/(home)/page.tsx`         → `app.home`
        //
        // **라우트 그룹(`(home)`)도 걸러낸다.** URL에 안 나타나는 조직용
        // 세그먼트라 네임스페이스에 들어가면 안 된다 — 안 거르면 홈이
        // `app.(home)`으로 잡히는데, 그 파일은 `getTranslations('app.home')`을
        // 부르므로 키가 서로 어긋나 화면에 원시 키가 렌더된다(실증).
        const rest = parts
            .slice(1)
            .filter(p => p !== '[locale]' && !/^\(.*\)$/.test(p));
        const first = rest[0];
        if (!first || first.endsWith('.tsx') || first.endsWith('.ts')) {
            return 'app.home';
        }
        return `app.${first.replace(/^\[|\]$/g, '')}`;
    }
    if (layer === 'shared' || layer === 'views') {
        return `${layer}.${parts[1] ?? 'root'}`;
    }
    // entities / features / widgets → 슬라이스 단위
    return `${layer}.${parts[1] ?? 'root'}`;
}

/** 파일 경로 → 키 접두사(파일 basename). */
export function keyPrefixFor(relPath) {
    const base = relPath.split('/').pop() ?? '';
    return base.replace(/\.(tsx?|jsx?)$/, '');
}

/**
 * 메시지 키를 만든다: `<Basename>.<hash6>`.
 *
 * **해시인 이유**: 순번(`Footer.1`)은 문자열이 하나 삽입되면 뒤가 전부 밀려
 * 카탈로그 diff가 통째로 뒤집힌다. 해시는 원문이 같으면 항상 같은 키라 재추출이
 * 안정적이다. 가독성은 카탈로그의 값(한국어 원문)이 바로 옆에 있으므로 충분하다.
 */
export function keyFor(prefix, text, taken) {
    const digest = createHash('sha1').update(text).digest('hex');
    for (let len = HASH_LENGTH; len <= 40; len += 2) {
        const key = `${prefix}.${digest.slice(0, len)}`;
        if (!taken.has(key) || taken.get(key) === text) return key;
    }
    throw new Error(`키 충돌을 해소하지 못했다: ${prefix} / ${text}`);
}

/** 재귀 탐색에서 통째로 건너뛸 디렉터리. */
const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'coverage']);

/**
 * 번역 후보 파일 목록.
 *
 * **`grep`을 쓰지 않는다.** 예전에는
 * `execSync("grep -rl '[가-힣]' src --include='*.ts'")`였는데, 대괄호 범위
 * `[가-힣]`의 해석이 **로케일 collation에 의존한다**. macOS의 BSD grep은
 * `LC_ALL=C`에서도 받아 주지만 Ubuntu의 GNU grep은
 * `grep: Invalid collation character`로 죽는다 — 즉 이 게이트는 로컬에서만
 * 통과하고 **CI에서는 한 번도 돌지 않았다**(PR #762에서 드러났다).
 *
 * `HANGUL` 정규식은 JS 코드포인트 비교라 로케일과 무관하다. 파일 순회를
 * Node로 옮기면 그 차이가 원천적으로 사라지고 서브프로세스도 없어진다.
 */
export function candidateFiles(root) {
    const srcRoot = path.join(root, 'src');
    const out = [];

    const walk = dir => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (entry.isDirectory()) {
                if (!SKIP_DIRS.has(entry.name)) {
                    walk(path.join(dir, entry.name));
                }
                continue;
            }
            if (!/\.tsx?$/.test(entry.name)) continue;
            const full = path.join(dir, entry.name);
            if (HANGUL.test(readFileSync(full, 'utf8'))) {
                out.push(path.relative(root, full));
            }
        }
    };
    walk(srcRoot);

    return out.filter(f => !EXCLUDE_RE.test(f)).sort();
}

export function parseFile(_path, code) {
    return parse(code, {
        sourceType: 'module',
        plugins: ['typescript', 'jsx', 'decorators-legacy'],
        errorRecovery: false,
    });
}

/**
 * 한 파일에서 번역 후보 노드를 찾는다.
 *
 * 반환되는 각 항목은 `{ kind, start, end, text, node, parents }`.
 * `parents`는 루트→노드 경로라 컨텍스트 판정(JSX 속성인지, 모듈 스코프인지)에 쓴다.
 */
export function collectCandidates(ast, code) {
    const found = [];
    const walk = (node, parents) => {
        if (!node || typeof node.type !== 'string') return;
        const chain = [...parents, node];

        if (node.type === 'StringLiteral' && HANGUL.test(node.value)) {
            found.push({
                kind: 'string',
                start: node.start,
                end: node.end,
                text: node.value,
                node,
                parents,
            });
        } else if (node.type === 'JSXText' && HANGUL.test(node.value)) {
            found.push({
                kind: 'jsx',
                start: node.start,
                end: node.end,
                text: node.value,
                node,
                parents,
            });
        } else if (
            node.type === 'TemplateLiteral' &&
            node.quasis.some(q => HANGUL.test(q.value.cooked ?? ''))
        ) {
            found.push({
                kind: 'template',
                start: node.start,
                end: node.end,
                text: code.slice(node.start, node.end),
                node,
                parents,
            });
            // 템플릿 내부의 문자열은 표현식 슬롯이라 별도 후보로 잡지 않는다.
            return;
        }

        for (const key in node) {
            if (
                key === 'loc' ||
                key === 'range' ||
                key === 'leadingComments' ||
                key === 'trailingComments' ||
                key === 'innerComments' ||
                key === 'comments'
            ) {
                continue;
            }
            const value = node[key];
            if (Array.isArray(value)) {
                for (const child of value) walk(child, chain);
            } else if (
                value &&
                typeof value === 'object' &&
                typeof value.type === 'string'
            ) {
                walk(value, chain);
            }
        }
    };
    walk(ast.program, []);
    return found;
}

export function readSource(root, relPath) {
    return readFileSync(`${root}/${relPath}`, 'utf8');
}
