# syntax=docker/dockerfile:1

# ---- builder ----
FROM node:24-alpine AS builder
RUN corepack enable && corepack prepare yarn@4.18.0 --activate
WORKDIR /app
# ICU 회귀 가드 — scripts/assert-icu-locale.mjs 참고. yarn install/COPY . . 전에 실행해 빨리 실패시킨다.
COPY scripts/assert-icu-locale.mjs ./scripts/assert-icu-locale.mjs
RUN node scripts/assert-icu-locale.mjs
COPY .yarnrc.yml package.json yarn.lock ./
COPY .yarn ./.yarn
RUN --mount=type=secret,id=SIGLENS_GITHUB_TOKEN,required=true \
    SIGLENS_GITHUB_TOKEN="$(cat /run/secrets/SIGLENS_GITHUB_TOKEN)" \
    yarn install --immutable
COPY . .
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
ARG NEXT_PUBLIC_ADSENSE_ENABLED
ARG NEXT_PUBLIC_ADSENSE_PUBLISHER_ID
ARG NEXT_PUBLIC_ADSENSE_SLOT_FEAR_GREED
ARG NEXT_PUBLIC_ADSENSE_SLOT_GUIDE
ARG NEXT_PUBLIC_ADSENSE_SLOT_NEWS
ARG NEXT_PUBLIC_ADSENSE_SLOT_SYMBOL_BOTTOM
ARG NEXT_PUBLIC_ADSENSE_SLOT_SYMBOL_CONTENT
ARG GIT_SHA
ENV GIT_SHA=$GIT_SHA
# 릴리스 태그 커밋 시각(ISO 8601). `SITE_BUILD_DATE`(shared/lib/seo.ts)가 이 값을
# 읽어 배포로만 바뀌는 페이지의 sitemap lastmod와 JSON-LD 날짜를 만든다. 없으면
# 모듈 로드 시각으로 떨어져 **프로세스가 재기동될 때마다** lastmod가 앞으로 뛴다
# (sitemap 라우트가 force-dynamic이라 그대로 크롤러에 나간다).
ARG NEXT_BUILD_DATE
ENV NEXT_BUILD_DATE=$NEXT_BUILD_DATE
# ISR_CACHE_BUCKET을 빌드 타임에 노출해야 next.config.ts의 cacheHandler 게이트
# (NODE_ENV==='production' && ISR_CACHE_BUCKET)가 빌드 시 true로 평가되어 핸들러가
# standalone server.js에 baked된다. 런타임 값은 runner가 SSM/--env-file로 별도 주입한다
# (여기서 하드코딩하지 않음 — 비어 있으면 핸들러 미등록 = 파일시스템 폴백).
ARG ISR_CACHE_BUCKET
ENV ISR_CACHE_BUCKET=$ISR_CACHE_BUCKET
# 프리렌더할 로케일. `generateStaticParams`가 **빌드 시점**에 읽으므로 런타임
# SSM/EC2 환경변수로는 절대 반영되지 않는다 — 여기 ARG가 없으면 조용한 no-op이다.
# 비우면 기본 로케일(ko)만 프리렌더한다. 로케일을 늘리면 빌드 중 FMP 호출이
# 그만큼 곱해져 429로 빌드가 깨질 수 있다(실측).
ARG PRERENDER_LOCALES
ENV PRERENDER_LOCALES=$PRERENDER_LOCALES
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=$NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION \
    NEXT_PUBLIC_ADSENSE_ENABLED=$NEXT_PUBLIC_ADSENSE_ENABLED \
    NEXT_PUBLIC_ADSENSE_PUBLISHER_ID=$NEXT_PUBLIC_ADSENSE_PUBLISHER_ID \
    NEXT_PUBLIC_ADSENSE_SLOT_FEAR_GREED=$NEXT_PUBLIC_ADSENSE_SLOT_FEAR_GREED \
    NEXT_PUBLIC_ADSENSE_SLOT_GUIDE=$NEXT_PUBLIC_ADSENSE_SLOT_GUIDE \
    NEXT_PUBLIC_ADSENSE_SLOT_NEWS=$NEXT_PUBLIC_ADSENSE_SLOT_NEWS \
    NEXT_PUBLIC_ADSENSE_SLOT_SYMBOL_BOTTOM=$NEXT_PUBLIC_ADSENSE_SLOT_SYMBOL_BOTTOM \
    NEXT_PUBLIC_ADSENSE_SLOT_SYMBOL_CONTENT=$NEXT_PUBLIC_ADSENSE_SLOT_SYMBOL_CONTENT
