# MONO — 현재 아키텍처

2026-09-18 구현 기준. 이전 Drizzle·도메인별 폴더 제안은 현재 구조가 아니다. 페이지 확장은 [개발 가이드](development.md)를 따른다.

## 실행 구조

```mermaid
flowchart LR
  Browser[웹 브라우저] --> Page[Next.js 서버 페이지]
  Browser --> Commands[POST /api/commands]
  AI[외부 AI] --> MCP[/api/mcp · OAuth]
  Page --> Snapshot[snapshot · 읽기 서비스]
  Commands --> Execute[execute · 변경 서비스]
  MCP --> Snapshot
  MCP --> Execute
  Browser --> Assets[/api/assets · 자산 조회]
  MCP --> Assets
  Assets --> DB[(Neon PostgreSQL)]
  Browser --> Photos[/api/wine/id/photo]
  Photos --> Upload
  Snapshot --> DB[(Neon PostgreSQL)]
  Execute --> DB
  Upload --> DB
  Photos --> DB
```

- Next.js 16 App Router, React 19, TypeScript. Node.js **22.x**, Vercel `sin1`.
- PostgreSQL + `pg` 풀, 명시적 SQL 트랜잭션. ORM/Drizzle, Redis, 큐, 독립 백엔드는 없다.
- Better Auth + OAuth Provider로 웹 세션과 MCP 위임 인증을 제공한다. Neon Auth를 사용하는 구조가 아니다.
- 외부 AI가 질문·추론을 수행한다. 서버는 LLM을 호출하지 않는다. 앱 내 채팅·OCR·자동 웹 이미지 수집·실시간 동기화는 없다(집밥 링크 미리보기는 og 태그를 읽어 보여줄 뿐 저장하지 않는다).

## 실제 파일 지도

