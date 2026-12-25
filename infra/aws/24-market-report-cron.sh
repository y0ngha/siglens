#!/usr/bin/env bash
#
# infra/aws/24-market-report-cron.sh — 미국 장 마감 글(`/market/daily`) 생성 스케줄 (멱등)
#
# `PATCH /api/cron/market-report`를 EventBridge classic Rule → API Destination으로 평일 20~22시(UTC) 매시 20분·45분·55분에
# 호출한다. EventBridge는 UTC만 지원하고 미국 마감은 서머타임(EDT)에 20:00 UTC, 표준시(EST)에 21:00 UTC라서,
# 규칙은 하나(`cron(20,45,55 20-22 ? * MON-FRI *)`)로 두 계절을 모두 덮는다. 어느 tick이 마감 + 40분 이후인지는 라우트의
# `sessionGate`가 ET 벽시계로 판정하고, 끝난 세션·휴장일·너무 이른 tick은 아무것도 하지 않고 끝난다.
# 마지막 tick(22:55)은 `sessionGate.ts`의 `FINAL_TICK_UTC_HOUR`·`FINAL_TICK_UTC_MINUTE`와 같아야 한다(하루 마지막 tick에서
# `no_row` 알림이 나가고, 지수 공식 종가를 더 기다리지 않는다).
# 20~22 UTC는 DeepSeek 피크 요금 구간 밖이다.
#
# 장 시작 전 글(`MARKET_PREOPEN_ENABLED`, 기본 꺼짐)은 두 번째 규칙(`siglens-market-report-us-preopen`,
# `cron(20,50 12-13 ? * MON-FRI *)`)이 같은 대상으로 부른다. 개장 90분 전(8:00 ET)부터 한 시간이 창이고
# (`sessionGate.ts`의 `PREOPEN_LEAD_MINUTES`·`PREOPEN_WINDOW_MINUTES`) EDT에는 12:20·12:50 UTC, EST에는 13:20·13:50 UTC
# tick이 창 안에 든다 — 첫 tick이 실패해도 한 번 더 시도한다. 창 밖 tick은 마감 글 게이트가 `too_early`로 끝낸다.
# 스위치가 꺼져 있으면 이 tick들은 마감 글 게이트만 거쳐 아무것도 만들지 않는다. 시각 상수를 바꾸면 이 식도 함께 바꾼다.
#
# 한국 장 마감·장 시작 전 글(`MARKET_REPORT_KR_ENABLED`, 기본 꺼짐)은 별도 라우트(`PATCH /api/cron/market-report-kr`, 별도 API
# Destination `siglens-market-report-kr`, 별도 락)를 두 규칙이 부른다. KST는 서머타임이 없어 한 벌이다.
#   - `siglens-market-report-kr-close`: `cron(50 6-8 ? * MON-FRI *)` = 15:50·16:50·17:50 KST. 마감 20분 뒤(15:50)부터 그날 끝까지가
#     창이고(core `MARKET_WRAP_TIMING.kr`), 휴장일·주말은 라우트의 게이트(`KR_EQUITY_SESSION`)가 건너뛴다. 마지막 시(8)는
#     `krSessionGate.ts`의 `KR_FINAL_CLOSE_TICK_UTC_HOUR`와 같아야 한다(그 tick까지 글이 없으면 `no_row` 알림).
#   - `siglens-market-report-kr-preopen`: `cron(0,30 23 ? * SUN-THU *)` = 월~금 08:00·08:30 KST(UTC 23시는 전날이라 일~목). 개장 60분 전
#     (08:00)부터 개장(09:00)까지가 창이라 첫 tick이 실패해도 한 번 더 시도한다.
#   - `siglens-market-report-kr-preopen-late`: `cron(0 0 ? * MON-FRI *)` = 월~금 09:00 KST. 연초 첫 거래일·수능일은 개장이 10:00이라
#     창이 09:00~10:00(`KR_SPECIAL_SESSIONS`)으로 밀리는데 08:00·08:30 tick은 창 앞이라 `too_early`로 끝난다 — 이 tick이 그날의 창 안
#     첫 시도다(게이트는 시작 분을 포함한다). 평소 날의 09:00은 이미 개장 뒤라 `session_started`로 락만 잡았다 풀고 끝난다.
# 스위치가 꺼져 있으면 이 tick들은 락만 잡았다 풀고 끝난다. 시각 상수를 바꾸면 이 식도 함께 바꾼다.
#
# 락(Redis, `handleLeasedCron`)이 겹침을 막고, 라우트는 202를 먼저 돌려준다. 끄는 스위치는 앱 환경 값
# `MARKET_REPORT_ENABLED=false`(SSM `/siglens/MARKET_REPORT_ENABLED`) — 꺼지면 락만 잡았다 풀고 끝난다.
#
# 앱 쪽 전제: 마이그레이션 `market_articles`가 운영 DB에 적용돼 있어야 하고(손으로 먼저), 앱이 배포돼 있어야 한다.
# 선택: SSM `/siglens/OPERATOR_EMAIL`(실패 알림 수신 주소, 없으면 메일만 건너뜀), IndexNow 키.
#
# ⚠️ 이 스크립트는 수동 실행이다. deploy 파이프라인 어디서도 자동 호출하지 않는다.
#    순서: 마이그레이션 → 배포 → 이 스크립트 → 수동 invoke로 202 확인.
#
# 사용법:
#     bash infra/aws/24-market-report-cron.sh
#
set -euo pipefail