# 빌드 타임 ISR prerender에 필요한 자격증명. secret mount로 주입해 빌드 로그·이미지
# 레이어에 자격증명이 남지 않게 한다.
#   - DATABASE_URL은 **일부러 주지 않는다.** 운영 DB가 사설 AWS RDS라 GitHub Actions 러너는
#     닿지 못한다. DB-backed 라우트는 DB 없이 빌드돼도 안전하게 degrade하도록 되어 있다 —
#     news/[category]는 generateStaticParams가 비어 런타임 on-demand 렌더, /terms·/privacy는
#     60초 revalidate의 안내문 fallback(noindex). 둘 다 배포 직후 scripts/warm-isr.sh가
#     실데이터로 다시 렌더한다. 런타임 DATABASE_URL은 SSM → 컨테이너 env로 그대로 들어간다.
#   - FMP_API_KEY: /economy(거시경제 지표/treasury)·/market(지수·섹터 quote + 섹터 스캔
#     ~255 calls)·/fear-greed(6)·/fear-greed/crypto(21) prerender. (런타임 SSM에는 이미 존재)
# FMP_AT_BUILD: 빌드 중 FMP 정책(src/shared/api/offlineBuild.ts). 빌드 단계에서는 `fmpGet`이
#   429/5xx를 재시도하지 않고, 첫 transient 실패에서 빌드 프로세스 단위 회로를 열어 이후 호출을
#   요청 없이 실패시킨다 — 런타임 재시도(10s→15s→20s)가 prerender 60s 타임아웃을 넘겨 빌드를
#   죽였다(v0.94.0). `off`면 빌드 중 FMP를 아예 부르지 않는다(FMP가 배포를 막을 때의 스위치,
#   DEPLOY_RUNBOOK §1). 어느 쪽이든 FMP 실패로 degrade된 페이지는 revalidate가 60초로 낮아져
#   배포 후 첫 요청이 실데이터로 재생성한다. 런타임 동작은 이 값과 무관하다.
ARG FMP_AT_BUILD=best-effort
ENV FMP_AT_BUILD=$FMP_AT_BUILD
RUN --mount=type=secret,id=SIGLENS_GITHUB_TOKEN,required=true \
    --mount=type=secret,id=FMP_API_KEY,required=true \
    SIGLENS_GITHUB_TOKEN="$(cat /run/secrets/SIGLENS_GITHUB_TOKEN)" \
    FMP_API_KEY="$(cat /run/secrets/FMP_API_KEY)" \
    yarn build
RUN node scripts/assert-standalone-skills.mjs

