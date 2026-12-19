import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import {
  commandSchemas,
  commandScopes,
  listSchema,
  webOnlyCommands,
  type Operation,
} from "@/lib/contracts";
import { snapshot, execute } from "./service";
import { photoSchema, uploadWinePhoto } from "./wine-photos";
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
import { query } from "./db";
import { AppError, rateLimit } from "./security";
import { appUrl } from "./auth";
import type { Actor, Scope, Snapshot, Wine } from "@/lib/types";
function output(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: { data: JSON.parse(JSON.stringify(data)) },
  };
}
const descriptions: Partial<Record<Operation, string>> = {
  coffee_create_bean:
    "원두 상품을 등록합니다. 같은 원두를 용량별로 팔면 prices에 [{weight_g, price}]를 여러 개 넣습니다. 확인하지 못한 가격·배전은 null로 남깁니다.",
  coffee_log_brew_setting:
    "원두에 대한 내 머신의 분쇄도·용량 설정 숫자를 기록합니다. 머신은 공간에 하나라 고르지 않습니다. g 단위로 추정하지 마세요.",
  wine_receive_stock: "구매일·가격을 보존하고 와인 재고를 입고합니다.",
  wine_update_price:
    "이미 입고한 와인의 병당 구입가를 고칩니다. 재고는 바꾸지 않습니다. wine_get의 purchases[].id를 purchase_id로, 와인 version을 expected_version으로 보냅니다. 구매 내역이 없는 이관 와인은 purchase_id 없이 보내면 참고 가격을 고칩니다.",
  wine_consume:
    "와인 재고를 소비합니다. 부족하면 거부합니다. 시음도 함께 기록할 수 있습니다. 셀러 여러 층에 있는 와인이면 꺼낸 층을 shelf로 보냅니다(wine_get의 placements). 생략하면 자리 없는 병부터 빼고, 어느 층인지 정할 수 없으면 SHELF_REQUIRED로 거부합니다.",
  wine_adjust_stock:
    "실제 병 수와 기록이 다를 때 보유 수량을 quantity로 맞춥니다. 입고·소비가 아닌 단순 정정에만 씁니다. wine_get의 현재 stock을 expected_stock으로 보내며, 그 사이 재고가 바뀌었으면 거부합니다. 차이만큼 조정 기록이 남고 wine_reverse_event로 취소할 수 있습니다. 줄일 때 셀러 위치 규칙은 wine_consume의 shelf와 같습니다.",
  wine_set_placement:
    "와인이 셀러 몇 층에 몇 병 있는지 정합니다. 셀러는 14층(1층이 맨 아래)이고 층마다 최대 8병입니다. placements는 그 와인의 위치 전체([{shelf, quantity}])이며 빈 배열이면 셀러에서 모두 뺍니다. expected_placements에는 wine_get의 placements를 그대로 보냅니다. 재고는 바꾸지 않고, 보유 병 수보다 많이 넣거나 층이 가득 차면 거부합니다.",
  coffee_save_preference:
    "인증된 사용자 본인의 원두 취향(추천·메모)을 저장합니다. 기록이 있으면 그 사용자에게 먹어봄, 없으면 구매예정입니다.",
  wine_log_tasting: "재고 변화 없이 시음을 기록합니다.",
  asset_record_snapshot:
    "한 사람의 그 날짜 자산 현황 전체를 저장합니다. 원본 자산 목록의 한 줄이 items 한 개입니다. 그룹별로 합산하지 말고 종목명을 그대로 name에 넣으세요. 같은 사람·같은 날짜로 저장하면 기존 값을 통째로 교체하므로 항상 전체 포트폴리오를 한 번에 보냅니다. 금액은 원화 환산 정수이며 group_key는 asset_get_classification_rules의 값을 사용합니다.",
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
};
// wine_get의 셀러 위치. placements는 wine_set_placement의 expected_placements로 그대로 쓴다.
function cellarPlacement(wine: Wine, s: Snapshot) {
  const { shelves, unplaced } = winePlacement(wine, s.placements);
  return { placements: shelves, unplaced };
}
export function mcpHandler(actor: Actor) {
  return createMcpHandler(
    (server) => {
      for (const [operation, schema] of Object.entries(commandSchemas)) {
        const scope = commandScopes[operation as Operation];
        if (!scope || !actor.scopes.includes(scope)) continue;
        // 웹 전용 명령은 scope가 있어도 도구로 내보내지 않는다.
        if (webOnlyCommands.has(operation as Operation)) continue;
        server.registerTool(
          operation,
          {
            description:
              (descriptions[operation as Operation] ??
                "가족의 " + operation + " 작업을 수행합니다.") +
              " 변경 요청은 idempotency_key(UUID)가 필수입니다. 통신 재시도에는 같은 키와 같은 입력을 사용하세요. 새 작업에만 새 키를 만드세요.",
            inputSchema: schema as z.ZodObject<z.ZodRawShape>,
            annotations: {
              readOnlyHint: false,
              destructiveHint:
                operation === "wine_consume" ||
                operation === "wine_adjust_stock" ||
                operation === "wine_reverse_event" ||
                operation === "asset_delete_snapshot" ||
                operation === "asset_record_snapshot",
              idempotentHint: true,
              openWorldHint: false,
            },
            _meta: { securitySchemes: [{ type: "oauth2", scopes: [scope] }] },
          },
          async (input: unknown) => {
            try {
              return output(
                await execute(actor, operation as Operation, input),
              );
            } catch (error) {
              return {
                isError: true,
                content: [
                  {
                    type: "text" as const,
                    text: JSON.stringify({
                      code:
                        error instanceof AppError
                          ? error.code
                          : "INVALID_OPERATION",
                      message:
                        error instanceof AppError
                          ? error.message
                          : "입력 또는 중복 항목을 확인해주세요.",
                    }),
                  },
                ],
              };
            }
          },
        );
      }
      if (actor.scopes.includes("wine:write")) {
        server.registerTool(
          "wine_upload_photo",
          {
            description:
              "등록한 와인의 대표 사진을 업로드합니다. wine_create 후 반환된 id/version을 사용하세요. JPEG/PNG/WebP 파일을 실제로 읽을 수 있을 때만 base64로 전달합니다(원본 최대 2MB). 파일에 접근할 수 없으면 wine_photo_upload_link를 사용하세요. 위치정보를 제거하고 압축하며 가족에게만 공개합니다.",
            inputSchema: photoSchema,
            annotations: {
              readOnlyHint: false,
              destructiveHint: false,
              idempotentHint: true,
              openWorldHint: false,
            },
          },
          async (input) => {
            try {
              await rateLimit(`photo:${actor.userId}`, 12);
              return output(await uploadWinePhoto(actor, input));
            } catch (e) {
              return {
                isError: true,
                content: [
                  {
                    type: "text" as const,
                    text:
                      e instanceof AppError
                        ? e.message
                        : "사진 입력을 확인해주세요.",
                  },
                ],
              };
            }
          },
        );
        server.registerTool(
          "wine_photo_upload_link",
          {
            description:
              "AI에서 첨부파일을 전달할 수 없을 때 사용자가 직접 사진을 올릴 가족 로그인 화면을 반환합니다.",
            inputSchema: z.object({ wine_id: z.uuid() }),
            annotations: { readOnlyHint: true, openWorldHint: false },
          },
          async ({ wine_id }) => {
            const rows = await query(
              "SELECT id FROM wines WHERE id=$1 AND household_id=$2",
              [wine_id, actor.householdId],
            );
            if (!rows.length)
              return {
                isError: true,
                content: [{ type: "text" as const, text: "NOT_FOUND" }],
              };
            return output({
              url: `${appUrl()}/wine/${wine_id}#photo-upload`,
              instruction: "가족 계정으로 로그인 후 사진을 선택해주세요.",
            });
          },
        );
      }
      const collections = {
        coffee_list_brands: "brands",
        coffee_list_beans: "beans",
        wine_list: "wines",
        wine_list_glasses: "glasses",
      } as const;
      const multi =
        "와인 목록 전용. 쉼표로 여러 값을 넣으면 하나라도 맞는 와인을 찾습니다. 예: 프랑스,이탈리아";
      for (const [name, collection] of Object.entries(collections)) {
        const scope: Scope = name.startsWith("coffee")
          ? "coffee:read"
          : "wine:read";
        if (!actor.scopes.includes(scope)) continue;
        server.registerTool(
          name,
          {
            description:
              "가족 목록을 조회합니다. next_cursor가 있으면 다음 페이지를 조회하세요.",
            inputSchema: listSchema.extend({
              // 와인 목록은 type·country·region·grape·vintage에 쉼표로 여러 값을 받는다(하나라도 맞으면 포함).
              country: z.string().max(200).optional().describe(multi),
              region: z.string().max(400).optional().describe(multi),
              grape: z.string().max(400).optional().describe(multi),
              vintage: z.string().max(100).optional().describe(multi),
              min_price: z.number().nonnegative().optional(),
              max_price: z.number().nonnegative().optional(),
              from: z.iso.date().optional(),
              to: z.iso.date().optional(),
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
            annotations: { readOnlyHint: true, openWorldHint: false },
            _meta: { securitySchemes: [{ type: "oauth2", scopes: [scope] }] },
          },
          async (input) => {
            const data = await snapshot(actor);
            let rows = (
              data[collection as "beans"] as unknown as Record<
                string,
                unknown
              >[]
            ).filter((r) => !r.archived);
            if (collection === "wines") {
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
              rows = filterWines(
                data.wines.map((w) => wineFacts(w, data)),
                filters,
              );
            }
            if (input.query && collection !== "wines")
              rows = rows.filter((r) =>
                String(r.name)
                  .toLowerCase()
                  .includes(input.query!.toLowerCase()),
              );
            if (input.type && collection !== "wines")
              rows = rows.filter((r) => r.type === input.type);
            if (input.in_stock) rows = rows.filter((r) => Number(r.stock) > 0);
            const items = rows
              .slice(input.cursor, input.cursor + input.limit)
              .map((r) => ({
                ...r,
                url: `${appUrl()}${collection === "beans" ? `/coffee/beans/${r.id}` : collection === "wines" ? `/wine/${r.id}` : collection === "brands" ? "/coffee/brands" : collection === "glasses" ? "/wine/glasses" : "/settings"}`,
              }));
            return output({
              items,
              next_cursor:
                input.cursor + input.limit < rows.length
                  ? input.cursor + input.limit
                  : null,
              total: rows.length,
            });
          },
        );
      }
      for (const domain of ["coffee", "wine"] as const) {
        const scope: Scope = `${domain}:read`;
        if (!actor.scopes.includes(scope)) continue;
        server.registerTool(
          domain === "coffee" ? "coffee_get_bean" : "wine_get",
          {
            description: "안정적인 ID로 상세 정보와 가족 기록을 조회합니다.",
            inputSchema: z.object({ id: z.uuid() }),
            annotations: { readOnlyHint: true, openWorldHint: false },
          },
          async ({ id }) => {
            const s = await snapshot(actor);
            const item = (domain === "coffee" ? s.beans : s.wines).find(
              (x) => x.id === id,
            );
            if (!item)
              return {
                isError: true,
                content: [{ type: "text" as const, text: "NOT_FOUND" }],
              };
            return output(
              domain === "coffee"
                ? {
                    ...item,
                    preferences: s.preferences.filter((x) => x.bean_id === id),
                    settings: s.brews.filter((x) => x.bean_id === id),
                    url: `${appUrl()}/coffee/beans/${id}`,
                  }
                : {
                    ...wineFacts(item as import("@/lib/types").Wine, s),
                    ...cellarPlacement(item as import("@/lib/types").Wine, s),
                    tastings: s.tastings.filter((x) => x.wine_id === id),
                    purchases: s.purchases.filter((x) => x.wine_id === id),
                    url: `${appUrl()}/wine/${id}`,
                  },
            );
          },
        );
      }
      if (actor.scopes.includes("wine:read"))
        server.registerTool(
          "wine_get_pairing_context",
          {
            description:
              "보유 와인·잔·시음 기록을 반환합니다. 음식에 맞는 추천은 이 근거로 직접 설명하세요. 재고는 소비 시 다시 확인됩니다.",
            inputSchema: listSchema,
            annotations: { readOnlyHint: true, openWorldHint: false },
          },
          async (input) => {
            const s = await snapshot(actor);
            const all = s.wines.filter(
              (w) =>
                !w.archived &&
                w.stock > 0 &&
                (!input.type || w.type === input.type),
            );
            const wines = all.slice(input.cursor, input.cursor + input.limit);
            return output({
              wines,
              glasses: s.glasses,
              tastings: s.tastings.filter((t) =>
                wines.some((w) => w.id === t.wine_id),
              ),
              as_of: new Date().toISOString(),
              next_cursor:
                input.cursor + input.limit < all.length
                  ? input.cursor + input.limit
                  : null,
            });
          },
        );
      if (actor.scopes.includes("asset:read")) {
        const assetScope = {
          _meta: {
            securitySchemes: [{ type: "oauth2", scopes: ["asset:read"] }],
          },
          annotations: { readOnlyHint: true, openWorldHint: false },
        };
        const view = z.object({
          owner_id: z.uuid().optional(),
          axis: z
            .enum(["group", "parent", "currency", "risk"])
            .default("group"),
          period: z.enum(["month", "year"]).default("month"),
        });
        server.registerTool(
          "asset_get_classification_rules",
          {
            description:
              "증권사 화면의 원본 자산 목록을 자산 그룹으로 나누는 기준을 반환합니다. 그룹 목록·우선순위 규칙·금액 단위·저장 규칙이 함께 들어 있습니다. 자산을 기록하기 전에 먼저 호출하세요.",
            inputSchema: z.object({}),
            ...assetScope,
          },
          async () => output(assetClassificationRules()),
        );
        server.registerTool(
          "asset_classify_rows",
          {
            description:
              "원본 자산 행을 규칙으로만 분류해 돌려줍니다. 규칙은 금융상품과 국내 ETF만 확정합니다. needs_review가 true인 개별 종목은 상장 거래소를 기준으로 직접 판단하세요. 저장은 이 응답이 아니라 원본 행에 group_key를 합쳐 만든 items로 합니다.",
            inputSchema: z.object({
              rows: z
                .array(
                  z
                    .object({
                      name: z.string().trim().min(1).max(200),
                      broker: z.string().trim().max(100).optional(),
                      amount: z
                        .number()
                        .int()
                        .min(0)
                        .max(1000000000000)
                        .optional(),
                    })
                    .strict(),
                )
                .min(1)
                .max(300),
            }),
            ...assetScope,
          },
          async ({ rows }) => {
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
            return output({
              rules_version: assetRulesVersion,
              items,
              needs_review: items.filter((i) => i.needs_review).length,
              // 합계 대조용이다. 저장 단위가 아니므로 lines라는 옛 이름을 쓰지 않는다.
              group_totals_for_check: [...totals]
                .filter(([, amount]) => amount > 0)
                .map(([group_key, amount]) => ({ group_key, amount })),
            });
          },
        );
        server.registerTool(
          "asset_list_owners",
          {
            description:
              "자산 소유자와 각자의 최신 등록일·총액을 조회합니다. asset_record_snapshot에 쓸 owner_id를 여기서 얻습니다.",
            inputSchema: z.object({}),
            ...assetScope,
          },
          async () => {
            const data = await readAssetOverview(actor, {});
            return output({
              owners: data.owners.map((o) => ({
                id: o.id,
                name: o.name,
                active: o.active,
                version: o.version,
                linked_to_me: o.linked,
                latest:
                  data.ownerTotals.find((t) => t.owner_id === o.id) ?? null,
              })),
              url: `${appUrl()}/assets/status`,
            });
          },
        );
        server.registerTool(
          "asset_get_summary",
          {
            description:
              "최신 기간의 자산 구성과 직전 기간 대비 증감을 조회합니다. owner_id를 생략하면 활성 소유자 전체 합계에 부동산 순자산(real_estate, 원화·안전, 웹에서 월마다 직접 입력)을 더한 값입니다. owner_id를 주면 부동산은 빠집니다. axis로 자산그룹·상위그룹·통화·위험 기준을 고릅니다.",
            inputSchema: view,
            ...assetScope,
          },
          async ({ owner_id, axis, period }) => {
            const data = await readAssetOverview(actor, {
              owner: owner_id,
              period,
            });
            return output({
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
              url: `${appUrl()}/assets/status`,
            });
          },
        );
        server.registerTool(
          "asset_list_snapshots",
          {
            description:
              '자산 시계열을 조회합니다. 기간에 기록이 여러 건이면 그 기간의 최신 기록을 쓰고, 기록이 없는 소유자는 직전 기록을 이어 씁니다. carried에 그런 소유자가 들어갑니다. owner_id를 생략한 전체 합계에는 부동산 순자산이 owner_id "real_estate"인 가상의 소유자로 들어갑니다.',
            inputSchema: view.extend({
              from: z.iso.date().optional(),
              to: z.iso.date().optional(),
            }),
            ...assetScope,
          },
          async ({ owner_id, axis, period, from, to }) => {
            const data = await readAssetOverview(actor, {
              owner: owner_id,
              period,
              from,
              to,
            });
            return output({
              axis,
              period: data.period,
              points: data.timelines[axis],
            });
          },
        );
        server.registerTool(
          "asset_list_items",
          {
            description:
              "어떤 기간의 한 묶음에 실제로 어떤 종목이 들어 있는지 조회합니다. at은 월이면 YYYY-MM, 연이면 YYYY입니다. bucket을 생략하면 그 기간 전체 항목을 돌려줍니다.",
            inputSchema: view.extend({
              at: z.string().regex(/^\d{4}(-\d{2})?$/),
              bucket: z.string().max(60).optional(),
            }),
            ...assetScope,
          },
          async ({ owner_id, axis, period, at, bucket }) =>
            output(
              await readAssetItems(actor, {
                owner: owner_id,
                period,
                axis,
                at,
                bucket,
              }),
            ),
        );
        server.registerTool(
          "asset_list_records",
          {
            description:
              "등록 이력과 한 등록 건의 원본 항목 전체를 조회합니다. snapshot을 생략하면 가장 최근 등록 건을 폅니다.",
            inputSchema: z.object({ snapshot: z.uuid().optional() }),
            ...assetScope,
          },
          async ({ snapshot }) =>
            output(await readAssetHistory(actor, { snapshot })),
        );
      }
      if (actor.scopes.includes("meal:read"))
        server.registerTool(
          "meal_list",
          {
            description:
              "집밥 목록(집에서 해먹을 요리)을 조회합니다. 오늘 뭐 해먹을지 고를 때 씁니다. 조건을 모두 만족하는 요리를 최근 추가 순으로 돌려주고, ingredients_in_use·tags_in_use에 지금 쓰는 재료·태그 이름이 많이 쓴 순으로 들어 있습니다. next_cursor가 있으면 다음 페이지를 조회하세요.",
            inputSchema: z.object({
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
            annotations: { readOnlyHint: true, openWorldHint: false },
            _meta: {
              securitySchemes: [{ type: "oauth2", scopes: ["meal:read"] }],
            },
          },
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
            return output({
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
            });
          },
        );
      if (actor.scopes.includes("meal:read"))
        server.registerTool(
          "fridge_list",
          {
            description:
              "냉장고에 지금 있는 것을 조회합니다(냉장실·냉동실, 이름·종류·넣은 날, 오래 둔 순). frequent는 최근 180일에 자주 넣었지만 지금은 없는 이름과 마지막에 넣었을 때의 종류·칸이라, fridge_add에 같은 표기로 그대로 쓸 수 있습니다. staples(늘 있는 재료)는 적지 않아도 있다고 보는 것이라 보통 넣지 않습니다. 무엇을 해먹을지 고를 때는 meal_list의 재료와 함께 보세요.",
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true, openWorldHint: false },
            _meta: {
              securitySchemes: [{ type: "oauth2", scopes: ["meal:read"] }],
            },
          },
          async () => {
            const state = await listFridge(actor);
            return output({
              items: state.items,
              frequent: state.frequent,
              wasted_this_month: state.wasted_this_month,
              places: fridgePlaceLabels,
              kinds: fridgeKindLabels,
              staples: fridgeStaples,
              url: `${appUrl()}/hobby/fridge`,
            });
          },
        );
      server.registerTool(
        "household_get_summary",
        {
          description: "권한 있는 도메인의 현재 집계를 반환합니다.",
          inputSchema: z.object({}),
          annotations: { readOnlyHint: true, openWorldHint: false },
        },
        async () => {
          const s = await snapshot(actor);
          return output({
            ...(actor.scopes.includes("coffee:read")
              ? { coffee_beans: s.beans.length }
              : {}),
            ...(actor.scopes.includes("wine:read")
              ? { wine_bottles: s.wines.reduce((n, w) => n + w.stock, 0) }
              : {}),
            ...(actor.scopes.includes("asset:read")
              ? await (async () => {
                  const a = await readAssetOverview(actor, {});
                  return {
                    asset_total: a.summaries.group?.total ?? 0,
                    asset_as_of: a.summaries.group?.as_of ?? null,
                  };
                })()
              : {}),
          });
        },
      );
    },
    {
      serverInfo: { name: "daily-cellar", version: "0.1.0" },
      maxSubscriptions: 0,
    },
  );
}
