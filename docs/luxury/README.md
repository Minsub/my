# 취미 · 명품

취미 > 명품(`/hobby/luxury`)은 귀금속·명품 가방을 사는 돈을 기록하는 페이지다. 해마다 500만원을 적립하고 쓰지 않은 돈은 다음 해로 이월하기로 한 약속을 기준으로 만들었다. **언제 무엇을 얼마에 샀는지, 지금 남은 돈이 얼마인지, 산 물건의 지금 시세**를 본다. 2026-12-19 코드 기준.

## 화면

- 머리: "적립·차감"과 "구매 기록" 버튼.
- 요약: **남은 돈**(적립 합계 − 차감 합계 − 산 가격 합계, 차감이 있을 때만 차감을 함께 보여줌), 산 물건 수와 산 가격 합계, 지금 시세 합계와 산 가격 대비 차이. 남은 돈이 모자라면 −와 붉은 바탕으로 보인다.
- 산 물건: 최근에 산 것부터 카드(사진·타입·이름·산 날짜·산 가격·지금 시세와 등락률, 시세 기준일). 타입이 둘 이상이면 타입 칩으로 거른다. 사진이 없으면 보석 아이콘.
- 적립·사용 내역: 적립·차감과 구매를 날짜순으로 이어 그때마다 남은 돈을 계산해 최근 것부터 보여준다. 같은 날이면 적립을 먼저 둔다. 줄을 누르면 그 적립·물건을 고치는 창이 열린다.
- 구매 기록 창: 사진, 이름, 산 날짜(오늘까지), 타입, 산 가격, 지금 시세(선택). 타입은 정해진 목록이 아닌 문자열이고, 이미 쓴 타입과 예시(귀걸이·목걸이·반지·팔찌·가방·시계)를 칩으로 보여준다. 금액은 쉼표·"원"·"만"을 받는다("145만" → 1,450,000원). 아래에 "저장하면 남은 돈"을 미리 보여주고 적립금을 넘으면 알려준다(막지는 않는다). 기록 뒤에 사진을 올리므로 사진만 실패하면 기록은 남고 알림으로 알려준다.
- 지금 시세: 비워두면 산 가격으로 본다. 시세를 바꿔 저장하면 기준일이 오늘이 되고, 다른 칸만 고치면 기준일은 그대로다. 시세 이력은 남기지 않는다.
- 적립·차감 창: 위에서 **적립**(+)과 **차감**(−)을 고른다. 날짜(기본 오늘), 금액(양수로 적는다), 메모. 적립은 금액 5,000,000원·메모 "올해년 적립"이 기본이고, 새로 적다가 차감으로 바꾸면 이 기본값을 비운다(다시 적립으로 오면 되살림). 차감은 물건을 산 게 아닌데 적립금에서 따로 빼야 할 때 쓴다. 해마다 적립은 사람이 직접 넣는다. 자동 적립은 없다.
- 고치는 창의 "지우기"는 한 번 더 눌러야 지운다. 지우면 되돌릴 수 없다.
- 코드: `src/components/luxury-ledger.tsx`, `src/app/luxury.css`, 계산·타입 `src/lib/luxury.ts`, 진입 카드는 `menu-hub.tsx`의 `hobbyMenus`, 데모 데이터 `src/lib/demo-luxury.ts`. 데모(`/demo?view=/hobby/luxury`)는 창을 열어볼 수 있지만 저장하지 않는다.

## 저장·권한

- 표: `db/migrations/025_luxury.sql`의 `luxury_deposits`(deposited_on, amount, memo 100자, version. 026부터 amount는 −10억~10억에서 0을 뺀 값으로, 양수는 적립·음수는 차감), `luxury_items`(bought_on, name 80자, kind 20자, price 0~10억, current_price·current_price_on 함께 비거나 함께 참, version), `luxury_item_photos`(물건당 한 장). 남은 돈은 저장하지 않고 계산한다.
- 조회 `GET /api/luxury`(`{ items, deposits }`, 웹 전용). 쓰기는 공통 `POST /api/commands`의 `luxury_item_create`·`luxury_item_update`·`luxury_item_delete`·`luxury_deposit_create`·`luxury_deposit_update`·`luxury_deposit_delete`(서버 `src/server/luxury.ts`). 고치기·지우기는 `expected_version`을 확인한다(`VERSION_CONFLICT`).
- 사진: `POST /api/luxury/{id}/photo`(물건 version 확인, 올리면 version이 올라 주소가 바뀜), `GET /api/luxury/{id}/photo?v={version}`. 저장 규칙은 [사진 저장 방식](../image-storage.md)과 같다(1000px WebP, 300KB). 물건을 지우면 사진도 지워진다.
- 함께 보는 기록이라 공간 안의 누구나 고치고 지운다.
- scope: 돈 기록이라 `asset:read`·`asset:write`를 같이 쓴다. 새 scope를 만들면 기존 AI 연결을 다시 승인해야 해서 나누지 않았다.
- MCP: 열지 않는다. 사진과 함께 화면에서 적는 기록이라 `luxury_*`는 모두 `webOnlyCommands`이고 MCP 채널에서는 `FORBIDDEN`이다. 조회 도구도 없다.
- 백업: `scripts/export.ts`가 `luxury`(물건·적립)와 `luxury_photos`를 함께 내보낸다.
