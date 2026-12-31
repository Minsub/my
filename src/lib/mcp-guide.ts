// 설정 화면의 MCP 도구 안내이자 도구 이름의 기준. 서버(server/mcp.ts)는 여기 있는 이름만 등록할 수 있다.
type Entry = {
  title: string;
  description: string;
  input: string;
  result: string;
  example: string;
};
type Group = { title: string; scope: string; tools: Record<string, Entry> };
export const mcpToolGroups = [
  {
    title: "꼬미",
    scope: "baby:write · 태동 추가",
    tools: {
      baby_record_movement: {
        title: "꼬미 태동 기록",
        description:
          "태동 한 번을 상·중·하로 남깁니다. 음성으로 편하게 말하면 AI가 강도와 시각을 골라 저장합니다. 추가만 할 수 있고 임신 기록을 조회·수정·삭제할 수 없습니다.",
        input:
          "level(상/중/하). 선택: minutes_ago(몇 분 전) 또는 at(한국 시각 HH:MM, 지난 24시간 안). 생략하면 지금.",
        result:
          "읽어줄 문장(예: 태동 상, 기록했어요. 오늘 3번째예요.)과 저장한 시각.",
        example: "10분 전에 태동 세게 왔어.",
      },
    },
  },
  {
    title: "집밥과 냉장고",
    scope: "meal:read · 집밥·냉장고 조회 / meal:write · 요리·재료 추가",
    tools: {
      meal_list: {
        title: "집밥 목록",
        description:
          "집에서 해먹을 요리 목록을 검색합니다. 오늘 뭐 해먹을지 고를 때 씁니다.",
        input:
          "선택: query(이름·재료·태그·메모), category, tag(쉼표로 여러 개 = 모두 포함), ingredient, want_to_try, cursor, limit(기본 50).",
        result:
          "items(이름·카테고리·재료·태그·해보고 싶음·링크·메모), total, next_cursor, categories, ingredients_in_use·tags_in_use(지금 쓰는 이름).",
        example: "두부 들어가는 매운 요리 중에 뭐 해먹을까?",
      },
      meal_create: {
        title: "집밥 요리 추가",
        description:
          "집에서 해먹을 요리를 집밥 목록에 추가합니다. 띄어쓰기만 다른 같은 이름이 이미 있으면 거부합니다.",
        input:
          "title, ingredients(메인 재료만 짧게), category(한식/반찬/양식/중식/일식/아시안/분식/기타). 선택: tags, links(YouTube·블로그 등 여러 개), memo, want_to_try(해보고 싶음).",
        result:
          "추가한 요리와 ID. 고치거나 지우는 것은 웹의 집밥 화면에서 합니다.",
        example:
          "참치김치찌개 추가해줘. 재료는 두부, 김치, 참치이고 한식, 태그는 매움.",
      },
      fridge_list: {
        title: "냉장고 조회",
        description:
          "냉장고에 지금 있는 것을 오래 둔 순으로 조회합니다. 넣기 전에 같은 이름이 있는지 보거나, 지금 재료로 뭘 해먹을지 고를 때 씁니다.",
        input: "없음.",
        result:
          "items(이름·종류·칸·넣은 날), frequent(자주 넣었지만 지금 없는 이름과 그때 종류·칸), wasted_this_month, places·kinds(이름표), staples(늘 있는 재료), 냉장고 화면 링크.",
        example: "냉장고에 뭐 있어? 오래된 것부터 알려줘.",
      },
      fridge_add: {
        title: "냉장고에 넣기",
        description:
          "장을 봐 왔거나 반찬을 만들어 넣은 것을 냉장고에 기록합니다. 이름만 짧게 적고 개수·양·유통기한은 남기지 않습니다. 넣은 날은 오늘로 정합니다.",
        input:
          "place(cold 냉장실/frozen 냉동실), items[{name, kind}] (한 번에 최대 20가지). kind는 ingredient(재료)·dish(반찬)·ready(간편식)이며, 두 칸에 나눠 넣으려면 칸마다 따로 보냅니다.",
        result:
          "넣은 재료와 ID. 빼기·칸 옮기기·이름 고치기는 웹의 냉장고 화면에서 합니다.",
        example:
          "장 봐왔어. 두부, 대파, 돼지고기는 냉장실에 넣고 냉동만두는 냉동실에 넣어줘.",
      },
    },
  },
  {
    title: "와인 조회와 추천",
    scope: "wine:read · 와인 조회",
    tools: {
      wine_list: {
        title: "와인 검색·정렬",
        description:
          "와인과 실제 구입가·구입일·재고·가족 평균 점수를 조회합니다. 보관함은 제외하며 재고가 0인 와인도 기본으로 포함합니다.",
        input:
          '선택: query, in_stock, type, country, region, grape(블렌드는 구성 품종 하나만 맞아도 포함), vintage(연도/NV), min_price/max_price(원), from/to(구입일), min_score(0~100), sort, cursor, limit. type·country·region·grape·vintage는 쉼표로 여러 값을 넣으면 하나라도 맞는 와인을 모두 찾습니다(예: country="프랑스,이탈리아"). sort: added_desc, price_asc/price_desc, date_asc/date_desc, name_asc, vintage_asc, stock_desc, score_desc.',
        result:
          "와인 목록, price(최근 구입가), purchased_on, score, total, total_bottles(조건에 맞는 보유 병 수), next_cursor와 상세 링크. 가격·평점은 Vivino 시세·평점이 아닙니다.",
        example:
          "재고 있는 프랑스 와인 중 5만원 이하를 가격 낮은순으로 보여줘.",
      },
      wine_get: {
        title: "와인 상세와 기록",
        description: "와인 한 종류의 정보와 구매·시음·재고 기록을 조회합니다.",
        input: "id(와인 UUID).",
        result:
          "와인 정보·현재 재고·최근 구입가·version, 셀러 위치(placements: 층별 병 수, unplaced: 자리 없는 병), purchases, tastings, events(입고·소비·조정 기록), 웹 화면 링크.",
        example: "이 와인을 언제 얼마에 샀고 가족들이 어떻게 평가했어?",
      },
      wine_get_pairing_context: {
        title: "추천 자료와 와인잔",
        description:
          "보유 와인·시음 기록과 가지고 있는 와인잔 목록을 AI에게 제공합니다. 음식과의 조합은 AI가 이 자료를 바탕으로 설명합니다.",
        input:
          "선택: type(와인 종류), cursor, limit. 항상 재고 있는 와인만 반환합니다.",
        result:
          "wines, glasses, tastings, as_of(조회 시각), next_cursor. 추천만으로 재고가 차감되지는 않습니다.",
        example: "오늘 연어 요리에 맞는 보유 와인과 잔을 추천해줘.",
      },
    },
  },
  {
    title: "와인 등록과 기록",
    scope: "wine:write · 와인 기록",
    tools: {
      wine_save: {
        title: "와인 등록·정보 수정",
        description:
          "와인의 이름·생산자·원산지·품종·빈티지를 등록하거나 고칩니다. 재고는 바꾸지 않으므로 산 병은 이어서 입고합니다. 사진은 웹에서 올립니다.",
        input:
          "name, type(레드/화이트/로제/스파클링/디저트/주정강화). 선택: english_name, producer, country, region, grapes, vintage_kind(year/non_vintage/unknown), vintage, volume_ml. 고칠 때는 id와 expected_version, 유지할 기존 값도 함께 전달합니다.",
        result: "와인 ID와 version. 새 와인의 재고는 0병.",
        example: "이 와인을 2020년 빈티지의 프랑스 레드로 등록해줘.",
      },
      wine_receive_stock: {
        title: "와인 구매·입고",
        description:
          "구입 수량만큼 재고를 늘리고 병당 구입가·구입일·구입처를 기록합니다.",
        input:
          "wine_id, quantity(1~1,000병). 선택: unit_price(병당 원), purchased_on(YYYY-MM-DD, 기본 오늘), store.",
        result: "입고 이벤트. 재고가 증가하고 구매 내역이 생성됩니다.",
        example: "이 와인 2병을 9월 8일에 병당 35,000원으로 샀어.",
      },
      wine_consume: {
        title: "와인 소비",
        description:
          "보유 수량에서 마신 병수를 차감합니다. 재고가 부족하면 거부하며, 시음을 함께 기록할 수 있습니다.",
        input:
          "wine_id. 선택: quantity(기본 1병), occurred_on(기본 오늘), tasting{score,note,repurchase,tasted_on}, shelf(꺼낸 셀러 층 1~14, 1층이 맨 아래).",
        result:
          "소비 이벤트와 감소한 재고, 셀러에서 뺀 층(released). shelf를 생략하면 자리 없는 병부터 빼고, 여러 층에 있어 어느 층인지 모르면 shelf를 달라고 거부합니다.",
        example: "이 와인 한 병 마셨어. 91점이고 다시 사고 싶다고 기록해줘.",
      },
      wine_log_tasting: {
        title: "와인 시음 기록",
        description:
          "재고를 바꾸지 않고 본인의 점수·시음 노트·재구매 의사를 남깁니다.",
        input:
          "wine_id. 선택: score(0~100/null), note, repurchase(true/false/null), tasted_on(기본 오늘).",
        result: "본인 계정의 시음 기록.",
        example: "재고 차감 없이 이 와인 시음 점수를 88점으로 남겨줘.",
      },
      wine_fix_record: {
        title: "와인 기록 바로잡기",
        description:
          "잘못 남긴 기록을 고칩니다. 구입가 수정, 보유 병 수 맞추기, 셀러 위치 바꾸기, 입고·소비·조정 취소를 이 도구 하나로 합니다.",
        input:
          "price{wine_id, expected_version, purchase_id, unit_price}, stock{wine_id, expected_stock, quantity, reason, shelf}, placement{wine_id, expected_placements, placements}, cancel{event_id, reason} 중 하나만. 현재 값과 ID는 wine_get에서 얻습니다.",
        result:
          "바뀐 가격·재고·위치 또는 취소 기록. 그 사이 값이 바뀌었거나 재고가 음수가 되면 거부하며, 취소해도 원래 기록은 남습니다.",
        example: "이 와인 실제로는 3병 있어. 수량을 3병으로 고쳐줘.",
      },
      wine_save_glass: {
        title: "와인잔 등록·수정",
        description: "가족이 보유한 잔의 이름·브랜드·종류·메모를 관리합니다.",
        input:
          "name, type. 선택: brand, note. 수정할 때 id와 expected_version도 전달합니다.",
        result: "저장된 와인잔과 버전.",
        example: "리델 피노 누아 잔을 등록해줘.",
      },
    },
  },
  {
    title: "커피",
    scope: "coffee:read · 원두·브랜드 조회 / coffee:write · 원두·브랜드 등록",
    tools: {
      coffee_list: {
        title: "원두·브랜드 조회",
        description:
          "원두 목록과 용량별 가격, 등록된 브랜드를 함께 조회합니다.",
        input: "선택: query(원두·브랜드 이름), cursor, limit.",
        result:
          "beans(상품 정보·브랜드 이름·prices·화면 링크), brands(첫 페이지에만 전체), total, next_cursor.",
        example: "우리 집 원두 목록을 보여줘.",
      },
      coffee_save_bean: {
        title: "원두 등록·수정",
        description:
          "원두 상품과 용량별 가격을 등록하거나 고칩니다. 확인하지 못한 가격·배전은 비워둡니다. 취향과 추출 설정은 웹에서 기록합니다.",
        input:
          "brand_id, name. 선택: product_url, image_url(외부 HTTPS), roast, flavor, prices(용량별 가격 [{weight_g(g), price(원)}]). 고칠 때는 id와 expected_version, 유지할 기존 값도 함께 전달합니다.",
        result: "저장된 원두와 버전.",
        example: "이 브랜드에 200g 18,000원, 1kg 65,000원짜리 원두를 등록해줘.",
      },
      coffee_save_brand: {
        title: "브랜드 등록·수정",
        description: "커피 브랜드의 이름·홈페이지·소개를 등록하거나 고칩니다.",
        input:
          "name. 선택: url(HTTPS), description. 고칠 때는 id와 expected_version, 유지할 기존 값도 함께 전달합니다.",
        result: "저장된 브랜드와 버전.",
        example: "이 로스터리를 새 브랜드로 등록해줘.",
      },
    },
  },
  {
    title: "자산 조회",
    scope: "asset:read · 자산 현황·분류 기준 조회",
    tools: {
      asset_get_summary: {
        title: "자산 요약과 추이",
        description:
          "최신 기간의 자산 구성·직전 기간 대비 증감과 기간별 추이를 조회합니다. 전체 합계에는 웹에서 월마다 적는 부동산 순자산(원화·안전)이 들어가고, 구성원 한 명을 고르면 빠집니다.",
        input:
          "선택: owner_id(생략하면 전체 합계), axis(group/parent/currency/risk), period(month/year), history(true면 추이 포함), from, to(추이 범위).",
        result:
          "summary(총액·증감·묶음별 금액과 비중), cagr(연평균 증가율), currency_mix, owners(소유자별 총액), unclassified, points(기간별 총액과 묶음별 금액).",
        example: "우리 자산 위험자산 비중이 지난달보다 얼마나 늘었어?",
      },
      asset_list_items: {
        title: "묶음 상세 종목 조회",
        description:
          "어떤 기간의 한 묶음에 실제로 어떤 종목이 들어 있는지 조회합니다.",
        input:
          "at(월이면 YYYY-MM, 연이면 YYYY). 선택: owner_id, axis, period, bucket(생략하면 그 기간 전체).",
        result:
          "items(이름·증권사·금액·수량·수익금·수익률·소유자·기준일), total.",
        example: "지난달 해외 주식에 뭐가 들어 있었어?",
      },
      asset_list_records: {
        title: "등록 이력과 원본 항목",
        description:
          "언제 무엇을 등록했는지와 한 등록 건의 원본 항목 전체를 조회합니다.",
        input: "선택: snapshot(생략하면 가장 최근 등록 건).",
        result: "snapshots(등록 이력), selected(그 등록 건의 원본 항목 전체).",
        example: "마지막으로 등록한 자산 원본을 그대로 보여줘.",
      },
      asset_prepare_record: {
        title: "자산 기록 준비",
        description:
          "자산을 나누는 기준과 소유자 목록을 조회하고, 원본 자산 목록을 보내면 저장하기 전에 규칙으로 분류해 봅니다. 개별 종목은 규칙으로 판단하지 않습니다.",
        input: "선택: rows[{name, broker, amount}] (최대 300행).",
        result:
          "owners(소유자와 최신 총액). rows가 없으면 분류 기준·저장 규칙·CSV 규격, 있으면 행별 group_key와 needs_review(직접 판단할 행), 그룹별 합계.",
        example: "이 자산 목록을 그룹별로 나눠서 보여줘. 아직 저장하지는 마.",
      },
    },
  },
  {
    title: "자산 등록과 기록",
    scope: "asset:write · 자산 현황 기록",
    tools: {
      asset_record_snapshot: {
        title: "자산 현황 기록",
        description:
          "한 사람의 그 날짜 자산 현황 전체를 원본 종목 단위로 저장합니다. 같은 사람·같은 날짜로 저장하면 그 날짜를 통째로 교체합니다. 그룹 합계는 항목에서 자동으로 계산합니다.",
        input:
          "owner_id 또는 owner_name, items[{group_key, name, broker, amount, quantity, profit, profit_rate}] (최대 300개). 선택: as_of(기본 오늘), expected_version(덮어쓸 때), rules_version, note. 금액은 원화 환산 정수이고 수익률은 1.94%를 0.0194로 보냅니다.",
        result:
          "스냅샷 ID·버전·총액·항목 수와 그룹별 교체 전후 값(changes). replaced가 true면 기존 기록을 덮어쓴 것입니다.",
        example:
          "증권사 화면의 자산 목록을 종목 그대로 오늘 날짜로 내 자산현황에 기록해줘.",
      },
      asset_update_item: {
        title: "자산 기록 항목 수정",
        description:
          "이미 저장된 기록에서 항목 한 줄의 자산그룹이나 금액만 고칩니다. 나머지 항목은 그대로 둡니다. 그 날짜 전체를 바꾸려면 자산 현황 기록을 다시 저장합니다.",
        input:
          "snapshot_id, item_id, expected_version(그 스냅샷의 version). 바꿀 값으로 group_key 또는 amount 중 하나 이상. 금액은 1원 이상 정수입니다.",
        result: "수정한 항목의 이름과 그룹·금액의 전후 값, 올라간 스냅샷 버전.",
        example: "어제 기록에서 삼성전자 금액을 4,732만원으로 고쳐줘.",
      },
      asset_delete_snapshot: {
        title: "자산 기록 삭제",
        description: "잘못된 날짜로 저장한 자산 기록을 지웁니다.",
        input: "id(스냅샷 UUID).",
        result: "삭제 여부와 대상 날짜.",
        example: "어제 잘못 등록한 자산 기록을 지워줘.",
      },
    },
  },
] as const satisfies readonly Group[];
type KeysOf<T> = T extends unknown ? keyof T : never;
export type McpToolName = KeysOf<(typeof mcpToolGroups)[number]["tools"]>;