| 파일/경로 | 역할 |
|---|---|
| `src/app/(family)/[[...path]]/page.tsx` | 인증된 모든 업무 페이지의 catch-all. 경로 allowlist, UUID 경로 검사, webActor, snapshot, AppShell 전달. params/searchParams는 Promise |
| `src/components/app-shell.tsx` | 공통 메뉴·경로 분기·폼·저장·새로고침. 커피·와인 상세·설정 등 기존 화면 |
| `src/components/workspace-home.tsx` | 모듈 진입 중심 홈 |
| `src/components/wine-cellar.tsx` | 와인 대시보드·검색·정렬·반응형 목록 |
| `src/components/record-form.tsx` | FormSpec 기반 입력·오류·중복 키 유지 |
| `src/lib/contracts.ts` | Zod commandSchemas, Operation, 공통 목록 입력 |
| `src/lib/types.ts` | Actor, Scope, Snapshot 및 도메인 타입 |
| `src/server/service.ts` | execute, snapshot, 소유권·버전·재고 규칙, 변경 로그 |
| `src/server/db.ts` | pg Pool(max 5), 파라미터 쿼리, transaction, DATE 문자열 파서 |
| `src/server/security.ts` | webActor/mcpActor, 활성 멤버십·scope, Origin, DB 기반 rateLimit, 오류 응답 |
| `src/server/auth.ts` | Google 로그인, OWNER_EMAIL 최초 소유자, 초대 검증, OAuth/JWT 발급·폐기 |
| `src/server/mcp.ts` | 24개 도구 등록(여는 것만 적는 목록), 등록·수정과 와인 정정 명령 묶기, scope별 노출, 서비스 호출, 결과·오류 변환 |
| `src/lib/mcp-guide.ts`, `src/components/mcp-guide.tsx` | 설정에서 보여주는 도구 목록과 사용 안내. 도구 이름의 기준이라 여기에 없으면 서버 등록이 타입 오류다 |
| `src/server/wine-photos.ts` | 사진 검증·압축·권한·버전·중복 방지·저장 |
| `src/lib/wine-cellar.ts` | 웹·MCP가 공유하는 최근 구입가/평점 계산, 필터·정렬, 가격 구간, 공유 페이지 타입 |
| `src/server/wine-placements.ts`, `src/components/wine-cellar-map.tsx` | 셀러 위치(층별 병 수) 규칙과 셀러 배치 화면·위치 수정 시트. 층 수·용량은 `lib/wine-cellar.ts` 상수 |
| `src/server/wine-shares.ts`, `src/app/share/wine/[token]`, `/api/share/wine/*`, `/api/wine/shares` | 와인 목록 공유. 로그인 없는 공개 페이지·사진·투표와 셀러의 공유 목록 |
| `src/server/cash.ts`, `cash-parser.ts`, `src/lib/cash.ts` | 웹 전용 XLSX 원본 저장·검증·집계. 공통 snapshot과 분리 |
| `src/lib/pregnancy.ts`, `src/server/pregnancy.ts`, `/api/baby/pregnancy` | 꼬미 임신 기록. 웹 전용, 공통 snapshot·MCP와 분리. 계산 규칙은 lib가 단일 기준 |
| `src/lib/baking/` | 베이킹 레시피 정적 데이터(`recipes/{id}.ts`)와 등록 목록·합계·검색 함수. DB·API·MCP 없음. 추가 절차는 [베이킹 문서](baking/README.md) |
| `src/lib/meals.ts`, `src/server/meals.ts`, `src/server/link-preview.ts`, `/api/meals`, `/api/meals/preview` | 집밥 요리 목록. 공통 snapshot과 분리, 쓰기는 execute(`meal_*`), MCP는 추가·조회만. 링크 썸네일은 저장하지 않고 og 태그를 읽는다. [집밥 문서](meals/README.md) |
| `src/lib/fridge.ts`, `src/server/fridge.ts`, `/api/fridge` | 냉장고 재료(냉장·냉동, 넣은 날). 공통 snapshot과 분리, 쓰기는 execute(`fridge_*`). 넣기(`fridge_add`)와 조회(`fridge_list` 도구)만 MCP에 열고 나머지는 웹 전용. 집밥 재료 매칭은 lib가 단일 기준. [냉장고 문서](fridge/README.md) |
| `src/lib/luxury.ts`, `src/server/luxury.ts`, `/api/luxury`, `/api/luxury/{id}/photo` | 명품 적립·구매 기록과 물건 사진. 공통 snapshot과 분리, 쓰기는 execute(`luxury_*`), 모두 웹 전용(MCP 없음). 남은 돈·내역 계산은 lib가 단일 기준. [명품 문서](luxury/README.md) |
| `src/lib/assets.ts` | 자산 그룹 카탈로그·분류 룰·집계 순수 함수. 웹·서버·MCP가 공유하는 단일 기준 |
| `src/server/assets.ts`, `/api/assets` | 자산 스냅샷 저장·조회. 공통 snapshot과 분리하고 쓰기는 execute 경유 |
| `src/lib/asset-plans.ts`, `src/server/asset-plans.ts` | 분할매수 전략. 연금저축·IRP 고정 상수와 월급·현금 그룹 저장·조회(`/api/assets?view=plans`) |
| `db/migrations/*.sql` | 적용 순서가 있는 실제 도메인 스키마 |

`(family)`는 URL에 포함되지 않는다. 별도 `(family)/layout.tsx`나 `modules/*/repository.ts`, `/api/coffee/*`는 브랜드 이미지(`/api/coffee/brands/{id}/photo`)만 있다. 새 페이지 파일 하나를 추가하는 것만으로 기존 공통 메뉴가 자동 연결되지는 않는다.

## 인증과 접근 경계

Actor는 `{userId, householdId, role, scopes, channel, clientId?}`다. 입력에서 사용자·공간 ID를 받지 않고 검증된 인증으로 생성한다. `household_id`는 공유 공간의 내부 경계로 유지한다. MONO라는 개인용 표현으로 바꾸어도 데이터 격리는 제거하지 않는다.

웹은 Better Auth 세션, MCP는 OAuth Bearer token을 사용한다. Google access token을 MCP에 재사용하지 않는다. MCP는 DCR, Authorization Code+PKCE(S256), discovery, resource 검증, refresh를 지원한다. CIMD 전용 연결은 구현하지 않았다. access token 15분, refresh token 30일 설정이다.

