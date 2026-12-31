import { z } from "zod";
import { today } from "./format";
import { assetGroupKeys } from "./assets";
import {
  ASSET_PLAN_MAX_ITEMS,
  ASSET_PLAN_MAX_MONTHS,
  weightsComplete,
} from "./asset-plans";
import type { Scope } from "./types";
import {
  MEAL_MAX_INGREDIENTS,
  MEAL_MAX_LINKS,
  MEAL_MAX_TAGS,
  mealCategories,
} from "./meals";
import {
  FRIDGE_MAX_ADD,
  FRIDGE_NAME_MAX,
  fridgeKinds,
  fridgePlaces,
} from "./fridge";
import {
  LUXURY_AMOUNT_MAX,
  LUXURY_KIND_MAX,
  LUXURY_MEMO_MAX,
  LUXURY_NAME_MAX,
} from "./luxury";
import { COFFEE_MAX_PRICES } from "./coffee";
import {
  CELLAR_SHELF_CAPACITY,
  CELLAR_SHELVES,
  WINE_SHARE_MAX_WINES,
} from "./wine-cellar";
const id = z.uuid();
const text = z.string().trim().max(5000);
const name = z.string().trim().min(1).max(200);
const date = z.iso.date().default(today);
const version = z.number().int().positive();
const amount = z.number().int().min(0).max(100000000).nullable();
// 자산 금액은 원화 환산 정수다. 원두 가격용 amount(1억)를 재사용할 수 없다.
const krwAmount = z.number().int().min(0).max(1000000000000);
const assetGroupKey = z.enum(assetGroupKeys);
const ownerName = z.string().trim().min(1).max(40);
const url = z.union([
  z.literal(""),
  z
    .url()
    .max(2000)
    .refine(
      (v) => new URL(v).protocol === "https:",
      "HTTPS 링크만 사용할 수 있습니다.",
    ),
]);
const key = { idempotency_key: id };
// 집밥 출처 링크. 블로그·영상 등 아무 웹 주소나 받되 http(s)만 허용한다(javascript: 등 차단).
// 입력 정리(공백·중복 제거)는 서버가 한다. MCP 입력 스키마로 나가므로 transform을 쓰지 않는다.
const mealLink = z
  .url()
  .max(2000)
  .refine(
    (v) => ["http:", "https:"].includes(new URL(v).protocol),
    "http 또는 https 링크만 사용할 수 있습니다.",
  );