# ---- runner ----
FROM node:24-alpine AS runner
RUN apk add --no-cache tini
# builder와 같은 ICU 가드 — 런타임(ISR 재생성)이 실제로 쓰는 이미지라 여기서도 확인한다.
COPY --from=builder /app/scripts/assert-icu-locale.mjs /tmp/assert-icu-locale.mjs
RUN node /tmp/assert-icu-locale.mjs && rm /tmp/assert-icu-locale.mjs
WORKDIR /app
# GIT_SHA must be re-declared in the runner stage — ARG scope is per-stage in Docker.
# Without this, process.env.GIT_SHA is unset at runtime and cache-handler/config.mjs
# falls back to buildId 'dev', causing every deploy to collide on the same
# siglens-isr/dev/ S3 prefix and breaking per-release cache isolation.
ARG GIT_SHA
ENV GIT_SHA=$GIT_SHA
# NEXT_BUILD_DATE도 스테이지마다 다시 선언해야 한다 — `SITE_BUILD_DATE`는 모듈
# 로드 시점(=런타임 서버 기동)에 평가되므로, 빌더 스테이지에만 두면 prerender된
# 페이지만 맞고 force-dynamic인 sitemap은 기동 시각을 계속 쓴다.
ARG NEXT_BUILD_DATE
ENV NEXT_BUILD_DATE=$NEXT_BUILD_DATE
# AWS RDS 글로벌 CA 번들 — RDS로 옮길 때 DATABASE_URL이 `sslmode=verify-full`을 쓴다.
# postgres-js(node tls)는 시스템 신뢰 저장소가 아니라 node 내장 루트 CA만 믿으므로
# RDS 사설 CA를 `NODE_EXTRA_CA_CERTS`로 **추가**해야 검증이 통과한다. 추가(extend)라
# Neon의 공개 CA 신뢰는 그대로 유지된다 — Neon을 쓰는 동안에도 무해하다.
# URL ADD는 기본 0600 root 소유라 USER node가 읽지 못한다(node는 읽기 실패 시 경고만
# 찍고 번들을 무시해 verify-full이 런타임에 조용히 깨진다) → `--chmod=0644`가 필수다.
# ⚠️ `--chmod`는 ADD가 **새로 만드는 부모 디렉터리에도** 적용된다(실측: 0644로 생겨 x 비트가
# 없어 node가 파일에 접근 못 함). 그래서 대상은 이미지에 이미 있는 /etc/ssl/certs로 둔다.
# 새 디렉터리 경로로 바꾸면 USER node에서 읽히는지 다시 확인할 것.
# ⚠️ AWS가 번들을 갱신하면 체크섬이 어긋나 이미지 빌드가 실패한다(의도된 fail-closed).
# 그때는 새 파일을 내려받아 sha256을 확인한 뒤 이 값을 갱신한다.
# 마지막 갱신 2026-10-17: 인증서 114개 전부 발급자 Amazon Web Services, ap-northeast-2 루트 3종 포함 확인.
ADD --chmod=0644 --checksum=sha256:90a6f1a7978a1b1b096dca6c57511ca48d3b8cf052f8e704baf358f34ea2f21b \
    https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/certs/rds-global-bundle.pem
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/rds-global-bundle.pem
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --chown=node:node --from=builder /app/.next/standalone ./
COPY --chown=node:node --from=builder /app/.next/static ./.next/static
COPY --chown=node:node --from=builder /app/public ./public
# sharp는 standalone에 자동 트레이싱되지 않음 → builder에서 명시 복사 (플랫폼 @img 패키지 포함)
COPY --chown=node:node --from=builder /app/node_modules/sharp ./node_modules/sharp
COPY --chown=node:node --from=builder /app/node_modules/@img ./node_modules/@img
# sharp explicit COPY가 성공했는지 확인 (require.resolve 실패 = COPY 누락)
RUN node -e "require.resolve('sharp')" || (echo 'FAIL: sharp가 node_modules에 없음' && exit 1)
# ISR 캐시 핸들러 (production .mjs만, 테스트 제외) — standalone에 자동 포함되지 않아 명시 복사.
COPY --chown=node:node --from=builder /app/cache-handler/*.mjs ./cache-handler/
# AWS SDK + 그 의존 top-level 4개 (격리 require 시뮬로 확정: @aws-sdk/client-s3 로드에 필요).
# ⚠️ 목록은 SDK 버전에 따라 바뀐다. client-s3 3.1138에서 `@aws-crypto/*` 의존이 사라져
# node_modules/@aws-crypto 자체가 없어졌다 — 없는 경로를 COPY하면 이미지 빌드가 실패한다.
# SDK를 올릴 때는 이 목록만 복사한 격리 디렉터리에서 S3Client로 GET/PUT을 실제로 보내 확인할 것.
COPY --chown=node:node --from=builder /app/node_modules/@aws-sdk ./node_modules/@aws-sdk
COPY --chown=node:node --from=builder /app/node_modules/@smithy ./node_modules/@smithy
COPY --chown=node:node --from=builder /app/node_modules/@aws ./node_modules/@aws
COPY --chown=node:node --from=builder /app/node_modules/tslib ./node_modules/tslib
# 누락 시 즉시 빌드 실패(런타임 ENOSPC보다 빌드 실패가 낫다).
# require.resolve만으론 엔트리 모듈만 확인한다 — 미래 SDK 업그레이드가 런타임에
# 도달 가능하게 만드는 전이 의존(transitive dep)의 누락은 잡지 못한다. 실제로
# S3Client를 construct하면 의존 트리를 더 깊게 로드해 그런 누락을 빌드에서 잡는다.
RUN node -e "const {S3Client}=require('@aws-sdk/client-s3'); new S3Client({region:'ap-northeast-2'}); console.log('aws-sdk ok')" || (echo 'FAIL: @aws-sdk/client-s3 load/construct' && exit 1)
# accessSync는 index.mjs 하나만 본다 — 형제 모듈(tagStore/upstashRest/s3Store/...)이 빠지면
# 빌드는 통과하고 서버 기동 시 ESM resolution 크래시로 터진다(crash-loop → ASG 인스턴스 교체).
# 실제로 import해 그래프 전체를 로드시켜 빌드 단계에서 잡는다.
RUN node --input-type=module -e "await import('./cache-handler/index.mjs'); console.log('cache-handler ok')" || (echo 'FAIL: cache-handler 모듈 그래프 로드 실패' && exit 1)
# 마이그레이션 게이트(`/api/ready/migrations`)가 런타임에 읽는 저널과 SQL. standalone 트레이싱에는
# 잡히지 않으므로 명시 복사한다(스냅샷은 필요 없어 복사하지 않는다). 이 파일들이 빠지면 앱은
# `manifest_unavailable`로 게이트를 닫아 배포가 막힌다 — 그 실패를 런타임이 아니라 여기 빌드에서 잡는다.
COPY --chown=node:node --from=builder /app/drizzle/meta/_journal.json ./drizzle/meta/_journal.json
COPY --chown=node:node --from=builder /app/drizzle/*.sql ./drizzle/
RUN node -e "const j=require('./drizzle/meta/_journal.json');const fs=require('fs');j.entries.forEach(e=>fs.accessSync('drizzle/'+e.tag+'.sql'));console.log('migrations manifest ok',j.entries.length)" || (echo 'FAIL: drizzle manifest missing' && exit 1)
USER node
EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
