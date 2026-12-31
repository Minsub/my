import { createMcpHandler } from "mcp-handler";
import { z, ZodError } from "zod";
import {
  commandSchemas,
  commandScopes,
  listSchema,
  type Operation,
} from "@/lib/contracts";
import type { McpToolName } from "@/lib/mcp-guide";
import { snapshot, execute } from "./service";
import {
  wineFacts,
  filterWines,
  winePlacement,
  type WineFilters,
} from "@/lib/wine-cellar";
import { readAssetHistory, readAssetItems, readAssetOverview } from "./assets";
import { listMeals } from "./meals";
import { filterMeals, mealCategories, mealWordCounts } from "@/lib/meals";
import { listFridge } from "./fridge";
import {
  FRIDGE_MAX_ADD,
  fridgeKindLabels,
  fridgePlaceLabels,
  fridgeStaples,
} from "@/lib/fridge";
import {
  assetClassificationRules,
  assetGroupName,
  assetRulesVersion,
  classifyAsset,
} from "@/lib/assets";
import { movementIntensityLabel } from "@/lib/pregnancy";
import { recordMcpMovement } from "./pregnancy";
import { AppError } from "./security";
import { appUrl } from "./auth";
import type { Actor, Scope } from "@/lib/types";
function output(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: { data: JSON.parse(JSON.stringify(data)) },
  };
}
function problem(error: unknown) {
  if (error instanceof AppError)
    return { code: error.code, message: error.message };
  // 합친 도구는 경우마다 필요한 값이 다르다. AI가 고쳐 다시 부를 수 있게 어느 칸인지 알려준다.
  if (error instanceof ZodError)
    return {
      code: "INVALID_INPUT",
      message: "입력값을 확인해주세요.",
      fields: error.issues.map((x) => `${x.path.join(".")}: ${x.message}`),
    };
  const code = (error as { code?: string })?.code;
  if (code === "23505")
    return { code: "DUPLICATE", message: "이미 등록된 항목입니다." };
  console.error("MCP tool failed", {
    name: error instanceof Error ? error.name : "Unknown",
    code,
  });
  return {
    code: "INVALID_OPERATION",
    message: "처리하지 못했습니다. 입력을 확인하고 다시 시도해주세요.",
  };
}
// 업무 명령을 그대로 도구로 여는 목록. 새 명령은 여기에 적어야 도구가 된다.
// 등록·수정이 나뉜 명령과 와인 정정 명령은 아래에서 한 도구로 묶는다.
const directCommands = {
  wine_receive_stock:
    "산 와인을 입고합니다. 구매일·병당 가격·구입처를 남기고 재고를 늘립니다. 목록에 없는 와인이면 wine_save로 먼저 등록하세요.",
  wine_consume:
    "와인 재고를 소비합니다. 부족하면 거부합니다. 시음도 함께 기록할 수 있습니다. 셀러 여러 층에 있는 와인이면 꺼낸 층을 shelf로 보냅니다(wine_get의 placements). 생략하면 자리 없는 병부터 빼고, 어느 층인지 정할 수 없으면 SHELF_REQUIRED로 거부합니다.",
  wine_log_tasting: "재고 변화 없이 시음을 기록합니다.",
  wine_save_glass:
    "가족이 보유한 와인잔을 등록하거나 고칩니다. 고칠 때는 wine_get_pairing_context의 glasses에서 얻은 id와 version(expected_version)을 함께 보내고, 유지할 값도 모두 보냅니다.",
  asset_record_snapshot:
    "한 사람의 그 날짜 자산 현황 전체를 저장합니다. 원본 자산 목록의 한 줄이 items 한 개입니다. 그룹별로 합산하지 말고 종목명을 그대로 name에 넣으세요. 같은 사람·같은 날짜로 저장하면 기존 값을 통째로 교체하므로 항상 전체 포트폴리오를 한 번에 보냅니다. 금액은 원화 환산 정수이며 group_key는 asset_prepare_record의 값을 사용합니다.",
  asset_update_item:
    "이미 저장된 기록에서 항목 한 줄의 자산그룹이나 금액만 고칩니다. 나머지 항목은 그대로 둡니다. 분류를 잘못 넣었거나 금액에 오타가 난 한 줄을 바로잡을 때 쓰고, 그 날짜 전체를 다시 보내야 하면 asset_record_snapshot을 씁니다. snapshot_id·item_id는 asset_list_records에서 얻고 expected_version은 그 스냅샷의 version입니다.",
  asset_delete_snapshot: "잘못 등록한 날짜의 자산 기록을 삭제합니다.",
  meal_create:
    '집밥 목록에 요리를 추가합니다. ingredients에는 양념을 빼고 메인 재료만 "두부 반 모"가 아니라 "두부"처럼 짧은 이름으로 넣고, 먼저 meal_list로 이미 쓰는 재료·태그 이름을 확인해 같은 표기를 쓰세요. category는 ' +
    mealCategories.join("·") +
    " 중 하나입니다. 아직 안 해본 요리면 want_to_try를 true로 보냅니다. 레시피 링크(YouTube·블로그 등)만 받았으면 링크 내용을 읽을 수 있을 때 그 제목·설명으로 이름·재료를 채우고 links에 넣으세요. 띄어쓰기만 다른 같은 이름이 이미 있으면 DUPLICATE_TITLE로 거부하며, 수정·삭제는 웹 화면에서 합니다.",
  fridge_add:
    "장을 봐 왔거나 반찬을 만들어 넣은 것을 냉장고에 기록합니다. 한 번에 한 칸(place)으로 최대 " +
    FRIDGE_MAX_ADD +
    '가지까지 보내고, 냉장실과 냉동실에 나눠 넣으려면 두 번 부릅니다. 이름은 "두부 반 모"가 아니라 "두부"처럼 짧게 적고 개수·양·유통기한은 기록하지 않습니다(한 이름이 타일 하나). place는 cold(냉장실)·frozen(냉동실)이며 얼린 것·냉동 제품이 아니면 cold입니다. kind는 ingredient(재료: 두부·대파), dish(반찬: 감자조림·남은 김치찌개처럼 만들어 둔 것), ready(간편식: 냉동만두·아이스크림처럼 사 온 완성품)입니다. 먼저 fridge_list로 지금 있는 것과 자주 넣는 것의 이름·종류를 보고 같은 표기를 쓰세요. 이미 있는 이름을 또 보내면 막지 않고 같은 이름이 두 개가 됩니다. 넣은 날은 서버가 오늘(서울)로 정하므로 지난 날짜로는 넣을 수 없고, 빼기·칸 옮기기·이름 고치기는 웹의 냉장고 화면에서 합니다.',
} satisfies Partial<Record<Operation, string>>;
const destructive = new Set<McpToolName>([
  "wine_consume",
  "wine_fix_record",
  "asset_record_snapshot",
  "asset_delete_snapshot",
]);
const retryRule =
  " 변경 요청은 idempotency_key(UUID)가 필수입니다. 통신 재시도에는 같은 키와 같은 입력을 사용하세요. 새 작업에만 새 키를 만드세요.";