const meal = {
  title: z.string().trim().min(1).max(100),
  category: z.enum(mealCategories),
  ingredients: z
    .array(z.string().trim().max(40))
    .min(1)
    .max(MEAL_MAX_INGREDIENTS)
    .describe('메인 재료만 짧은 이름으로. 예: ["두부","김치","참치"]'),
  tags: z
    .array(z.string().trim().max(30))
    .max(MEAL_MAX_TAGS)
    .default([])
    .describe('자유 태그. 예: ["매움","국물"]'),
  links: z
    .array(mealLink)
    .max(MEAL_MAX_LINKS)
    .default([])
    .describe("레시피 출처 링크(YouTube·블로그 등) 여러 개"),
  memo: z.string().trim().max(2000).default(""),
  want_to_try: z
    .boolean()
    .default(false)
    .describe("아직 안 해봤지만 해보고 싶은 요리면 true"),
};
// 냉장고 재료 한 건을 가리키는 값. 같은 재료를 동시에 바꾸면 version으로 막는다.
const fridgeRef = { id, expected_version: version };
const fridgePlace = z.enum(fridgePlaces);
const fridgeName = z.string().trim().min(1).max(FRIDGE_NAME_MAX);
const fridgeKind = z.enum(fridgeKinds);
// 명품 기록. 날짜는 꼭 받는다(오래전에 산 물건도 적는다). 현재가는 비워둘 수 있다.
const luxuryRef = { id, expected_version: version };
const luxuryAmount = z.number().int().min(0).max(LUXURY_AMOUNT_MAX);
const luxuryItem = {
  bought_on: z.iso.date(),
  name: z.string().trim().min(1).max(LUXURY_NAME_MAX),
  kind: z.string().trim().min(1).max(LUXURY_KIND_MAX),
  price: luxuryAmount,
  current_price: luxuryAmount.nullable().default(null),
};
// 적립 표의 금액은 양수면 적립, 음수면 차감이다(0원은 받지 않는다).
const luxuryDeposit = {
  deposited_on: z.iso.date(),
  amount: z
    .number()
    .int()
    .min(-LUXURY_AMOUNT_MAX)
    .max(LUXURY_AMOUNT_MAX)
    .refine((n) => n !== 0, "0원은 적을 수 없습니다."),
  memo: z.string().trim().max(LUXURY_MEMO_MAX).default(""),
};
const bean = {
  brand_id: id,
  name,
  product_url: url.default(""),
  image_url: url.nullable().default(null),
  roast: z.enum(["약배전", "중배전", "강배전"]).nullable().default(null),
  flavor: text.default(""),
  // 같은 원두를 용량별로 따로 판다. 수정할 때도 남길 옵션 전체를 보낸다. 빈 줄 정리는 서버가 한다.
  prices: z
    .array(
      z
        .object({
          weight_g: z
            .number()
            .int()
            .positive()
            .max(100000)
            .nullable()
            .default(null)
            .describe("포장 중량(g)"),
          price: amount.default(null).describe("그 포장의 판매 가격(원)"),
        })
        .strict(),
    )
    .max(COFFEE_MAX_PRICES)
    .default([])
    .describe(
      '용량별 판매 가격. 예: [{"weight_g":200,"price":18000},{"weight_g":1000,"price":65000}]',
    ),
};
const wine = {
  name,
  english_name: text.default(""),
  producer: text.default(""),
  type: z.enum(["레드", "화이트", "로제", "스파클링", "디저트", "주정강화"]),
  country: text.default(""),
  region: text.default(""),
  grapes: text.default(""),
  vintage_kind: z.enum(["year", "non_vintage", "unknown"]).default("unknown"),
  vintage: z.number().int().min(1800).max(2200).nullable().default(null),
  volume_ml: z.number().int().positive().max(100000).nullable().default(null),
};
// 셀러 층 번호. 1층이 맨 아래다.
const shelf = z.number().int().min(1).max(CELLAR_SHELVES);
const shelfCounts = z
  .array(
    z
      .object({
        shelf,
        quantity: z.number().int().min(1).max(CELLAR_SHELF_CAPACITY),
      })
      .strict(),
  )
  .max(CELLAR_SHELVES)
  .refine(
    (rows) => new Set(rows.map((r) => r.shelf)).size === rows.length,
    "같은 층을 두 번 넣을 수 없습니다.",
  );