source "$(dirname "$0")/lib.sh"
source "$(dirname "$0")/lib-cron.sh"
source "$(dirname "$0")/.env"

REGION="${AWS_REGION:-ap-northeast-2}"

ROLE_NAME=siglens-market-report-eventbridge
DESTINATION_NAME=siglens-market-report
RULE_NAME=siglens-market-report-us-close
PREOPEN_RULE_NAME=siglens-market-report-us-preopen
ENDPOINT="https://siglens.io/api/cron/market-report"
KR_DESTINATION_NAME=siglens-market-report-kr
KR_CLOSE_RULE_NAME=siglens-market-report-kr-close
KR_PREOPEN_RULE_NAME=siglens-market-report-kr-preopen
KR_PREOPEN_LATE_RULE_NAME=siglens-market-report-kr-preopen-late
KR_ENDPOINT="https://siglens.io/api/cron/market-report-kr"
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
aws iam put-role-policy --role-name "$ROLE_NAME" --policy-name siglens-market-report-invoke \
  --policy-document "{
    \"Version\":\"2012-10-17\",
    \"Statement\":[{\"Effect\":\"Allow\",
      \"Action\":\"events:InvokeApiDestination\",
      \"Resource\":[\"arn:aws:events:$REGION:$ACCOUNT_ID:api-destination/$DESTINATION_NAME/*\",
                    \"arn:aws:events:$REGION:$ACCOUNT_ID:api-destination/$KR_DESTINATION_NAME/*\"]}]
  }"
ROLE_ARN="$(aws iam get-role --role-name "$ROLE_NAME" --query 'Role.Arn' --output text)"
log "role $ROLE_NAME ready ($ROLE_ARN)"

### 3) Connection(공유) + API Destination ###
ensure_cron_connection "$REGION" "$CRON_SECRET"
ensure_api_destination "$REGION" "$DESTINATION_NAME" "$ENDPOINT" "$CONNECTION_ARN"

### 4) Rule + target — 평일 20~22시(UTC) 매시 20분·45분·55분 ###
aws events put-rule --name "$RULE_NAME" \
  --schedule-expression "cron(20,45,55 20-22 ? * MON-FRI *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $RULE_NAME ready (MON-FRI at :20, :45 and :55 past 20, 21, 22 UTC)"

aws events put-targets --rule "$RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"market-report\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $RULE_NAME -> $DESTINATION_NAME"

### 4-2) 장 시작 전 글 Rule + target — 평일 12:20·12:50·13:20·13:50 UTC(창 안에 드는 것은 계절마다 둘) ###
aws events put-rule --name "$PREOPEN_RULE_NAME" \
  --schedule-expression "cron(20,50 12-13 ? * MON-FRI *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $PREOPEN_RULE_NAME ready (MON-FRI at :20 and :50 past 12, 13 UTC)"

aws events put-targets --rule "$PREOPEN_RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"market-report\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $PREOPEN_RULE_NAME -> $DESTINATION_NAME"