scope는 `coffee:read/write`, `wine:read/write`, `asset:read/write`, `meal:read/write`(냉장고 `fridge_*`도 같이 쓴다). 명품 `luxury_*`는 `asset:*`를 같이 쓴다. `baby:write`는 MCP의 꼬미 태동 추가(`baby_record_movement`)만 허용하며 조회 scope는 없다. 명령별 scope는 `src/lib/contracts.ts`의 `commandScopes`가 단일 기준이며 `Record<Operation, Scope | null>`이라 새 명령을 넣지 않으면 타입 검사가 실패한다. 접두사 추론을 쓰면 새 도메인이 `wine:write`로 공개된다. discovery와 401 challenge는 `allScopes`에서 파생한다. 다만 발급되는 access token의 scope는 `oauthResource` 행의 `allowedScopes`와 교집합으로 좁혀지고, 이 행은 `auth.ts`의 `resources` 설정에서 시드된다. 기본 시드 모드가 `insertOnly`라 한번 만들어진 행은 갱신되지 않으므로 `resourceSeedMode: "merge"`를 유지해야 `allScopes`에 추가한 scope가 실제 토큰까지 전달된다. 교집합이 비지 않으면 조용히 깎이므로 오류가 나지 않는다. scope만으로 소유권을 대체하지 않는다. 관리자는 공용 항목을 수정할 수 있고 구성원은 본인이 만든 항목을 수정한다. 평가·세팅은 본인 기록이다. 본인 AI 연결을 해제하면 저장된 동의와 토큰 및 JWT 발급시각 차단으로 기존 토큰이 무효화된다. 동적 등록된 AI 클라이언트는 등록할 때의 scope만 요청할 수 있어(`client.scopes`), 새 scope는 AI 앱에서 커넥터를 삭제하고 다시 추가해야 받는다. 같은 등록으로 새 scope를 요청하면 `invalid_scope`다. 매 요청 활성 멤버십을 확인한다.

