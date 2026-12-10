# `widgets/` — Self-Contained UI Compositions

> Widget은 자기 완결적 UI 단위다. 데이터 fetch, 렌더링, 내부 상호작용을 소유.

## 의존 방향

widgets는 `features/`, `entities/`, `shared/`를 import 가능. **상위 레이어(pages/views, app)를 import할 수 없다.**

## widgets 간 import 금지

다른 위젯의 파일을 import하지 않는다(루트 `CLAUDE.md`; 프로덕션 파일은 `src/__tests__/guards/noCrossWidgetImports.test.ts`가 강제). 공용 훅·컴포넌트는 `shared/`·`entities/`로 내리고 위젯 조합은 `views/`·`app/`에서 한다.

## 데이터 접근과 `utils/`

UI 파일의 데이터 접근과 훅의 타입 import는 `REACT.md#RQ-1`·`#RQ-2`, `hooks/`·`utils/` 분리는 `REACT.md` "Widget / Feature / Entity Folder Structure", 위젯 전용 헬퍼의 승격은 `src/shared/CLAUDE.md` 규칙 4를 따른다.