### 4-3) 한국 장 마감·장 시작 전 글: 별도 API Destination + Rule 둘 ###
# `ensure_api_destination`이 전역 DEST_ARN을 덮어쓰므로 미국 target 연결(위)을 끝낸 뒤에 부른다.
ensure_api_destination "$REGION" "$KR_DESTINATION_NAME" "$KR_ENDPOINT" "$CONNECTION_ARN"

aws events put-rule --name "$KR_CLOSE_RULE_NAME" \
  --schedule-expression "cron(50 6-8 ? * MON-FRI *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $KR_CLOSE_RULE_NAME ready (MON-FRI at :50 past 6, 7, 8 UTC = 15:50, 16:50, 17:50 KST)"
aws events put-targets --rule "$KR_CLOSE_RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"market-report-kr\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $KR_CLOSE_RULE_NAME -> $KR_DESTINATION_NAME"

aws events put-rule --name "$KR_PREOPEN_RULE_NAME" \
  --schedule-expression "cron(0,30 23 ? * SUN-THU *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $KR_PREOPEN_RULE_NAME ready (SUN-THU at 23:00, 23:30 UTC = MON-FRI 08:00, 08:30 KST)"
aws events put-targets --rule "$KR_PREOPEN_RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"market-report-kr\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $KR_PREOPEN_RULE_NAME -> $KR_DESTINATION_NAME"

# 늦게 개장하는 날(연초 첫 거래일·수능일, 10:00 개장)의 창(09:00~10:00) 안 tick. 평소 날에는 `session_started`로 아무것도 하지 않는다.
aws events put-rule --name "$KR_PREOPEN_LATE_RULE_NAME" \
  --schedule-expression "cron(0 0 ? * MON-FRI *)" \
  --state ENABLED --region "$REGION" >/dev/null
log "rule $KR_PREOPEN_LATE_RULE_NAME ready (MON-FRI at 00:00 UTC = 09:00 KST, late-open days only do work)"
aws events put-targets --rule "$KR_PREOPEN_LATE_RULE_NAME" --region "$REGION" \
  --targets "[{\"Id\":\"market-report-kr\",\"Arn\":\"$DEST_ARN\",\"RoleArn\":\"$ROLE_ARN\",\"HttpParameters\":{\"HeaderParameters\":{},\"QueryStringParameters\":{},\"PathParameterValues\":[]}}]" \
  >/dev/null
log "target wired: $KR_PREOPEN_LATE_RULE_NAME -> $KR_DESTINATION_NAME"

### 5) 로그 메트릭 필터 (알람은 07-alarms.sh의 `siglens-p2` 점수 알람이 합산 평가) ###
# `[market-report] run failed`는 `handleLeasedCron`이 수집·작성·저장 단계의 던짐을 기록하는 문구다(고정). 하루 여러
# 번 불리는 크론이라 한 번의 실패는 다음 tick이 재시도하므로 가중치를 낮게 두고, 운영자 메일(첫 실패 1회,
# 마지막 tick까지 글 없음, 이틀 연속 표만 나감)이 사람을 부른다. ASCII 접두만 필터에 쓴다(14-kr-tickers-cron.sh와 같은 근거).
put_filter() {
  aws logs put-metric-filter --log-group-name "$LOG_GROUP" \
    --filter-name "$1" --filter-pattern "$2" \
    --metric-transformations "metricName=P2Score,metricNamespace=Siglens/Alerts,metricValue=$3" \
    --region "$REGION" >/dev/null 2>&1 || log "WARNING: put-metric-filter $1 failed (log group $LOG_GROUP missing?) — re-run after 10-logs.sh"
}
put_filter siglens-market-report-run-failed '"[market-report] run failed"' 34
# 한국 글 크론은 락 이름이 달라 로그 접두도 다르다(`handleLeasedCron`이 `[<name>] run failed`를 쓴다).
put_filter siglens-market-report-kr-run-failed '"[market-report-kr] run failed"' 34
log "metric filters ready (P2Score; alarm is siglens-p2 in 07-alarms.sh)"

log "market-report cron ready — verify with a manual invoke before trusting the schedule:"
log "  curl -i -X PATCH https://siglens.io/api/cron/market-report -H \"Authorization: Bearer \$CRON_SECRET\"  # expect 202"
log "  curl -i -X PATCH https://siglens.io/api/cron/market-report-kr -H \"Authorization: Bearer \$CRON_SECRET\"  # expect 202"
