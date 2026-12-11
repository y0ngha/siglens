#!/usr/bin/env bash
#
# infra/aws/25-market-pulse-cron.sh — 시장 맥박(`market-pulse`) 15분 스케줄 (멱등)
#
# `PATCH /api/cron/market-pulse`를 EventBridge classic Rule → API Destination으로 15분마다(24/7) 호출한다.
# tick마다 거시 지표 스냅샷(`macro_snapshots`)을 쌓고, 뉴스 적재(general·stock·crypto·forex)를 맡고, 18:00 UTC 첫 tick에서
# 보관 기간이 지난 슬롯을 지운다. 어느 단계를 돌릴지(DeepSeek 피크 한도 포함)는 라우트가 판단하므로 규칙은 하나다.
#
# ⚠️ 앱 환경 값 `MARKET_PULSE_ENABLED`·`MARKET_PULSE_NEWS_ENABLED`·`MARKET_EXPECTATIONS_ENABLED`는 **기본 꺼짐**(true/1/on/yes만 켠다)이다.
#    이 규칙을 만들고 수동 invoke로 확인한 **뒤에** 켠다. 먼저 켜면 `seo-prewarm`이 뉴스 4종 적재를 펄스에 넘기고 아무도 적재하지 않는다.
#
# 락(Redis, `handleLeasedCron`)이 겹침을 막고(락 TTL 14분 < tick 15분), 라우트는 202를 먼저 돌려준다. 켜는 스위치는 앱 환경
# 값 `MARKET_PULSE_ENABLED=true`(전체)와 `MARKET_PULSE_NEWS_ENABLED=true`(뉴스 단계만, 꺼져 있으면 `seo-prewarm`이 뉴스를 맡는다)
# — 각각 SSM `/siglens/<이름>`. 전체가 꺼져 있으면 락만 잡았다 풀고 끝난다.
#
# 앱 쪽 전제: 마이그레이션 `macro_snapshots`가 운영 DB에 적용돼 있어야 하고(손으로 먼저), 앱이 배포돼 있어야 한다.
# 선택: SSM `/siglens/OPERATOR_EMAIL`(스냅샷이 4번 연속 실패하면 하루 한 번 메일, 없으면 메일만 건너뜀).
#
# ⚠️ 이 스크립트는 수동 실행이다. deploy 파이프라인 어디서도 자동 호출하지 않는다.
#    적용 순서(이 순서면 뉴스 적재가 비는 구간이 없다):
#      1. 마이그레이션 `macro_snapshots`를 운영 DB에 먼저 적용한다.
#      2. 스위치를 켜지 않은 채(기본 꺼짐) 앱을 배포한다. 이때 `seo-prewarm`이 뉴스 4종을 계속 적재한다
#         (펄스 규칙이 아직 없어도, 있어도 펄스는 아무 단계도 돌지 않는다).
#      3. 이 스크립트로 규칙을 만들고 수동 invoke로 202와 스냅샷 적재를 확인한다.
#      4. SSM에 `MARKET_PULSE_ENABLED=true`(필요하면 `MARKET_EXPECTATIONS_ENABLED=true`)를 두고, 뉴스를 넘기려면 `MARKET_PULSE_NEWS_ENABLED=true`도 두어 앱 환경을 다시 읽게 한다. 이 순간부터 펄스가 뉴스를
#         맡고 `seo-prewarm`은 `articles`·`kr`만 적재한다. 펄스는 적재한 카테고리마다 `seo-prewarm`이 읽는 신선도 표식
#         (`markCronIngested`)도 남겨서, 스위치를 다시 내려도 3시간 간격이 어긋나지 않는다.
#    규칙을 만들기 전에 스위치를 켜면(3번을 건너뛰면) 뉴스 4종 적재가 비므로 그렇게 하지 않는다.
#
# 사용법:
#     bash infra/aws/25-market-pulse-cron.sh
#
set -euo pipefail

source "$(dirname "$0")/lib.sh"
source "$(dirname "$0")/lib-cron.sh"
source "$(dirname "$0")/.env"

REGION="${AWS_REGION:-ap-northeast-2}"