const saveRule =
  " 새로 등록할 때는 id와 expected_version을 빼고, 고칠 때는 조회한 id와 version(expected_version)을 함께 보냅니다. 고칠 때 빠뜨린 값은 비워지므로 유지할 값도 모두 보냅니다.";
const target = {
  id: z.uuid().optional().describe("고칠 항목의 ID. 새로 등록하면 생략"),
  expected_version: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("고칠 항목의 현재 version. 새로 등록하면 생략"),
};
// 등록과 수정을 한 도구로 받아 기존 명령으로 나눈다. 둘 중 하나만 오면 중복 등록이 될 수 있어 거부한다.
function save(
  actor: Actor,
  create: Operation,
  update: Operation,
  {
    id,
    expected_version,
    ...values
  }: { id?: string; expected_version?: number } & Record<string, unknown>,
) {
  if (!id && !expected_version) return execute(actor, create, values);
  if (!id || !expected_version)
    throw new AppError(
      "INVALID_INPUT",
      "수정하려면 id와 expected_version을 함께 보내주세요. 새로 등록하려면 둘 다 빼주세요.",
    );
  return execute(actor, update, { id, expected_version, ...values });
}
// 이미 남긴 와인 기록을 바로잡는 명령들. wine_fix_record가 정확히 하나를 골라 실행한다.
const wineFixes = {
  price: "wine_update_price",
  stock: "wine_adjust_stock",
  placement: "wine_set_placement",
  cancel: "wine_reverse_event",
} as const satisfies Record<string, Operation>;
const withoutKey = { idempotency_key: true } as const;
const wineFixSchema = z
  .object({
    idempotency_key: z.uuid(),
    price: commandSchemas.wine_update_price
      .omit(withoutKey)
      .optional()
      .describe(
        "입고한 병의 병당 구입가 고치기. purchase_id는 wine_get의 purchases[].id, expected_version은 와인 version. 구매 내역이 없는 이관 와인은 purchase_id 없이 참고 가격을 고친다",
      ),
    stock: commandSchemas.wine_adjust_stock
      .omit(withoutKey)
      .optional()
      .describe(
        "실제 병 수와 기록이 다를 때 보유 수량을 quantity로 맞추기. expected_stock은 wine_get의 현재 stock. 줄일 때 셀러 위치 규칙은 wine_consume의 shelf와 같다",
      ),
    placement: commandSchemas.wine_set_placement
      .omit(withoutKey)
      .optional()
      .describe(
        "셀러 위치 바꾸기. 셀러는 14층(1층이 맨 아래), 층마다 최대 8병. placements는 그 와인의 위치 전체이고 빈 배열이면 모두 뺀다. expected_placements는 wine_get의 placements 그대로",
      ),
    cancel: commandSchemas.wine_reverse_event
      .omit(withoutKey)
      .optional()
      .describe(
        "잘못된 입고·소비·수량 조정 취소. event_id는 wine_get의 events[].id. 반대 기록을 남겨 재고를 되돌린다",
      ),
  })
  .strict();