const tasting = {
  score: z.number().int().min(0).max(100).nullable().default(null),
  note: text.default(""),
  repurchase: z.boolean().nullable().default(null),
  tasted_on: date,
};
export const commandSchemas = {
  coffee_create_brand: z
    .object({
      ...key,
      name,
      url: url.default(""),
      description: text.default(""),
    })
    .strict(),
  coffee_update_brand: z
    .object({
      ...key,
      id,
      expected_version: version,
      name,
      url: url.default(""),
      description: text.default(""),
    })
    .strict(),
  coffee_create_bean: z.object({ ...key, ...bean }).strict(),
  coffee_update_bean: z
    .object({ ...key, id, expected_version: version, ...bean })
    .strict(),
  coffee_save_preference: z
    .object({
      ...key,
      bean_id: id,
      expected_version: version.nullable(),
      recommendation: z.enum(["추천", "보통", "비추천"]).nullable(),
      note: text.default(""),
    })
    .strict(),
  coffee_log_brew_setting: z
    .object({
      ...key,
      bean_id: id,
      grind: z.number().min(0).max(1000),
      dose: z.number().min(0).max(1000),
      note: text.default(""),
    })
    .strict(),
  wine_create: z.object({ ...key, ...wine }).strict(),
  wine_update: z
    .object({ ...key, id, expected_version: version, ...wine })
    .strict(),
  wine_receive_stock: z
    .object({
      ...key,
      wine_id: id,
      quantity: z.number().int().min(1).max(1000),
      unit_price: amount.default(null),
      purchased_on: date,
      store: text.default(""),
    })
    .strict(),
  // 입고한 병의 가격만 고친다. 수량·구매일은 재고 이벤트와 묶여 있어 바꾸지 않는다.
  // purchase_id가 없으면 구매 내역이 없는 이관 와인의 참고 가격(reference_price)을 고친다.
  // expected_version은 와인 version이며, 수정하면 와인 version이 올라간다.
  wine_update_price: z
    .object({
      ...key,
      wine_id: id,
      expected_version: version,
      purchase_id: id.optional(),
      unit_price: amount,
    })
    .strict(),
  wine_consume: z
    .object({
      ...key,
      wine_id: id,
      quantity: z.number().int().min(1).max(1000).default(1),
      occurred_on: date,
      tasting: z.object(tasting).optional(),
      // 꺼낸 셀러 층. 생략하면 자리 없는 병부터 빼고, 그래도 모자라면 한 층에만 있을 때 그 층에서 뺀다.
      shelf: shelf.optional(),
    })
    .strict(),
  // 실제 병 수와 기록이 다를 때 보유 수량을 quantity로 맞춘다. 차이만큼 adjust 이벤트를 남겨
  // 이력과 취소가 유지된다. expected_stock은 화면에서 본 보유 수량이며, 그 사이 재고가 바뀌었으면 거부한다.
  wine_adjust_stock: z
    .object({
      ...key,
      wine_id: id,
      expected_stock: z.number().int().min(0).max(100000),
      quantity: z.number().int().min(0).max(1000),
      occurred_on: date,
      reason: text.max(200).default(""),
      // 줄일 때 뺀 셀러 층. 규칙은 wine_consume의 shelf와 같고 늘릴 때는 무시한다.
      shelf: shelf.optional(),
    })
    .strict(),
  // 한 와인의 셀러 위치 전체를 placements로 바꾼다(빈 배열이면 셀러에서 모두 뺀다).
  // expected_placements는 화면에서 본 그 와인의 위치이며, 그 사이 바뀌었으면 거부한다.
  wine_set_placement: z
    .object({
      ...key,
      wine_id: id,
      expected_placements: shelfCounts,
      placements: shelfCounts,
    })
    .strict(),
  wine_log_tasting: z.object({ ...key, wine_id: id, ...tasting }).strict(),
  wine_reverse_event: z.object({ ...key, event_id: id, reason: name }).strict(),
  // 잘못 등록한 와인을 구매·재고·시음 기록·사진과 함께 지운다. 되돌릴 수 없다.
  wine_delete: z.object({ ...key, id, expected_version: version }).strict(),
  wine_save_glass: z
    .object({
      ...key,
      id: id.optional(),
      expected_version: version.optional(),
      name,
      brand: text.default(""),
      type: name,
      note: text.default(""),
    })
    .strict(),
  archive_item: z
    .object({
      ...key,
      // 원두 보관은 없앴다. domain은 호환을 위해 남긴다.
      domain: z.enum(["wine"]),
      id,
      expected_version: version,
      archived: z.boolean(),
    })
    .strict(),
  asset_save_owner: z
    .object({
      ...key,
      id: id.optional(),
      expected_version: version.optional(),
      name: ownerName,
      // 사용자 ID를 인자로 받지 않는다. 연결은 인증된 본인 계정으로만 한다.
      // 생략하면 기존 연결을 유지하고, true는 내 계정 연결, false는 연결 해제다.
      link_to_me: z.boolean().optional(),
      sort_order: z.number().int().min(0).max(999).default(0),
      active: z.boolean().default(true),
    })
    .strict(),
  asset_record_snapshot: z
    .object({
      ...key,
      owner_id: id.optional(),
      owner_name: ownerName.optional(),
      as_of: date,
      // 기존 기록을 덮어쓸 때만 필요하다. 값을 주면 다른 곳에서 바뀐 경우 거부한다.
      expected_version: version.nullable().default(null),
      rules_version: z.string().trim().max(40).default(""),
      note: text.default(""),
      // 그룹 합계가 아니라 원본 항목을 그대로 보낸다. 같은 이름이 여러 번 나올 수 있다.
      items: z
        .array(
          z
            .object({
              group_key: assetGroupKey,
              name: z.string().trim().min(1).max(200),
              broker: z.string().trim().max(100).default(""),
              amount: krwAmount,
              quantity: z
                .number()
                .nonnegative()
                .max(1e12)
                .nullable()
                .default(null),
              profit: z
                .number()
                .int()
                .min(-1000000000000)
                .max(1000000000000)
                .nullable()
                .default(null),
              // 비율이다. 1.94%는 0.0194로 보낸다.
              profit_rate: z
                .number()
                .min(-1)
                .max(1000)
                .nullable()
                .default(null),
            })
            .strict(),
        )
        .min(1)
        .max(300),
    })
    .strict()
    .refine(
      (d) => Boolean(d.owner_id) !== Boolean(d.owner_name),
      "소유자를 owner_id 또는 owner_name 중 하나로 지정해주세요.",
    ),
  // 기록 한 줄만 고친다. 스냅샷을 통째로 다시 보내는 asset_record_snapshot과 달리
  // 나머지 항목은 건드리지 않으므로, 분류를 잘못 넣었거나 금액에 오타가 난 한 줄을 바로잡는 데 쓴다.
  asset_update_item: z
    .object({
      ...key,
      snapshot_id: id,
      item_id: id,
      // 스냅샷 단위 버전이다. 다른 곳에서 그 날짜를 다시 저장했으면 거부한다.
      expected_version: version,
      group_key: assetGroupKey.optional(),
      // 0원 항목은 저장하지 않는 규칙이라 여기서도 0으로 내릴 수 없다.
      // 그 줄을 없애려면 그 날짜를 다시 기록한다.
      amount: krwAmount.min(1).optional(),
    })
    .strict()
    .refine(
      (d) => d.group_key !== undefined || d.amount !== undefined,
      "바꿀 값을 하나 이상 보내주세요.",
    ),
  asset_delete_snapshot: z.object({ ...key, id }).strict(),
  // 부동산 순자산(현재가 - 대출) 한 달 값. 구성원과 무관한 공간 전체의 값이며 같은 달은 한 건이다.
  // 0원은 "이 달부터 없음"이다. 기록 없는 달은 직전 값을 이어 쓰므로 처분했으면 0원으로 끊는다.
  asset_save_real_estate: z
    .object({
      ...key,
      month: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "월은 YYYY-MM으로 적어주세요."),
      amount: krwAmount,
      // 그 달 기록이 없을 때는 null이다. 이미 있는 달을 null로 덮어쓰면 거부한다.
      expected_version: version.nullable().default(null),
    })
    .strict(),
  asset_delete_real_estate: z.object({ ...key, id }).strict(),
  // 분할매수 전략 한 그룹(월급·현금)을 통째로 저장한다. 종목 목록은 매번 교체한다.
  asset_save_buy_plan: z
    .object({
      ...key,
      owner_id: id,
      kind: z.enum(["salary", "cash"]),
      // 처음 저장할 때는 null이다. 이미 있는 전략을 null로 덮어쓰면 거부한다.
      expected_version: version.nullable().default(null),
      amount: krwAmount,
      months: z
        .number()
        .int()
        .min(1)
        .max(ASSET_PLAN_MAX_MONTHS)
        .nullable()
        .default(null),
      items: z
        .array(
          z
            .object({
              name: z.string().trim().min(1).max(200),
              code: z.string().trim().max(40).default(""),
              market: z.string().trim().max(40).default(""),
              // 퍼센트다. 30%는 30으로 보낸다. 소수 둘째 자리에서 반올림한다.
              weight: z
                .number()
                .gt(0)
                .max(100)
                .transform((w) => Math.round(w * 100) / 100),
              // ISA 계좌로 사는 종목인지.
              isa: z.boolean().default(false),
            })
            .strict(),
        )
        .max(ASSET_PLAN_MAX_ITEMS),
    })
    .strict()
    .refine(
      (d) => (d.kind === "cash") === (d.months !== null),
      "현금 분할매수만 개월 수를 정합니다.",
    )
    .refine(
      (d) => !d.items.length || weightsComplete(d.items),
      "종목 비중의 합계가 100%여야 합니다.",
    ),
  // 셀러에서 추린 와인 목록을 로그인 없이 볼 수 있는 링크로 공유한다. 유효기간은 14일 고정이다.
  // wine_ids는 화면에 보이던 순서 그대로 보내며 같은 공간의 와인이어야 한다.
  wine_share_create: z
    .object({
      ...key,
      title: z.string().trim().min(1).max(80),
      note: z.string().trim().max(500).default(""),
      wine_ids: z
        .array(id)
        .min(1)
        .max(WINE_SHARE_MAX_WINES)
        .refine(
          (ids) => new Set(ids).size === ids.length,
          "같은 와인이 두 번 들어 있습니다.",
        ),
      // none: 가격 숨김, band: 가격대(3–5만), exact: 병당 최근 구입가
      price_display: z.enum(["none", "band", "exact"]).default("band"),
      max_picks: z.number().int().min(1).max(10).default(3),
      show_results: z.boolean().default(false),
    })
    .strict()
    .refine(
      (d) => d.max_picks <= d.wine_ids.length,
      "고를 수 있는 개수가 와인 수보다 많습니다.",
    ),
  wine_share_revoke: z.object({ ...key, id }).strict(),
  meal_create: z.object({ ...key, ...meal }).strict(),
  meal_update: z
    .object({ ...key, id, expected_version: version, ...meal })
    .strict(),
  meal_delete: z.object({ ...key, id, expected_version: version }).strict(),
  fridge_add: z
    .object({
      ...key,
      place: fridgePlace,
      items: z
        .array(z.object({ name: fridgeName, kind: fridgeKind }).strict())
        .min(1)
        .max(FRIDGE_MAX_ADD),
    })
    .strict(),
  fridge_update: z
    .object({ ...key, ...fridgeRef, name: fridgeName, kind: fridgeKind })
    .strict(),
  luxury_item_create: z.object({ ...key, ...luxuryItem }).strict(),
  luxury_item_update: z
    .object({ ...key, ...luxuryRef, ...luxuryItem })
    .strict(),
  luxury_item_delete: z.object({ ...key, ...luxuryRef }).strict(),
  luxury_deposit_create: z.object({ ...key, ...luxuryDeposit }).strict(),
  luxury_deposit_update: z
    .object({ ...key, ...luxuryRef, ...luxuryDeposit })
    .strict(),
  luxury_deposit_delete: z.object({ ...key, ...luxuryRef }).strict(),
  fridge_remove: z
    .object({ ...key, ...fridgeRef, reason: z.enum(["eaten", "wasted"]) })
    .strict(),
  fridge_restore: z.object({ ...key, ...fridgeRef }).strict(),
  fridge_move: z.object({ ...key, ...fridgeRef, place: fridgePlace }).strict(),
  fridge_delete: z
    .object({
      ...key,
      items: z.array(z.object(fridgeRef).strict()).min(1).max(FRIDGE_MAX_ADD),
    })
    .strict(),
  family_invite: z
    .object({
      ...key,
      email: z.email().transform((v) => v.toLowerCase()),
      role: z.enum(["owner", "member"]).default("member"),
    })
    .strict(),
  family_remove: z
    .object({ ...key, user_id: z.string().min(1).max(200) })
    .strict(),
  family_cancel_invite: z.object({ ...key, id }).strict(),
};
export type Operation = keyof typeof commandSchemas;
// 접두사로 scope를 추론하면 새 도메인이 조용히 다른 도메인 권한에 실려 나간다.
// Record<Operation, ...>이므로 명령을 추가하고 여기에 넣지 않으면 타입 검사가 실패한다.
// null은 scope가 아닌 다른 규칙으로 막는 명령이다(가족 관리는 웹 관리자, 보관은 domain별 write).
export const commandScopes: Record<Operation, Scope | null> = {
  coffee_create_brand: "coffee:write",
  coffee_update_brand: "coffee:write",
  coffee_create_bean: "coffee:write",
  coffee_update_bean: "coffee:write",
  coffee_save_preference: "coffee:write",
  coffee_log_brew_setting: "coffee:write",
  wine_create: "wine:write",
  wine_update: "wine:write",
  wine_receive_stock: "wine:write",
  wine_update_price: "wine:write",
  wine_consume: "wine:write",
  wine_adjust_stock: "wine:write",
  wine_set_placement: "wine:write",
  wine_delete: "wine:write",
  wine_log_tasting: "wine:write",
  wine_reverse_event: "wine:write",
  wine_save_glass: "wine:write",
  wine_share_create: "wine:write",
  wine_share_revoke: "wine:write",
  asset_save_owner: "asset:write",
  asset_record_snapshot: "asset:write",
  asset_update_item: "asset:write",
  asset_delete_snapshot: "asset:write",
  asset_save_real_estate: "asset:write",
  asset_delete_real_estate: "asset:write",
  asset_save_buy_plan: "asset:write",
  meal_create: "meal:write",
  meal_update: "meal:write",
  meal_delete: "meal:write",
  // 냉장고는 집밥과 같은 부엌 영역이라 집밥 scope를 같이 쓴다(새 scope면 기존 AI 연결을 다시 승인해야 한다).
  fridge_add: "meal:write",
  fridge_remove: "meal:write",
  fridge_restore: "meal:write",
  fridge_move: "meal:write",
  fridge_delete: "meal:write",
  fridge_update: "meal:write",
  // 명품 적립금은 돈 기록이라 자산 scope를 같이 쓴다(새 scope면 기존 AI 연결을 다시 승인해야 한다).
  luxury_item_create: "asset:write",
  luxury_item_update: "asset:write",
  luxury_item_delete: "asset:write",
  luxury_deposit_create: "asset:write",
  luxury_deposit_update: "asset:write",
  luxury_deposit_delete: "asset:write",
  archive_item: null,
  family_invite: null,
  family_remove: null,
  family_cancel_invite: null,
};
// MCP 도구로 내보내지 않는 명령. scope는 그대로 두고 노출만 막는다.
// 자산 소유자는 공간 안의 라벨이라 AI가 임의로 만들면 같은 사람이 두 이름으로 갈린다.
// 웹의 "소유자 추가"에서만 만들고, MCP는 없는 이름을 만나면 그 화면을 안내한다.
// 분할매수 전략은 사람이 화면에서 비중을 맞춰 정하는 값이라 AI 도구로 열지 않는다.
// 부동산 순자산은 사람이 시세와 대출 잔액을 보고 한 달에 한 번 화면에서 적는 값이라 웹에서만 받는다.
// 와인 목록 공유는 공개 링크를 만드는 일이라 사람이 화면에서 목록을 보고 정한다.
// 와인 삭제는 기록까지 지워 되돌릴 수 없으므로 사람이 상세 화면에서 확인하고 실행한다.
// 집밥은 MCP로 추가·조회만 연다. 고치기·지우기는 웹 화면에서 한다.
// 냉장고도 넣기(fridge_add)와 조회만 연다. 장을 봐 온 것을 말로 한 번에 넣는 일이라 도구로 받는다.
// 빼기·되돌리기·칸 옮기기·이름 고치기는 냉장고 앞에서 타일을 보고 하는 일이라 웹 화면에 둔다.
// 명품은 사진과 함께 화면에서 적는 기록이라 MCP 도구로 열지 않는다.
// 원두 취향·추출 설정과 와인 사진은 화면에서 적는다(2026-12 MCP 정리).
export const webOnlyCommands = new Set<Operation>([
  "coffee_save_preference",
  "coffee_log_brew_setting",
  "luxury_item_create",
  "luxury_item_update",
  "luxury_item_delete",
  "luxury_deposit_create",
  "luxury_deposit_update",
  "luxury_deposit_delete",
  "meal_update",
  "meal_delete",
  "fridge_remove",
  "fridge_restore",
  "fridge_move",
  "fridge_delete",
  "fridge_update",
  "asset_save_owner",
  "asset_save_buy_plan",
  "asset_save_real_estate",
  "asset_delete_real_estate",
  "wine_share_create",
  "wine_share_revoke",
  "wine_delete",
]);
export type Command = {
  [K in Operation]: {
    operation: K;
    input: z.infer<(typeof commandSchemas)[K]>;
  };
}[Operation];
export function parseCommand(operation: string, input: unknown): Command {
  if (!Object.hasOwn(commandSchemas, operation))
    throw new Error("Unknown operation");
  const op = operation as Operation;
  return { operation: op, input: commandSchemas[op].parse(input) } as Command;
}
export const listSchema = z
  .object({
    query: z.string().max(200).optional(),
    cursor: z.number().int().min(0).default(0),
    limit: z.number().int().min(1).max(100).default(30),
    in_stock: z.boolean().optional(),
    type: z.string().max(50).optional(),
  })
  .strict();