ROLE_NAME=siglens-market-pulse-eventbridge
DESTINATION_NAME=siglens-market-pulse
RULE_NAME=siglens-market-pulse
ENDPOINT="https://siglens.io/api/cron/market-pulse"
LOG_GROUP=/siglens/app

ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"

### 1) CRON_SECRET — 04-params.sh가 이미 게시한 값을 읽기만 한다 ###
CRON_SECRET="$(aws ssm get-parameter --name /siglens/CRON_SECRET --with-decryption \
  --query 'Parameter.Value' --output text --region "$REGION")"
[ -n "$CRON_SECRET" ] || { log "ERROR: /siglens/CRON_SECRET is empty — run 04-params.sh first"; exit 1; }

### 2) IAM 역할 ###
if aws iam get-role --role-name "$ROLE_NAME" >/dev/null 2>&1; then
  log "role $ROLE_NAME exists"
else
  aws iam create-role --role-name "$ROLE_NAME" --assume-role-policy-document '{
       "Version":"2012-10-17",
       "Statement":[{"Effect":"Allow","Principal":{"Service":"events.amazonaws.com"},"Action":"sts:AssumeRole"}]
     }' >/dev/null
  log "role $ROLE_NAME created"
fi
aws iam put-role-policy --role-name "$ROLE_NAME" --policy-name siglens-market-pulse-invoke \
  --policy-document "{
    \"Version\":\"2012-10-17\",
    \"Statement\":[{\"Effect\":\"Allow\",
      \"Action\":\"events:InvokeApiDestination\",
      \"Resource\":\"arn:aws:events:$REGION:$ACCOUNT_ID:api-destination/$DESTINATION_NAME/*\"}]
  }"
ROLE_ARN="$(aws iam get-role --role-name "$ROLE_NAME" --query 'Role.Arn' --output text)"
log "role $ROLE_NAME ready ($ROLE_ARN)"

### 3) Connection(공유) + API Destination ###
ensure_cron_connection "$REGION" "$CRON_SECRET"
ensure_api_destination "$REGION" "$DESTINATION_NAME" "$ENDPOINT" "$CONNECTION_ARN"

### 4) Rule + target — 15분마다 ###
aws events put-rule --name "$RULE_NAME" \
  --schedule-expression "cron(0/15 * * * ? *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $RULE_NAME ready (every 15 minutes, 24/7)"

aws events put-targets --rule "$RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"market-pulse\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $RULE_NAME -> $DESTINATION_NAME"

### 5) 로그 메트릭 필터 (알람은 07-alarms.sh의 `siglens-p2` 점수 알람이 합산 평가) ###
# `[market-pulse] run failed`는 `handleLeasedCron`이 실행기 자체의 던짐을 기록하는 문구다(고정). 단계별 실패는 각 단계가
# 삼키고 `[market-pulse] <step> step failed`로만 남기므로 이 문구는 크론 전체가 무너질 때만 난다. 하루 96번 불리는 크론이라
# 한 번의 실패는 다음 tick이 재시도하므로 가중치를 낮게 두고, 스냅샷 4번 연속 실패는 앱이 보내는 운영자 메일(하루 한 번)이
# 사람을 부른다. ASCII 접두만 필터에 쓴다(14-kr-tickers-cron.sh와 같은 근거).
put_filter() {
  aws logs put-metric-filter --log-group-name "$LOG_GROUP" \
    --filter-name "$1" --filter-pattern "$2" \
    --metric-transformations "metricName=P2Score,metricNamespace=Siglens/Alerts,metricValue=$3" \
    --region "$REGION" >/dev/null 2>&1 || log "WARNING: put-metric-filter $1 failed (log group $LOG_GROUP missing?) — re-run after 10-logs.sh"
}
put_filter siglens-market-pulse-run-failed '"[market-pulse] run failed"' 34
log "metric filters ready (P2Score; alarm is siglens-p2 in 07-alarms.sh)"

log "market-pulse cron ready — verify with a manual invoke before trusting the schedule:"
log "  curl -i -X PATCH https://siglens.io/api/cron/market-pulse -H \"Authorization: Bearer \$CRON_SECRET\"  # expect 202"