**iOS 단축어(Siri)는 별도 개인 토큰을 쓴다.** 단축어는 웹 쿠키나 15분짜리 OAuth 토큰을 갱신할 수 없어, `/settings`에서 만든 만료 없는 토큰을 `Authorization: Bearer mono_…` 헤더로 받는다(접속 로그에 남는 URL에는 넣지 않는다). `shortcut_tokens`(027)에는 SHA-256만 저장하고 원문은 만들 때 한 번만 보여준다. `server/shortcuts.ts`의 `shortcutActor`가 해제 여부·토큰 scope·활성 멤버십을 매번 확인하고 `channel: "shortcut"`, 빈 `scopes`의 Actor를 만들므로 공통 명령·MCP에는 쓸 수 없다. 쿠키를 받지 않아 `/api/shortcuts/movement`에는 sameOrigin이 없다. 지금 허용하는 일은 `baby:movement`(태동 추가) 하나이며, 다른 기능을 열 때는 새 scope를 더하고 기존 토큰의 권한은 넓히지 않으며 설정 화면 안내인 `lib/shortcut-guide.ts`에도 항목을 더한다. 구성원 접근을 해제하면 토큰도 함께 해제한다. 만드는 법은 [꼬미 문서](kkomi/README.md#ios-단축어siri로-태동-기록)에 있다.

**로그인 없이 열리는 예외는 와인 목록 공유뿐이다.** `/share/wine/{token}`과 `/api/share/wine/{token}/*`는 Actor 없이 토큰으로 찾은 `wine_shares` 행의 `household_id`·`wine_ids`·만료·끄기 조건만으로 읽고, 투표 쓰기는 sameOrigin·IP 빈도·크기·공유당 인원 상한을 적용한다. 공유 만들기·끄기와 결과 조회는 일반 인증 경계(웹 전용 명령, `/api/wine/shares`) 안에 있다.

UI 숨김은 보안 검사가 아니다. 쿠키 기반 변경은 sameOrigin, 모든 서버 입구는 인증과 권한 검사를 유지한다. RLS를 쓰고 있다고 가정하지 않는다. 현재는 애플리케이션에서 공간 조건과 관계 검사를 적용하며 일부 관계는 복합 FK가 보강한다. 운영 DB 역할은 현재 owner 역할이므로 최소권한 전용 역할은 후속 운영 개선이다.

## 변경과 조회

`POST /api/commands` → 입력 크기/Origin/인증/빈도 검사 → `execute` → Zod → scope → 트랜잭션. `mutation_requests`의 공간·사용자·UUID 키와 입력 해시/결과로 중복을 막는다. 주요 수정은 version 충돌을 409로 거부한다. `activity_log`에는 공통 명령의 작업자·경로·라벨이 남는다. 사진 업로드는 별도 요청 테이블을 사용하며 현재 공통 activity_log에는 남지 않는다.

와인 재고는 `SUM(wine_stock_events.delta)`. 와인 행을 FOR UPDATE로 잠근 뒤 별도 쿼리로 잔량을 읽고 입고/소비/조정/취소를 원자적으로 기록한다. 재고 컬럼을 직접 덮어쓰지 않는다. 수량 수정(`wine_adjust_stock`)은 목표 병 수를 받아 차이만큼 `adjust` 이벤트를 남기며, 화면에서 본 재고(`expected_stock`)가 잠근 뒤 읽은 합계와 다르면 409로 거부한다. 음수 재고, 중복 취소는 거부한다. 취소는 원본 삭제가 아닌 반대 이벤트다. 예외는 와인 삭제(`wine_delete`, 웹 전용)로, 잘못 등록한 와인의 시음 → 재고 이벤트 → 구매 → 와인 행을 한 트랜잭션에서 지운다(사진은 CASCADE). 공유의 `wine_ids` 배열은 그대로 두고 읽을 때 없는 와인을 거른다.

셀러 위치는 재고와 별개인 현재 상태다(017 `wine_cellar_placements`, 와인×층의 병 수, 와인 삭제 시 CASCADE). 와인별 합계 ≤ 재고, 층별 합계 ≤ 층 용량(8)을 지킨다. 층 용량은 여러 와인에 걸친 조건이라 와인 행 잠금 뒤 공간 단위 advisory lock(`wine_cellar:{household}`)을 잡고 검사한다. 순서는 항상 와인 행 → 셀러 잠금이다. `wine_set_placement`는 한 와인의 위치 전체를 바꾸며 화면에서 본 위치(`expected_placements`)가 다르면 409. 소비·감소 조정·입고 취소로 재고가 줄면 같은 트랜잭션에서 셀러 병을 뺀다: 고른 층(`shelf`) → 자리 없는 병 → 한 층에만 있으면 그 층 순서이고, 여러 층이라 정할 수 없으면 `SHELF_REQUIRED`(409)로 거부한다. 소비 취소로 돌아온 병은 원래 층으로 돌리지 않고 자리 없는 병이 된다.

`snapshot`은 읽기 전용 REPEATABLE READ 트랜잭션에서 공간·허용 도메인 데이터를 반환한다. 페이지 최초 진입과 `/api/data` 새로고침이 같은 서비스를 쓴다. 저장 후 재조회하며 외부 AI 변경은 새로고침으로 확인한다. 도메인 전체를 읽는 방식이므로 대량 데이터에서는 전용 SQL 조회·페이지네이션을 추가한다. MCP 페이지 제한은 DB 조회량 제한을 의미하지 않는다.

## 사진과 영속성

와인 사진은 `wine_photos.content`의 bytea다. 원본 최대 약 2MB를 검증하고 최대 1,000px/300KB WebP로 축소, EXIF/위치정보를 제거한다. 원본은 보관하지 않는다. `wine_photo_requests`로 멱등성을 처리한다. `/api/wine/{id}/photo`는 웹 세션만 받는다(MCP 토큰·도구 없음). `?v=version` 요청은 `private, max-age=31536000, immutable`, 그 외는 private/no-store로 반환한다. 공유 링크의 사진은 별도 `/api/share/wine/{token}/photo/{id}`가 공유에 든 와인만 private 1시간 캐시로 반환한다. 목록에는 has_photo만 넣는다.

커피 브랜드 대표 이미지는 `coffee_brand_photos.content`의 bytea이며 같은 `normalizePhoto`를 쓴다. `/api/coffee/brands/{id}/photo`는 웹 세션만 받는다(업로드·조회 모두 MCP 토큰 불가). 브랜드 version으로 캐시 주소를 바꾼다. 원두 image_url은 외부 HTTPS 주소다. 와인 사진과 혼동하지 않는다. Vercel Blob/S3는 현재 필요 없으며 서버리스 파일시스템에는 영구 데이터를 저장하지 않는다. 사진 저장 방식을 바꿀 기준과 절차는 [사진 저장 방식](image-storage.md)에 있다. `db:export`는 사진 base64도 포함하지만 인증·이관 원본까지 복원하는 도구는 아니다.

## 환경과 변경 정책

로컬 `.env.local`은 개발 DB, `.env.vercel.local`은 명시 실행용 운영 값이다. 자동화 테스트는 로컬 `_test` DB를 초기화한다. 운영/개발/테스트를 섞지 않는다. 적용한 SQL은 수정하지 않고 새 migration을 추가한다. 빌드는 DB를 변경하지 않는다. 코드 롤백과 DB 복구는 별개다. 자세한 절차는 [운영 문서](deployment.md)에 있다.

## 자산 스냅샷

`/assets/status`(현황)와 `/assets/trend`(추이)는 한 컴포넌트의 두 화면으로 같은 전용 `/api/assets`로 조회하고 쓰기는 공통 `POST /api/commands`를 쓴다. 자산 시계열을 공통 `snapshot`에 넣지 않은 이유는 `snapshot`이 도메인 전체를 매번 읽고 모든 MCP 조회 도구가 그것을 호출하기 때문이다. `asset_snapshots`는 `(household_id, owner_id, as_of)`가 유일하며 같은 날 재등록은 `asset_snapshot_items` 전체 교체다. 그룹 합계는 항목에서 유도하고 별도 합계 테이블을 두지 않는다. 금액은 `bigint`이고 `pg`가 int8을 문자열로 반환하므로 조회에서 `::float8`로 캐스팅한다. 자산 그룹은 코드 상수이며 `group_key`에 SQL CHECK를 걸지 않는다. 종목 이름의 네이버 증권 링크는 `GET /api/assets/stock`이 외부 자동완성으로 주소를 찾아 302로 보낸다. 공간 데이터는 읽지 않는다. 분할매수 전략(`/assets/strategy`)은 `asset_buy_plans`·`asset_buy_plan_items`에 소유자×그룹(월급·현금) 단위로 저장하고 `GET /api/assets?view=plans`로 읽는다. 쓰기는 웹 전용 명령 `asset_save_buy_plan`이다. 부동산 순자산은 구성원이 아닌 공간×월 한 값이라 `asset_real_estate`에 따로 저장하고(웹 전용 `asset_save_real_estate`·`asset_delete_real_estate`), 조회는 종합 보기에서만 가상의 소유자 `real_estate`로 시계열에 더한다(`?realty=hide`면 빼고). 종목 입력의 검색은 `GET /api/assets/stock/search`가 같은 자동완성으로 후보를 돌려준다. 연금저축·IRP는 코드 상수다. 자세한 규칙은 [자산관리 문서](assert-management/README.md)에 있다.

## 꼬미 기록

`/baby/pregnancy`는 전용 `/api/baby/pregnancy`(조회·create/update/delete/settings)와 `/api/baby/pregnancy/photo/{id}`를 쓰며 008·009·012·013·015·016·020 migration이 필요하다(015·016은 태동, 020은 출산일). 공통 snapshot·OAuth scope·MCP에는 넣지 않았다. 진행 중 타이머는 서버가 아니라 입력 기기의 localStorage에 있고, 종료한 기록은 클라이언트가 만든 `request_key`로 재전송해도 한 건만 남는다. 출혈·진료 사진은 `wine-photos.ts`의 `normalizePhoto`로 정규화한 bytea만 저장한다. 자세한 규칙은 [꼬미 문서](kkomi/README.md).

## 집밥

`/hobby/meals`는 018 migration의 `meal_dishes`를 전용 `GET /api/meals`로 읽고 공통 `POST /api/commands`로 쓴다. 자산처럼 공통 snapshot에 넣지 않았다. 링크 미리보기 `GET /api/meals/preview`는 서버가 외부 주소로 요청하는 유일한 사용자 입력 경로라 매 이동마다 사설 주소를 막는다(DNS 확인 뒤 연결하므로 DNS rebinding까지 막지는 못한다). 자세한 규칙은 [집밥 문서](meals/README.md).

## 냉장고

`/hobby/fridge`는 021·022 migration의 `fridge_items`를 전용 `GET /api/fridge`로 읽고 공통 `POST /api/commands`(`fridge_*`)로 쓴다. 공통 snapshot에 넣지 않았고 새 scope 없이 `meal:*`를 같이 쓴다. MCP에는 `fridge_add`(넣기, `meal:write`)와 `fridge_list`(조회, `meal:read`, `listFridge` 호출)만 열고 빼기·되돌리기·칸 옮기기·이름 고치기는 `webOnlyCommands`로 둔다(도구 목록에서 빠지고 MCP 채널 execute는 FORBIDDEN). 화면은 `/api/meals`도 함께 읽어 집밥 메인 재료와 맞춘다. 자세한 규칙은 [냉장고 문서](fridge/README.md).

## 명품

`/hobby/luxury`는 025·026 migration의 `luxury_deposits`·`luxury_items`·`luxury_item_photos`를 전용 `GET /api/luxury`로 읽고 공통 `POST /api/commands`(`luxury_*`)로 쓴다. 남은 돈은 저장하지 않고 적립·차감 합계(차감은 음수 금액) − 산 가격 합계로 계산한다. 새 scope 없이 `asset:*`를 같이 쓰고, `luxury_*`는 모두 `webOnlyCommands`라 MCP 도구가 없다. 사진은 커피 브랜드 사진과 같은 방식(`/api/luxury/{id}/photo`, 물건 version 확인, `normalizePhoto`)이다. 자세한 규칙은 [명품 문서](luxury/README.md).

## 가계부 원본 파일

`/cash`는 전용 `/api/cash` 및 `/api/cash/files`를 사용한다. cash_files의 공간·정규화 파일명 키로 bytea 최신 1개만 저장하며 005 migration이 필요하다. 파싱 결과는 최대 8개 파일의 5분 메모리 캐시이고 거래별 영속 저장은 없다. 신규 데이터는 기존 OAuth scope나 snapshot에 추가하지 않았다. 자세한 업로드·권한·평균 규칙은 [가계부 문서](cash-money/README.md)를 따른다.

## 단일 HTML 실행

`/cash/old`는 보호된 `/api/html-pages/cash-old` 소스를 `SingleHtmlPage`가 opaque-origin sandbox iframe으로 실행한다. 서버 등록 목록의 HTML만 사용한다. 부모 앱은 인증된 파일 API에서 엑셀을 한 번씩 받아 지정 iframe에 전달하고, iframe은 앱 저장소/인증/API/외부 네트워크에 직접 접근하지 않는다. 기존 frame 보안 헤더는 유지한다. 라이브러리는 로컬 패키지를 인라인으로 공급하며 Vercel tracing에 명시한다. [추가 절차와 제한](single-html-pages.md).

`/etc/html/{uuid}`는 023 migration의 `html_uploads`에 웹에서 올린 HTML 텍스트(3MB, 공간당 50개)를 전용 `/api/html-uploads`로 저장·조회한다. 웹 세션 전용이며 새 scope·snapshot·MCP 도구는 없다. 모든 조회·수정에 `household_id`를 붙이고, 교체·삭제는 올린 사람 또는 owner만, `version` 검사로 동시 수정을 막는다. 소스는 서버가 `isolate()`로 CSP를 맨 앞에 넣은 뒤 JSON으로만 내려주고, 저장소 HTML과 같은 sandbox iframe에서 실행한다.

## 홈 화면 설치(PWA)

설치만 지원한다. `src/app/manifest.ts`가 `/manifest.webmanifest`(standalone, 시작 `/`)를 내고, 아이콘은 `public/icons/`(192·512·maskable 512)와 Next 파일 규칙의 `src/app/icon.png`·`apple-icon.png`(180, iOS 홈 화면)다. 아이콘은 사이드바 `M` 마크와 같은 모양의 PNG다. `layout.tsx`의 `appleWebApp`이 iOS 이름·상태바(`default`, 내용이 상태바 아래에서 시작)를 정하고, viewport `viewport-fit=cover`로 하단 홈 막대 영역까지 쓰므로 하단에 붙는 요소는 `env(safe-area-inset-bottom)` 여백을 준다(사이드바·본문·모바일 하단 내비게이션 반영).

service worker는 없다. 로그인·재고 version·금액을 다루므로 HTML/API 오프라인 캐시를 두지 않고, 푸시도 쓰지 않는다. 화면은 항상 서버에서 받으며 배포 후에는 앱을 다시 열거나 새로 고치면 반영된다. iOS 홈 화면 앱은 Safari와 쿠키가 분리되어 설치 후 앱 안에서 한 번 더 로그인한다. 세션은 30일이며 사용 중 하루 단위로 연장된다(`server/auth.ts`). 화면 꺼짐 방지는 앱 전체가 아니라 필요한 페이지에서 Screen Wake Lock으로 처리한다.

## 시계와 날씨

`/hobby/clock`은 시계 메뉴(MenuHub), `/hobby/clock/view`는 `ClockScreen`이 `position: fixed` 검정 화면으로 셸을 덮는 시계, `/hobby/clock/settings`는 설정이다. 셋 다 catch-all의 AppShell 안이며 새 스키마·scope는 없다. 보기 경로만 `generateViewport`로 theme-color를 검정으로 둔다. 화면 본체 `ClockDisplay`는 자기 너비(cqw) 기준으로 그려 전체 화면과 설정 미리보기가 같은 모양이다. 숫자 칸 크기는 숫자 간격 설정에 따라 두 가지다. 기본 "글꼴 그대로"는 canvas로 잰 그 글꼴의 가장 넓은 숫자 글자 폭으로 칸을 잡고 "12:00:00"(초 설정 반영)과 세로 AM/PM이 화면 너비 97%를 채우게 맞춰 하루 내내 크기가 같다. "좁게·보통·넓게"는 가장 넓은 숫자의 잉크 폭 + 간격으로 칸을 잡고 지금 보이는 시:분:초가 너비 98%를 꽉 채우게 맞춘다(시가 한 자리↔두 자리로 바뀔 때 다시 맞춤). 둘 다 초가 바뀌어도 숫자가 흔들리지 않고 크기 설정 비율을 곱한다. 글꼴 "플립"을 고르면 `clockFontLook`이 굵게·좁게·가운데 줄·세로 130%를 함께 넣고, 다른 글꼴은 기본 모양으로 돌린다. 세로 늘이기는 모든 글꼴에 쓰이는 `scaleY` 변형이며 늘인 높이가 남은 높이를 넘으면 높이에 맞춘다. 남은 높이는 위 줄(D-day·날씨)과 아래 줄(날짜)을 뺀 값이고, 두 줄을 ResizeObserver로 지켜봐 크기·숨김이 바뀌면 다시 맞춘다. D-day 남은 날은 기기 날짜 기준 달력 일수(`clockDdayDays`)다. 매초 정각에 다시 그린다. 시계는 기기 시각을 쓴다.

설정(`lib/clock-settings.ts`)은 기기마다 다른 표시 취향이라 서버가 아니라 `localStorage`(`mono.clock.settings.v1`)에 두고 `useSyncExternalStore`로 읽는다. 깨진 값은 항목별로 기본값을 채운다. iOS 홈 화면 앱은 Safari와 저장소가 따로다. 데모는 메모리에서만 바뀐다. 글꼴은 iPad·Mac 기본 글꼴만 써서 따로 받지 않는다.

날씨는 `GET /api/weather`가 로그인 확인 후 `server/weather.ts`에서 Open-Meteo(키 없음)의 오늘 시간별(0~23시) 기온·날씨 코드·낮밤과 오늘 최고·최저를 받아 `lib/weather.ts`의 네 상태로 묶는다. 화면은 `weatherAt`으로 지금 시각 칸을 골라 상태·지금 기온을 보여준다(맑은 밤은 달 아이콘). 지역은 `weatherPlace`(용인 수지 좌표) 한 곳으로 고정이다. 값은 서버 인스턴스 메모리에 1시간, 날짜가 바뀌면 새로 받고, 실패 시 같은 날 값이 있으면 그대로 쓴다. 화면은 1시간마다·자정·앱 복귀(30분 경과) 때 다시 읽고 데모는 API를 부르지 않는 예시 값이다. 화면 꺼짐 방지는 Screen Wake Lock을 쓰며 거부되면 iPad 자동 잠금을 끄라고 안내한다.
