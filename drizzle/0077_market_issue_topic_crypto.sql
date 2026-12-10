-- topic 허용 집합에 'crypto'를 더한다. 새 집합은 옛 집합을 포함하므로 기존 행은 이미 새 CHECK를 만족한다.
-- 그래서 NOT VALID로 더해 전체 테이블 스캔과 긴 ACCESS EXCLUSIVE 잠금을 피한다(새 쓰기에는 즉시 적용된다).
-- 이 마이그레이션에서는 VALIDATE하지 않는다. 필요하면 별도로 `ALTER TABLE ... VALIDATE CONSTRAINT`를 실행한다.
ALTER TABLE "market_issues" DROP CONSTRAINT "market_issues_topic_check";--> statement-breakpoint
ALTER TABLE "market_news" DROP CONSTRAINT "market_news_topic_check";--> statement-breakpoint
ALTER TABLE "market_issues" ADD CONSTRAINT "market_issues_topic_check" CHECK ("market_issues"."topic" IN ('monetary_policy','macro_surprise','fiscal','trade_sanctions','war_conflict','financial_system','market_structure','megacap','crypto','other')) NOT VALID;--> statement-breakpoint
ALTER TABLE "market_news" ADD CONSTRAINT "market_news_topic_check" CHECK ("market_news"."topic" IN ('monetary_policy','macro_surprise','fiscal','trade_sanctions','war_conflict','financial_system','market_structure','megacap','crypto','other')) NOT VALID;