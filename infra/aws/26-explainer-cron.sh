#!/usr/bin/env bash
#
# infra/aws/26-explainer-cron.sh — 용어 해설(`explainer`) 하루 한 번 스케줄 (멱등)
#
# `PATCH /api/cron/explainer`를 EventBridge classic Rule → API Destination으로 매일 04:30 UTC(13:30 KST)에 호출한다.
# 라우트는 주 1편 한도 안에서 대기열 맨 앞 주제 하나를 공식 근거 문서로 쓰고 검증한다(쓰기 + 문장별 검증 + 다른 모델의
# 읽기 감사). 모델 호출이 여러 번 이어지므로 DeepSeek 피크(평일 UTC [01:00,04:05)·[06:00,10:05)) 밖으로 잡았다.
#
# 락(Redis, `handleLeasedCron`)이 겹침을 막고(락 TTL 20분), 라우트는 202를 먼저 돌려준다. 끄는 스위치는 앱 환경 값
# `EXPLAINER_ENABLED`(SSM `/siglens/EXPLAINER_ENABLED`)이고 **기본 꺼짐**이다 — `true`로 둘 때만 글을 만든다. 꺼져 있으면
# 락만 잡았다 풀고 끝난다. 주간 "이번 주 발행 목록"은 새 규칙이 아니라 기존 `21-feedback-digest-cron.sh`의 월요일(KST)
# 구역이다.
#
# 앱 쪽 전제: 마이그레이션 `0078_guide_origin`(guide_entries.origin 등과 explainer_attempts)이 운영 DB에 적용돼 있어야 하고
# (손으로 먼저), 앱이 배포돼 있어야 한다. 선택: SSM `/siglens/OPERATOR_EMAIL`(감사 실패·시도 상한 알림),
# `/siglens/DEEPSEEK_API_KEY`(읽기 감사 모델 키 — 없으면 감사에 실패한 글로 처리돼 공개 주소가 없다(404)), `/siglens/EMAIL_REPORT_SIGNING_SECRET`
# (주간 메일의 내리기 링크 서명).
#
# ⚠️ 이 스크립트는 수동 실행이다. deploy 파이프라인 어디서도 자동 호출하지 않는다. 켜기 전 순서:
#      1. 마이그레이션을 운영 DB에 먼저 적용한다.
#      2. 앱을 배포한다(`EXPLAINER_ENABLED`는 비워 둔다).
#      3. 이 스크립트로 규칙을 만든다(규칙은 만들어져도 스위치가 꺼져 있어 아무것도 하지 않는다).
#      4. `explainerTopics.ts`의 공식 근거 주소가 실제로 받아지는지 한 번 확인하고, `EXPLAINER_ENABLED=true`로 켠다.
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

### 4) Rule + target — 매일 04:30 UTC ###
aws events put-rule --name "$RULE_NAME" \
  --schedule-expression "cron(30 4 * * ? *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $RULE_NAME ready (daily at 04:30 UTC)"

aws events put-targets --rule "$RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"explainer\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $RULE_NAME -> $DESTINATION_NAME"

### 5) 로그 메트릭 필터 (알람은 07-alarms.sh의 `siglens-p2` 점수 알람이 합산 평가) ###
# `[explainer] run failed`는 `handleLeasedCron`이 실행기 자체의 던짐을 기록하는 문구다(고정). 주제 하나의 실패는 라우트가
# 삼키고 시도 횟수로 세므로 이 문구는 크론 전체가 무너질 때만 난다. 하루 한 번이라 다음 날 다시 시도하므로 가중치를 낮게 둔다.
# ASCII 접두만 필터에 쓴다(14-kr-tickers-cron.sh와 같은 근거).
put_filter() {
  aws logs put-metric-filter --log-group-name "$LOG_GROUP" \
    --filter-name "$1" --filter-pattern "$2" \
    --metric-transformations "metricName=P2Score,metricNamespace=Siglens/Alerts,metricValue=$3" \
    --region "$REGION" >/dev/null 2>&1 || log "WARNING: put-metric-filter $1 failed (log group $LOG_GROUP missing?) — re-run after 10-logs.sh"
}
put_filter siglens-explainer-run-failed '"[explainer] run failed"' 10
log "metric filters ready (P2Score; alarm is siglens-p2 in 07-alarms.sh)"

log "explainer cron ready — verify with a manual invoke before trusting the schedule:"
log "  curl -i -X PATCH https://siglens.io/api/cron/explainer -H \"Authorization: Bearer \$CRON_SECRET\"  # expect 202"
