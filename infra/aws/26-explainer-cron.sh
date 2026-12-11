#!/usr/bin/env bash
#
# infra/aws/26-explainer-cron.sh — 이슈 해설(`explainer`) 매시간 스케줄 (멱등)
#
# `PATCH /api/cron/explainer`를 EventBridge classic Rule → API Destination으로 매시 30분(UTC)에 호출한다. 라우트는 공개된
# 이슈 중 해설이 필요한 것에 공식 근거 문서로 쓴 해설 구역을 붙인다(쓰기 + 문장별 검증 + 다른 모델의 읽기 감사). 이슈가
# 공개된 뒤 한 시간 안에 붙게 하려고 매시간이다. 해설이 필요한 이슈가 없는 시간은 DB 한 번 읽고 끝나 비용이 거의 없다.
# 모델 호출이 여러 번 이어지지만, 이슈 해설은 이슈가 공개되는 시각에 맞춰야 해서 DeepSeek 피크 회피는 포기했다.
#
# 거시 용어 해설(CPI·FOMC 같은 용어 글)은 이 크론이 만들지 않는다. 주제 목록 전체를 `scripts/explainer/generateAll.ts`로 한 번에
# 쓴다(가이드처럼 운영자가 돌린다).
#
# 락(Redis, `handleLeasedCron`)이 겹침을 막고(락 TTL 20분 < 주기 60분, 데드라인 15분), 라우트는 202를 먼저 돌려준다. 끄는 스위치는
# 앱 환경 값 `EXPLAINER_ENABLED`(SSM `/siglens/EXPLAINER_ENABLED`)이고 **기본 꺼짐**이다 — `true`로 둘 때만 글을 만든다. 꺼져
# 있으면 락만 잡았다 풀고 끝난다.
#
# 앱 쪽 전제: 마이그레이션이 운영 DB에 적용돼 있어야 하고(손으로 먼저), 앱이 배포돼 있어야 한다. 선택: SSM `/siglens/OPERATOR_EMAIL`
# (이슈 해설 실패 알림), `/siglens/DEEPSEEK_API_KEY`(읽기 감사 모델 키 — 없으면 감사에 실패한 글로 처리돼 해설이 붙지 않는다).
#
# ⚠️ 이 스크립트는 수동 실행이다. deploy 파이프라인 어디서도 자동 호출하지 않는다. 켜기 전 순서:
#      1. 마이그레이션을 운영 DB에 먼저 적용한다.
#      2. 앱을 배포한다(`EXPLAINER_ENABLED`는 비워 둔다).
#      3. 이 스크립트로 규칙을 만든다(규칙은 만들어져도 스위치가 꺼져 있어 아무것도 하지 않는다).
#      4. 이슈 해설의 공식 근거 주소가 실제로 받아지는지 한 번 확인하고, `EXPLAINER_ENABLED=true`로 켠다.
#      5. 수동 invoke로 202를 확인하고 로그 `[explainer]`를 본다.
#
# 사용법:
#     bash infra/aws/26-explainer-cron.sh
#
set -euo pipefail

source "$(dirname "$0")/lib.sh"
source "$(dirname "$0")/lib-cron.sh"
source "$(dirname "$0")/.env"

REGION="${AWS_REGION:-ap-northeast-2}"

ROLE_NAME=siglens-explainer-eventbridge
DESTINATION_NAME=siglens-explainer
RULE_NAME=siglens-explainer
ENDPOINT="https://siglens.io/api/cron/explainer"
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
aws iam put-role-policy --role-name "$ROLE_NAME" --policy-name siglens-explainer-invoke \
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

### 4) Rule + target — 매시 30분(UTC) ###
aws events put-rule --name "$RULE_NAME" \
  --schedule-expression "cron(30 * * * ? *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $RULE_NAME ready (hourly at :30 UTC)"

aws events put-targets --rule "$RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"explainer\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $RULE_NAME -> $DESTINATION_NAME"

### 5) 로그 메트릭 필터 (알람은 07-alarms.sh의 `siglens-p2` 점수 알람이 합산 평가) ###
# `[explainer] run failed`는 `handleLeasedCron`이 실행기 자체의 던짐을 기록하는 문구다(고정). 이슈 하나의 실패는 라우트가
# 삼키고 시도 횟수로 세므로 이 문구는 크론 전체가 무너질 때만 난다. 매시간이라 다음 시간에 다시 시도하고 장애가 이어지면
# 한 시간에 한 번씩 쌓이므로 가중치를 낮게 둔다.
# ASCII 접두만 필터에 쓴다(14-kr-tickers-cron.sh와 같은 근거).
put_filter() {
  aws logs put-metric-filter --log-group-name "$LOG_GROUP" \
    --filter-name "$1" --filter-pattern "$2" \
    --metric-transformations "metricName=P2Score,metricNamespace=Siglens/Alerts,metricValue=$3" \
    --region "$REGION" >/dev/null 2>&1 || log "WARNING: put-metric-filter $1 failed (log group $LOG_GROUP missing?) — re-run after 10-logs.sh"
}
put_filter siglens-explainer-run-failed '"[explainer] run failed"' 3
log "metric filters ready (P2Score; alarm is siglens-p2 in 07-alarms.sh)"

log "explainer cron ready — verify with a manual invoke before trusting the schedule:"
log "  curl -i -X PATCH https://siglens.io/api/cron/explainer -H \"Authorization: Bearer \$CRON_SECRET\"  # expect 202"