const noInput = z.object({});
const assetView = z.object({
  owner_id: z.uuid().optional().describe("한 사람만 볼 때. 생략하면 전체 합계"),
  axis: z.enum(["group", "parent", "currency", "risk"]).default("group"),
  period: z.enum(["month", "year"]).default("month"),
});
const multi =
  "쉼표로 여러 값을 넣으면 하나라도 맞는 와인을 찾습니다. 예: 프랑스,이탈리아";
function page<T>(rows: T[], input: { cursor: number; limit: number }) {
  const end = input.cursor + input.limit;
  return {
    rows: rows.slice(input.cursor, end),
    next_cursor: end < rows.length ? end : null,
  };
}
function classifyRows(
  rows: { name: string; broker?: string; amount?: number }[],
) {
  const items = rows.map((row) => {
    const result = classifyAsset(row.name);
    return {
      ...row,
      group_key: result.group_key,
      group_name: assetGroupName(result.group_key),
      matched_priority: result.priority,
      needs_review: result.needs_review,
    };
  });
  const totals = new Map<string, number>();
  for (const item of items)
    if (item.amount !== undefined)
      totals.set(
        item.group_key,
        (totals.get(item.group_key) ?? 0) + item.amount,
      );
  return {
    rules_version: assetRulesVersion,
    items,
    needs_review: items.filter((i) => i.needs_review).length,
    // 합계 대조용이다. 저장 단위가 아니므로 lines라는 옛 이름을 쓰지 않는다.
    group_totals_for_check: [...totals]
      .filter(([, amount]) => amount > 0)
      .map(([group_key, amount]) => ({ group_key, amount })),
  };
}
export function mcpHandler(actor: Actor) {
  return createMcpHandler(
    (server) => {
      // 권한이 있는 도구만 등록하고 오류를 같은 모양으로 돌려준다. 이름은 설정 안내(mcp-guide)에 있는 것만 받는다.
      function tool<S extends z.ZodObject>(
        name: McpToolName,
        scope: Scope,
        description: string,
        inputSchema: S,
        run: (input: z.output<S>) => Promise<unknown>,
      ) {
        if (!actor.scopes.includes(scope)) return;
        const write = scope.endsWith(":write");
        server.registerTool(
          name,
          {
            description: description + (write ? retryRule : ""),
            inputSchema: inputSchema as z.ZodObject<z.ZodRawShape>,
            annotations: write
              ? {
                  readOnlyHint: false,
                  destructiveHint: destructive.has(name),
                  idempotentHint: true,
                  openWorldHint: false,
                }
              : { readOnlyHint: true, openWorldHint: false },
            _meta: { securitySchemes: [{ type: "oauth2", scopes: [scope] }] },
          },
          async (input: unknown) => {
            try {
              return output(await run(input as z.output<S>));
            } catch (error) {
              return {
                isError: true,
                content: [
                  {
                    type: "text" as const,
                    text: JSON.stringify(problem(error)),
                  },
                ],
              };
            }
          },
        );
      }
      for (const [name, description] of Object.entries(directCommands)) {
        const operation = name as keyof typeof directCommands;
        tool(
          operation,
          commandScopes[operation]!,
          description,
          commandSchemas[operation] as z.ZodObject,
          (input) => execute(actor, operation, input),
        );
      }

      tool(
        "coffee_list",
        "coffee:read",
        "원두와 브랜드를 조회합니다. query는 원두·브랜드 이름에서 찾습니다. brands는 첫 페이지에만 전체가 들어 있으며 coffee_save_bean의 brand_id를 여기서 얻습니다. next_cursor가 있으면 다음 페이지를 조회하세요.",
        listSchema.pick({ query: true, cursor: true, limit: true }),
        async (input) => {
          const s = await snapshot(actor);
          const brandName = new Map(s.brands.map((b) => [b.id, b.name]));
          const q = input.query?.trim().toLowerCase() ?? "";
          const beans = s.beans
            .map((b) => ({ ...b, brand_name: brandName.get(b.brand_id) ?? "" }))
            .filter((b) =>
              `${b.brand_name} ${b.name}`.toLowerCase().includes(q),
            );
          const { rows, next_cursor } = page(beans, input);
          return {
            beans: rows.map((b) => ({
              ...b,
              url: `${appUrl()}/coffee/beans/${b.id}`,
            })),
            total: beans.length,
            next_cursor,
            ...(input.cursor ? {} : { brands: s.brands }),
          };
        },
      );
      tool(
        "coffee_save_brand",
        "coffee:write",
        "커피 브랜드(로스터리)를 등록하거나 고칩니다." + saveRule,
        commandSchemas.coffee_create_brand.extend(target),
        (input) =>
          save(actor, "coffee_create_brand", "coffee_update_brand", input),
      );
      tool(
        "coffee_save_bean",
        "coffee:write",
        "원두 상품을 등록하거나 고칩니다. brand_id는 coffee_list의 brands에서 얻습니다. 같은 원두를 용량별로 팔면 prices에 [{weight_g, price}]를 여러 개 넣습니다. 확인하지 못한 가격·배전은 null로 남깁니다." +
          saveRule,
        commandSchemas.coffee_create_bean.extend(target),
        (input) =>
          save(actor, "coffee_create_bean", "coffee_update_bean", input),
      );

      tool(
        "wine_list",
        "wine:read",
        "와인을 검색합니다. 보관한 와인은 빼고 재고가 0인 와인은 포함하며, 보유한 것만 보려면 in_stock을 true로 보냅니다. total_bottles는 조건에 맞는 와인의 보유 병 수 합계입니다. next_cursor가 있으면 다음 페이지를 조회하세요.",
        listSchema.extend({
          country: z.string().max(200).optional().describe(multi),
          region: z.string().max(400).optional().describe(multi),
          grape: z.string().max(400).optional().describe(multi),
          vintage: z.string().max(100).optional().describe(multi),
          min_price: z.number().nonnegative().optional(),
          max_price: z.number().nonnegative().optional(),
          from: z.iso.date().optional().describe("구입일 시작"),
          to: z.iso.date().optional().describe("구입일 끝"),
          min_score: z.number().min(0).max(100).optional(),
          sort: z
            .enum([
              "added_desc",
              "price_asc",
              "price_desc",
              "date_desc",
              "date_asc",
              "name_asc",
              "vintage_asc",
              "stock_desc",
              "score_desc",
            ])
            .optional(),
        }),
        async (input) => {
          const data = await snapshot(actor);
          const filters: WineFilters = {
            q: input.query,
            type: input.type,
            country: input.country,
            region: input.region,
            grape: input.grape,
            vintage: input.vintage,
            sort: input.sort,
            stock: input.in_stock ? "" : "all",
            from: input.from,
            to: input.to,
            min_price: input.min_price?.toString(),
            max_price: input.max_price?.toString(),
            min_score: input.min_score?.toString(),
          };
          const wines = filterWines(
            data.wines
              .filter((w) => !w.archived)
              .map((w) => wineFacts(w, data)),
            filters,
          ).filter((w) => !input.in_stock || w.stock > 0);
          const { rows, next_cursor } = page(wines, input);
          return {
            items: rows.map((w) => ({ ...w, url: `${appUrl()}/wine/${w.id}` })),
            next_cursor,
            total: wines.length,
            total_bottles: wines.reduce((n, w) => n + w.stock, 0),
          };
        },
      );
      tool(
        "wine_get",
        "wine:read",
        "와인 한 종류의 정보·재고·셀러 위치와 구매·시음·재고 기록을 조회합니다. 기록을 고치거나 취소할 때 필요한 version·stock·placements·purchases[].id·events[].id를 여기서 얻습니다.",
        z.object({ id: z.uuid() }),
        async ({ id }) => {
          const s = await snapshot(actor);
          const wine = s.wines.find((w) => w.id === id);
          if (!wine)
            throw new AppError("NOT_FOUND", "와인을 찾을 수 없습니다.", 404);
          const { shelves, unplaced } = winePlacement(wine, s.placements);
          return {
            ...wineFacts(wine, s),
            // wine_fix_record의 placement.expected_placements로 그대로 쓴다.
            placements: shelves,
            unplaced,
            tastings: s.tastings.filter((x) => x.wine_id === id),
            purchases: s.purchases.filter((x) => x.wine_id === id),
            events: s.events.filter((x) => x.wine_id === id),
            url: `${appUrl()}/wine/${id}`,
          };
        },
      );
      tool(
        "wine_get_pairing_context",
        "wine:read",
        "보유 와인과 시음 기록, 가지고 있는 와인잔 전체를 함께 반환합니다. 음식에 맞는 추천은 이 근거로 직접 설명하세요. 와인잔만 필요하면 limit을 1로 보냅니다. 재고는 소비 시 다시 확인됩니다.",
        listSchema.pick({ type: true, cursor: true, limit: true }),
        async (input) => {
          const s = await snapshot(actor);
          const all = s.wines.filter(
            (w) =>
              !w.archived &&
              w.stock > 0 &&
              (!input.type || w.type === input.type),
          );
          const { rows, next_cursor } = page(all, input);
          return {
            wines: rows,
            glasses: s.glasses,
            tastings: s.tastings.filter((t) =>
              rows.some((w) => w.id === t.wine_id),
            ),
            as_of: new Date().toISOString(),
            next_cursor,
          };
        },
      );
      tool(
        "wine_save",
        "wine:write",
        "와인의 제품 정보를 등록하거나 고칩니다. 재고는 바뀌지 않으므로 산 병은 이어서 wine_receive_stock으로 입고하세요. 등록 전에 wine_list로 같은 와인이 있는지 확인합니다." +
          saveRule,
        commandSchemas.wine_create.extend(target),
        (input) => save(actor, "wine_create", "wine_update", input),
      );
      tool(
        "wine_fix_record",
        "wine:write",
        "이미 남긴 와인 기록을 바로잡습니다. price(구입가), stock(보유 병 수), placement(셀러 위치), cancel(입고·소비·조정 취소) 중 정확히 하나만 보냅니다. 새로 산 병은 wine_receive_stock, 마신 병은 wine_consume을 쓰고 stock으로 대신하지 마세요. 먼저 wine_get으로 현재 값을 확인하며, 그 사이 값이 바뀌었으면 거부합니다.",
        wineFixSchema,
        ({ idempotency_key, ...fixes }) => {
          const chosen = (
            Object.keys(wineFixes) as (keyof typeof wineFixes)[]
          ).filter((k) => fixes[k]);
          if (chosen.length !== 1)
            throw new AppError(
              "INVALID_INPUT",
              "price, stock, placement, cancel 중 하나만 보내주세요.",
            );
          return execute(actor, wineFixes[chosen[0]], {
            idempotency_key,
            ...fixes[chosen[0]],
          });
        },
      );

      tool(
        "asset_prepare_record",
        "asset:read",
        "자산을 기록하기 전에 부릅니다. rows 없이 부르면 분류 기준(그룹·우선순위 규칙·금액 단위·저장 규칙·CSV 규격)과 소유자 목록을 돌려주고, asset_record_snapshot에 쓸 owner_id를 여기서 얻습니다. 원본 자산 행을 rows로 보내면 규칙으로만 분류한 결과와 소유자 목록을 돌려줍니다. 규칙은 금융상품과 국내 ETF만 확정하므로 needs_review가 true인 개별 종목은 상장 거래소를 기준으로 직접 판단하세요. 저장은 원본 행에 group_key를 합쳐 만든 items로 합니다.",
        z.object({
          rows: z
            .array(
              z
                .object({
                  name: z.string().trim().min(1).max(200),
                  broker: z.string().trim().max(100).optional(),
                  amount: z.number().int().min(0).max(1000000000000).optional(),
                })
                .strict(),
            )
            .min(1)
            .max(300)
            .optional(),
        }),
        async ({ rows }) => {
          const data = await readAssetOverview(actor, {});
          return {
            ...(rows ? classifyRows(rows) : assetClassificationRules()),
            owners: data.owners.map((o) => ({
              id: o.id,
              name: o.name,
              active: o.active,
              linked_to_me: o.linked,
              latest: data.ownerTotals.find((t) => t.owner_id === o.id) ?? null,
            })),
          };
        },
      );
      tool(
        "asset_get_summary",
        "asset:read",
        '최신 기간의 자산 구성과 직전 기간 대비 증감, 소유자별 총액을 조회합니다. history를 true로 보내면 기간별 추이(points)도 돌려주며 from·to는 추이의 범위입니다. owner_id를 생략하면 활성 소유자 전체 합계에 부동산 순자산(real_estate, 원화·안전, 웹에서 월마다 직접 입력)을 더한 값이고, owner_id를 주면 부동산은 빠집니다. axis로 자산그룹·상위그룹·통화·위험 기준을 고릅니다. 추이는 한 기간에 기록이 여러 건이면 최신 기록을 쓰고, 기록이 없는 소유자는 직전 기록을 이어 쓰며 carried에 표시합니다. 부동산은 추이에서 owner_id "real_estate"인 가상의 소유자입니다.',
        assetView.extend({
          history: z.boolean().default(false).describe("기간별 추이도 볼 때"),
          from: z.iso.date().optional(),
          to: z.iso.date().optional(),
        }),
        async ({ owner_id, axis, period, history, from, to }) => {
          const data = await readAssetOverview(actor, {
            owner: owner_id,
            period,
          });
          // 추이의 범위가 최신 요약까지 자르지 않도록 범위를 줄 때만 따로 읽는다.
          const ranged =
            history && (from || to)
              ? await readAssetOverview(actor, {
                  owner: owner_id,
                  period,
                  from,
                  to,
                })
              : data;
          return {
            axis,
            period: data.period,
            scope: owner_id ? "owner" : "all",
            summary: data.summaries[axis],
            cagr: data.cagr,
            currency_mix: data.currencyMix,
            owners: data.ownerTotals,
            // 부동산은 구성원에 속하지 않아 owners에 없고, 전체 합계에만 real_estate 묶음으로 들어간다.
            real_estate_included: data.realEstate.included,
            unclassified: data.unclassified,
            rules_version: data.rules_version,
            ...(history ? { points: ranged.timelines[axis] } : {}),
            url: `${appUrl()}/assets/status`,
          };
        },
      );
      tool(
        "asset_list_items",
        "asset:read",
        "어떤 기간의 한 묶음에 실제로 어떤 종목이 들어 있는지 조회합니다. at은 월이면 YYYY-MM, 연이면 YYYY입니다. bucket을 생략하면 그 기간 전체 항목을 돌려줍니다. 저장한 기록을 고치려면 asset_list_records를 씁니다.",
        assetView.extend({
          at: z.string().regex(/^\d{4}(-\d{2})?$/),
          bucket: z.string().max(60).optional(),
        }),
        ({ owner_id, axis, period, at, bucket }) =>
          readAssetItems(actor, { owner: owner_id, period, axis, at, bucket }),
      );
      tool(
        "asset_list_records",
        "asset:read",
        "등록 이력과 한 등록 건의 원본 항목 전체를 조회합니다. asset_update_item·asset_delete_snapshot에 쓸 ID와 version을 여기서 얻습니다. snapshot을 생략하면 가장 최근 등록 건을 폅니다.",
        z.object({ snapshot: z.uuid().optional() }),
        ({ snapshot }) => readAssetHistory(actor, { snapshot }),
      );

      tool(
        "meal_list",
        "meal:read",
        "집밥 목록(집에서 해먹을 요리)을 조회합니다. 오늘 뭐 해먹을지 고를 때 씁니다. 조건을 모두 만족하는 요리를 최근 추가 순으로 돌려주고, ingredients_in_use·tags_in_use에 지금 쓰는 재료·태그 이름이 많이 쓴 순으로 들어 있습니다. next_cursor가 있으면 다음 페이지를 조회하세요.",
        z.object({
          query: z
            .string()
            .max(200)
            .optional()
            .describe(
              "이름·재료·태그·메모 검색. 공백으로 나눈 낱말을 모두 포함",
            ),
          category: z.enum(mealCategories).optional(),
          tag: z
            .string()
            .max(200)
            .optional()
            .describe("쉼표로 여러 개를 넣으면 모두 가진 요리만"),
          ingredient: z
            .string()
            .max(40)
            .optional()
            .describe("이 재료가 들어간 요리만"),
          want_to_try: z
            .boolean()
            .optional()
            .describe("true면 해보고 싶음으로 표시한 요리만"),
          cursor: z.number().int().min(0).default(0),
          limit: z.number().int().min(1).max(100).default(50),
        }),
        async (input) => {
          const all = await listMeals(actor);
          const rows = filterMeals(all, {
            q: input.query,
            category: input.category,
            tags: (input.tag ?? "")
              .split(",")
              .map((t) => t.trim())
              .filter(Boolean),
            ingredient: input.ingredient,
            want: input.want_to_try,
          });
          const count = (key: "ingredients" | "tags") =>
            mealWordCounts(all, key).map((w) => w.name);
          return {
            items: rows
              .slice(input.cursor, input.cursor + input.limit)
              .map((d) => ({
                id: d.id,
                title: d.title,
                category: d.category,
                ingredients: d.ingredients,
                tags: d.tags,
                want_to_try: d.want_to_try,
                links: d.links,
                memo: d.memo,
                added_by: d.created_by_name,
                created_at: d.created_at,
              })),
            next_cursor:
              input.cursor + input.limit < rows.length
                ? input.cursor + input.limit
                : null,
            total: rows.length,
            categories: mealCategories,
            ingredients_in_use: count("ingredients"),
            tags_in_use: count("tags"),
            url: `${appUrl()}/hobby/meals`,
          };
        },
      );
      tool(
        "fridge_list",
        "meal:read",
        "냉장고에 지금 있는 것을 조회합니다(냉장실·냉동실, 이름·종류·넣은 날, 오래 둔 순). frequent는 최근 180일에 자주 넣었지만 지금은 없는 이름과 마지막에 넣었을 때의 종류·칸이라, fridge_add에 같은 표기로 그대로 쓸 수 있습니다. staples(늘 있는 재료)는 적지 않아도 있다고 보는 것이라 보통 넣지 않습니다. 무엇을 해먹을지 고를 때는 meal_list의 재료와 함께 보세요.",
        noInput,
        async () => {
          const state = await listFridge(actor);
          return {
            items: state.items,
            frequent: state.frequent,
            wasted_this_month: state.wasted_this_month,
            places: fridgePlaceLabels,
            kinds: fridgeKindLabels,
            staples: fridgeStaples,
            url: `${appUrl()}/hobby/fridge`,
          };
        },
      );

      // 꼬미 기록은 태동 추가만 연다. 조회·수정·삭제와 다른 기록은 웹 전용이다.
      tool(
        "baby_record_movement",
        "baby:write",
        "꼬미(뱃속 아기)의 태동 한 번을 기록합니다. '태동 있었어', '방금 세게 찼어', '아기가 움직였어' 같은 말에 바로 사용하세요. level은 상(세게·강하게·크게), 중(보통), 하(약하게·살짝)입니다. 강도를 말하지 않았으면 한 번만 물어보고 짐작하지 마세요. 지금이면 시각을 생략하고, '10분 전'이면 minutes_ago를 10으로, '3시쯤'처럼 시각을 말하면 at을 한국 시각 HH:MM으로 보냅니다. 여러 번이면 한 번마다 새 키로 부릅니다. 결과의 message를 그대로 짧게 전하면 됩니다. 잘못 남긴 기록은 웹의 꼬미 화면에서 고치거나 지웁니다.",
        z
          .object({
            idempotency_key: z.uuid(),
            level: z.enum(movementIntensityLabel),
            minutes_ago: z
              .number()
              .int()
              .min(0)
              .max(1440)
              .optional()
              .describe("몇 분 전인지. 지금이면 생략"),
            at: z
              .string()
              .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
              .optional()
              .describe(
                "한국 시각 HH:MM(24시간). 지난 24시간 안의 그 시각으로 기록. minutes_ago와 함께 쓰지 않는다",
              ),
          })
          .strict(),
        (input) => recordMcpMovement(actor, input),
      );
    },
    {
      serverInfo: { name: "daily-cellar", version: "0.2.0" },
      maxSubscriptions: 0,
    },
  );
}
