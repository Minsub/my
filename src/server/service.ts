import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { query, transaction } from "./db";
import { AppError, requireScope } from "./security";
import {
  commandScopes,
  parseCommand,
  webOnlyCommands,
  type Operation,
} from "@/lib/contracts";
import {
  deleteAssetRealEstate,
  deleteAssetSnapshot,
  recordAssetSnapshot,
  saveAssetOwner,
  saveAssetRealEstate,
  updateAssetSnapshotItem,
} from "./assets";
import { saveAssetBuyPlan } from "./asset-plans";
import { createMeal, deleteMeal, updateMeal } from "./meals";
import {
  addFridgeItems,
  deleteFridgeItems,
  moveFridgeItem,
  removeFridgeItem,
  restoreFridgeItem,
  updateFridgeItem,
} from "./fridge";
import { fridgeKindLabels, fridgePlaceLabels } from "@/lib/fridge";
import {
  createLuxuryDeposit,
  createLuxuryItem,
  deleteLuxuryDeposit,
  deleteLuxuryItem,
  updateLuxuryDeposit,
  updateLuxuryItem,
} from "./luxury";
import { luxuryDepositLabel, luxuryWon } from "@/lib/luxury";
import { createWineShare, revokeWineShare } from "./wine-shares";
import { releaseForStockDrop, setWinePlacement } from "./wine-placements";
import type { Actor, BeanPrice, Snapshot } from "@/lib/types";
const tables = {
  brand: "coffee_brands",
  bean: "coffee_beans",
  wine: "wines",
  glass: "wine_glasses",
} as const;
async function record(
  client: PoolClient,
  actor: Actor,
  kind: keyof typeof tables,
  id: string,
) {
  const [row] = await query(
    `SELECT * FROM ${tables[kind]} WHERE household_id=$1 AND id=$2 FOR UPDATE`,
    [actor.householdId, id],
    client,
  );
  if (!row) throw new AppError("NOT_FOUND", "항목을 찾을 수 없습니다.", 404);
  return row;
}
// 커피 머신은 공간마다 하나만 쓴다. 스키마의 machine_id는 유지하고 사용자가 고르지 않게 한다.
// 이름 UNIQUE에 기대어 동시에 첫 기록이 들어와도 머신이 하나만 생긴다.
async function coffeeMachine(client: PoolClient, actor: Actor) {
  const find = () =>
    query<{ id: string }>(
      "SELECT id FROM coffee_machines WHERE household_id=$1 ORDER BY name LIMIT 1",
      [actor.householdId],
      client,
    );
  let [machine] = await find();
  if (!machine) {
    await query(
      "INSERT INTO coffee_machines(household_id,name) VALUES($1,'커피 머신') ON CONFLICT(household_id,name) DO NOTHING",
      [actor.householdId],
      client,
    );
    [machine] = await find();
  }
  return machine.id;
}
// 용량별 가격은 원두 저장 때 통째로 바꾼다. 빈 줄은 버리고 입력 순서를 position으로 남긴다.
async function saveBeanPrices(
  client: PoolClient,
  actor: Actor,
  beanId: string,
  prices: BeanPrice[],
) {
  const rows = prices.filter((p) => p.weight_g !== null || p.price !== null);
  await query(
    "DELETE FROM coffee_bean_prices WHERE household_id=$1 AND bean_id=$2",
    [actor.householdId, beanId],
    client,
  );
  for (const [position, p] of rows.entries())
    await query(
      "INSERT INTO coffee_bean_prices(household_id,bean_id,position,weight_g,price) VALUES($1,$2,$3,$4,$5)",
      [actor.householdId, beanId, position, p.weight_g, p.price],
      client,
    );
  return rows;
}
function canEdit(
  actor: Actor,
  row: { created_by?: string | null; version?: number },
  version?: number,
) {
  if (actor.role !== "owner" && row.created_by !== actor.userId)
    throw new AppError(
      "FORBIDDEN",
      "작성자 또는 가족 관리자만 수정할 수 있습니다.",
      403,
    );
  if (version !== undefined && row.version !== version)
    throw new AppError(
      "VERSION_CONFLICT",
      "다른 곳에서 변경되었습니다. 새로고침 후 다시 시도해주세요.",
      409,
    );
}
function validWine(input: { vintage_kind: string; vintage: number | null }) {
  if ((input.vintage_kind === "year") !== (input.vintage !== null))
    throw new AppError("INVALID_INPUT", "빈티지 연도와 구분을 확인해주세요.");
}
function stable(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  return (
    "{" +
    Object.keys(value)
      .sort()
      .map(
        (k) =>
          JSON.stringify(k) +
          ":" +
          stable((value as Record<string, unknown>)[k]),
      )
      .join(",") +
    "}"
  );
}
async function stock(client: PoolClient, actor: Actor, wineId: string) {
  const [row] = await query(
    "SELECT COALESCE(sum(delta),0)::int AS stock FROM wine_stock_events WHERE household_id=$1 AND wine_id=$2",
    [actor.householdId, wineId],
    client,
  );
  return row.stock as number;
}
async function addTasting(
  client: PoolClient,
  actor: Actor,
  wineId: string,
  input: {
    score: number | null;
    note: string;
    repurchase: boolean | null;
    tasted_on: string;
  },
  eventId: string | null = null,
) {
  const [row] = await query(
    "INSERT INTO wine_tastings(household_id,wine_id,user_id,tasted_on,score,note,repurchase,event_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *",
    [
      actor.householdId,
      wineId,
      actor.userId,
      input.tasted_on,
      input.score,
      input.note,
      input.repurchase,
      eventId,
    ],
    client,
  );
  return row;
}
export async function execute(
  actor: Actor,
  operation: Operation,
  raw: unknown,
) {
  const command = parseCommand(operation, raw);
  // 접두사 추론을 쓰지 않는다. 명령별 scope는 contracts.ts의 commandScopes가 단일 기준이다.
  const required = commandScopes[operation];
  if (required) requireScope(actor, required);
  // 도구 목록에서 빼는 것만으로는 부족하다. execute는 웹과 MCP가 함께 쓰는 입구다.
  if (webOnlyCommands.has(operation) && actor.channel !== "web")
    throw new AppError(
      "FORBIDDEN",
      "이 작업은 웹 화면에서만 할 수 있습니다.",
      403,
    );
  if (
    operation.startsWith("family_") &&
    (actor.role !== "owner" || actor.channel !== "web")
  )
    throw new AppError("FORBIDDEN", "가족 관리자만 변경할 수 있습니다.", 403);
  if (command.operation === "archive_item")
    requireScope(actor, `${command.input.domain}:write`);
  const hash = createHash("sha256").update(stable(command.input)).digest("hex");
  return transaction(async (client) => {
    const [membership] = await query(
      "SELECT role FROM household_members WHERE household_id=$1 AND user_id=$2 AND active=true FOR SHARE",
      [actor.householdId, actor.userId],
      client,
    );
    if (!membership || membership.role !== actor.role)
      throw new AppError("FORBIDDEN", "가족 권한이 변경되었습니다.", 403);
    const keys = [
      actor.householdId,
      actor.userId,
      operation,
      command.input.idempotency_key,
    ];
    const reserved = await query(
      "INSERT INTO mutation_requests(household_id,user_id,operation,request_key,input_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING request_key",
      [...keys, hash],
      client,
    );
    if (!reserved.length) {
      const [prior] = await query(
        "SELECT input_hash,result FROM mutation_requests WHERE household_id=$1 AND user_id=$2 AND operation=$3 AND request_key=$4",
        keys,
        client,
      );
      if (prior.input_hash !== hash)
        throw new AppError(
          "IDEMPOTENCY_CONFLICT",
          "같은 요청 키에 다른 내용이 전달되었습니다.",
          409,
        );
      return prior.result as Record<string, unknown>;
    }
    let result: Record<string, unknown> = {};
    let label = "기록 변경";
    switch (command.operation) {
      case "coffee_create_brand": {
        const d = command.input;
        [result] = await query(
          "INSERT INTO coffee_brands(household_id,name,url,description,created_by) VALUES($1,$2,$3,$4,$5) RETURNING *",
          [actor.householdId, d.name, d.url, d.description, actor.userId],
          client,
        );
        label = d.name;
        break;
      }
      case "coffee_update_brand": {
        const d = command.input;
        canEdit(
          actor,
          await record(client, actor, "brand", d.id),
          d.expected_version,
        );
        [result] = await query(
          "UPDATE coffee_brands SET name=$3,url=$4,description=$5,version=version+1 WHERE household_id=$1 AND id=$2 RETURNING *",
          [actor.householdId, d.id, d.name, d.url, d.description],
          client,
        );
        label = d.name;
        break;
      }
      case "coffee_create_bean":
      case "coffee_update_bean": {
        const d = command.input;
        await record(client, actor, "brand", d.brand_id);
        if (command.operation === "coffee_update_bean") {
          const u = command.input;
          canEdit(
            actor,
            await record(client, actor, "bean", u.id),
            u.expected_version,
          );
          [result] = await query(
            "UPDATE coffee_beans SET brand_id=$3,name=$4,product_url=$5,image_url=$6,roast=$7,flavor=$8,version=version+1 WHERE household_id=$1 AND id=$2 RETURNING id,brand_id,name,product_url,image_url,roast,flavor,version,created_by",
            [
              actor.householdId,
              u.id,
              d.brand_id,
              d.name,
              d.product_url,
              d.image_url,
              d.roast,
              d.flavor,
            ],
            client,
          );
        } else
          [result] = await query(
            "INSERT INTO coffee_beans(household_id,brand_id,name,product_url,image_url,roast,flavor,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,brand_id,name,product_url,image_url,roast,flavor,version,created_by",
            [
              actor.householdId,
              d.brand_id,
              d.name,
              d.product_url,
              d.image_url,
              d.roast,
              d.flavor,
              actor.userId,
            ],
            client,
          );
        result.prices = await saveBeanPrices(
          client,
          actor,
          String(result.id),
          d.prices,
        );
        label = d.name;
        break;
      }
      case "coffee_save_preference": {
        const d = command.input;
        const bean = await record(client, actor, "bean", d.bean_id);
        const [old] = await query(
          "SELECT * FROM coffee_preferences WHERE household_id=$1 AND bean_id=$2 AND user_id=$3",
          [actor.householdId, d.bean_id, actor.userId],
          client,
        );
        if ((old?.version ?? null) !== d.expected_version)
          throw new AppError(
            "VERSION_CONFLICT",
            "평가가 변경되었습니다. 새로고침해주세요.",
            409,
          );
        [result] = await query(
          // 취향을 기록하면 먹어봄이다. 경험은 따로 고르지 않는다.
          "INSERT INTO coffee_preferences(household_id,bean_id,user_id,status,recommendation,note) VALUES($1,$2,$3,'먹어봄',$4,$5) ON CONFLICT(household_id,bean_id,user_id) DO UPDATE SET status=EXCLUDED.status,recommendation=EXCLUDED.recommendation,note=EXCLUDED.note,version=coffee_preferences.version+1 RETURNING *",
          [
            actor.householdId,
            d.bean_id,
            actor.userId,
            d.recommendation,
            d.note,
          ],
          client,
        );
        label = bean.name;
        break;
      }
      case "coffee_log_brew_setting": {
        const d = command.input;
        const bean = await record(client, actor, "bean", d.bean_id);
        const machineId = await coffeeMachine(client, actor);
        [result] = await query(
          "INSERT INTO coffee_brew_settings(household_id,bean_id,user_id,machine_id,grind,dose,note) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
          [
            actor.householdId,
            d.bean_id,
            actor.userId,
            machineId,
            d.grind,
            d.dose,
            d.note,
          ],
          client,
        );
        label = bean.name;
        break;
      }
      case "wine_create":
      case "wine_update": {
        const d = command.input;
        validWine(d);
        if (command.operation === "wine_update") {
          const u = command.input;
          canEdit(
            actor,
            await record(client, actor, "wine", u.id),
            u.expected_version,
          );
          [result] = await query(
            "UPDATE wines SET name=$3,english_name=$4,producer=$5,type=$6,country=$7,region=$8,grapes=$9,vintage_kind=$10,vintage=$11,volume_ml=$12,version=version+1 WHERE household_id=$1 AND id=$2 RETURNING *",
            [
              actor.householdId,
              u.id,
              d.name,
              d.english_name,
              d.producer,
              d.type,
              d.country,
              d.region,
              d.grapes,
              d.vintage_kind,
              d.vintage,
              d.volume_ml,
            ],
            client,
          );
        } else
          [result] = await query(
            "INSERT INTO wines(household_id,name,english_name,producer,type,country,region,grapes,vintage_kind,vintage,volume_ml,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *",
            [
              actor.householdId,
              d.name,
              d.english_name,
              d.producer,
              d.type,
              d.country,
              d.region,
              d.grapes,
              d.vintage_kind,
              d.vintage,
              d.volume_ml,
              actor.userId,
            ],
            client,
          );
        label = d.name;
        break;
      }
      case "wine_receive_stock": {
        const d = command.input;
        const wine = await record(client, actor, "wine", d.wine_id);
        if (wine.archived)
          throw new AppError("ARCHIVED", "보관 해제 후 입고해주세요.");
        const [p] = await query(
          "INSERT INTO wine_purchases(household_id,wine_id,quantity,unit_price,purchased_on,store) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
          [
            actor.householdId,
            d.wine_id,
            d.quantity,
            d.unit_price,
            d.purchased_on,
            d.store,
          ],
          client,
        );
        const [event] = await query(
          "INSERT INTO wine_stock_events(household_id,wine_id,kind,delta,occurred_on,created_by,purchase_id) VALUES($1,$2,'receive',$3,$4,$5,$6) RETURNING *",
          [
            actor.householdId,
            d.wine_id,
            d.quantity,
            d.purchased_on,
            actor.userId,
            p.id,
          ],
          client,
        );
        result = {
          purchase: p,
          event,
          stock: await stock(client, actor, d.wine_id),
        };
        label = wine.name;
        break;
      }
      case "wine_update_price": {
        const d = command.input;
        const wine = await record(client, actor, "wine", d.wine_id);
        let purchase = null;
        if (d.purchase_id) {
          const [event] = await query(
            "SELECT * FROM wine_stock_events WHERE household_id=$1 AND wine_id=$2 AND purchase_id=$3 AND kind='receive'",
            [actor.householdId, d.wine_id, d.purchase_id],
            client,
          );
          if (!event)
            throw new AppError(
              "NOT_FOUND",
              "구매 내역을 찾을 수 없습니다.",
              404,
            );
          // 입고한 사람 또는 관리자가 고친다. 동시 수정은 와인 version으로 막는다.
          canEdit(
            actor,
            { created_by: event.created_by, version: wine.version },
            d.expected_version,
          );
          const [reversed] = await query(
            "SELECT 1 FROM wine_stock_events WHERE household_id=$1 AND reverses_id=$2",
            [actor.householdId, event.id],
            client,
          );
          if (reversed)
            throw new AppError(
              "INVALID_INPUT",
              "취소된 입고는 가격을 바꿀 수 없습니다.",
            );
          [purchase] = await query(
            "UPDATE wine_purchases SET unit_price=$4 WHERE household_id=$1 AND wine_id=$2 AND id=$3 RETURNING *",
            [actor.householdId, d.wine_id, d.purchase_id, d.unit_price],
            client,
          );
        } else canEdit(actor, wine, d.expected_version);
        const [updated] = await query(
          `UPDATE wines SET ${d.purchase_id ? "" : "reference_price=$3,"}version=version+1 WHERE household_id=$1 AND id=$2 RETURNING *`,
          d.purchase_id
            ? [actor.householdId, d.wine_id]
            : [actor.householdId, d.wine_id, d.unit_price],
          client,
        );
        result = { wine: updated, purchase };
        label = wine.name;
        break;
      }
      case "wine_consume": {
        const d = command.input;
        const wine = await record(client, actor, "wine", d.wine_id);
        const before = await stock(client, actor, d.wine_id);
        if (before < d.quantity)
          throw new AppError(
            "INSUFFICIENT_STOCK",
            `현재 ${before}병 보유 중입니다.`,
            409,
          );
        const [event] = await query(
          "INSERT INTO wine_stock_events(household_id,wine_id,kind,delta,occurred_on,created_by) VALUES($1,$2,'consume',$3,$4,$5) RETURNING *",
          [
            actor.householdId,
            d.wine_id,
            -d.quantity,
            d.occurred_on,
            actor.userId,
          ],
          client,
        );
        const released = await releaseForStockDrop(
          client,
          actor,
          d.wine_id,
          d.quantity,
          before - d.quantity,
          d.shelf,
        );
        const tasting = d.tasting
          ? await addTasting(client, actor, d.wine_id, d.tasting, event.id)
          : null;
        result = { event, tasting, stock: before - d.quantity, released };
        label = wine.name;
        break;
      }
      case "wine_adjust_stock": {
        const d = command.input;
        // 와인 행을 잠근 뒤 합계를 읽으므로 동시에 들어온 입고·소비와 섞이지 않는다.
        const wine = await record(client, actor, "wine", d.wine_id);
        if (wine.archived)
          throw new AppError("ARCHIVED", "보관 해제 후 수정해주세요.");
        const before = await stock(client, actor, d.wine_id);
        if (before !== d.expected_stock)
          throw new AppError(
            "VERSION_CONFLICT",
            `그 사이 재고가 ${before}병으로 바뀌었습니다. 새로고침 후 다시 시도해주세요.`,
            409,
          );
        if (before === d.quantity)
          throw new AppError("INVALID_INPUT", `이미 ${before}병입니다.`);
        const [event] = await query(
          "INSERT INTO wine_stock_events(household_id,wine_id,kind,delta,occurred_on,created_by,reason) VALUES($1,$2,'adjust',$3,$4,$5,$6) RETURNING *",
          [
            actor.householdId,
            d.wine_id,
            d.quantity - before,
            d.occurred_on,
            actor.userId,
            d.reason,
          ],
          client,
        );
        const released =
          d.quantity < before
            ? await releaseForStockDrop(
                client,
                actor,
                d.wine_id,
                before - d.quantity,
                d.quantity,
                d.shelf,
              )
            : [];
        result = { event, stock: d.quantity, released };
        label = wine.name;
        break;
      }
      case "wine_set_placement": {
        const d = command.input;
        const wine = await record(client, actor, "wine", d.wine_id);
        result = await setWinePlacement(
          client,
          actor,
          { id: wine.id, archived: wine.archived },
          await stock(client, actor, d.wine_id),
          d,
        );
        label = `${wine.name} 셀러 위치`;
        break;
      }
      case "wine_delete": {
        const d = command.input;
        const wine = await record(client, actor, "wine", d.id);
        canEdit(actor, wine, d.expected_version);
        const args = [actor.householdId, d.id];
        // 시음 → 재고 이벤트 → 구매 순서로 참조를 끊는다. 취소 이벤트와 원본은 한 문장에서 같이 지운다.
        // 사진·셀러 위치는 ON DELETE CASCADE. 공유의 wine_ids 배열은 그대로 두고 읽을 때 없는 와인을 거른다.
        const tastings = await query(
          "DELETE FROM wine_tastings WHERE household_id=$1 AND wine_id=$2 RETURNING id",
          args,
          client,
        );
        const events = await query(
          "DELETE FROM wine_stock_events WHERE household_id=$1 AND wine_id=$2 RETURNING id",
          args,
          client,
        );
        const purchases = await query(
          "DELETE FROM wine_purchases WHERE household_id=$1 AND wine_id=$2 RETURNING id",
          args,
          client,
        );
        await query(
          "DELETE FROM wines WHERE household_id=$1 AND id=$2",
          args,
          client,
        );
        result = {
          id: d.id,
          deleted: {
            tastings: tastings.length,
            events: events.length,
            purchases: purchases.length,
          },
        };
        label = wine.name;
        break;
      }
      case "wine_log_tasting": {
        const d = command.input;
        const wine = await record(client, actor, "wine", d.wine_id);
        result = await addTasting(client, actor, d.wine_id, d);
        label = wine.name;
        break;
      }
      case "wine_reverse_event": {
        const d = command.input;
        const [event] = await query(
          "SELECT * FROM wine_stock_events WHERE household_id=$1 AND id=$2",
          [actor.householdId, d.event_id],
          client,
        );
        if (!event)
          throw new AppError("NOT_FOUND", "기록을 찾을 수 없습니다.", 404);
        canEdit(actor, event);
        const wine = await record(client, actor, "wine", event.wine_id);
        if (event.kind === "reverse" || event.kind === "opening_balance")
          throw new AppError("INVALID_INPUT", "이 기록은 취소할 수 없습니다.");
        const before = await stock(client, actor, event.wine_id);
        if (before - event.delta < 0)
          throw new AppError(
            "INSUFFICIENT_STOCK",
            "입고 취소에 필요한 재고가 부족합니다.",
            409,
          );
        // 입고 취소처럼 재고가 줄면 셀러에 든 병도 맞춘다. 소비 취소로 돌아온 병은 자리 없는 병이 된다.
        if (event.delta > 0)
          await releaseForStockDrop(
            client,
            actor,
            event.wine_id,
            event.delta,
            before - event.delta,
            undefined,
            "셀러 여러 층에 있는 와인입니다. 셀러 위치에서 먼저 뺀 뒤 취소해주세요.",
          );
        [result] = await query(
          "INSERT INTO wine_stock_events(household_id,wine_id,kind,delta,created_by,reverses_id,reason) VALUES($1,$2,'reverse',$3,$4,$5,$6) RETURNING *",
          [
            actor.householdId,
            event.wine_id,
            -event.delta,
            actor.userId,
            event.id,
            d.reason,
          ],
          client,
        );
        label = wine.name;
        break;
      }
      case "wine_save_glass": {
        const d = command.input;
        if (d.id) {
          if (!d.expected_version)
            throw new AppError("INVALID_INPUT", "버전이 필요합니다.");
          canEdit(
            actor,
            await record(client, actor, "glass", d.id),
            d.expected_version,
          );
          [result] = await query(
            "UPDATE wine_glasses SET name=$3,brand=$4,type=$5,note=$6,version=version+1 WHERE household_id=$1 AND id=$2 RETURNING *",
            [actor.householdId, d.id, d.name, d.brand, d.type, d.note],
            client,
          );
        } else
          [result] = await query(
            "INSERT INTO wine_glasses(household_id,name,brand,type,note,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
            [actor.householdId, d.name, d.brand, d.type, d.note, actor.userId],
            client,
          );
        label = d.name;
        break;
      }
      case "archive_item": {
        const d = command.input;
        const row = await record(client, actor, "wine", d.id);
        canEdit(actor, row, d.expected_version);
        if (d.archived && (await stock(client, actor, d.id)) > 0)
          throw new AppError(
            "IN_STOCK",
            "재고가 있는 와인은 보관할 수 없습니다.",
          );
        [result] = await query(
          "UPDATE wines SET archived=$3,version=version+1 WHERE household_id=$1 AND id=$2 RETURNING *",
          [actor.householdId, d.id, d.archived],
          client,
        );
        label = row.name;
        break;
      }
      case "wine_share_create": {
        result = await createWineShare(client, actor, command.input);
        label = `와인 목록 공유 ${command.input.title}`;
        break;
      }
      case "wine_share_revoke": {
        const share = await revokeWineShare(client, actor, command.input.id);
        result = share;
        label = `와인 목록 공유 끄기 ${share.title}`;
        break;
      }
      case "asset_save_owner": {
        const d = command.input;
        result = await saveAssetOwner(client, actor, d);
        label = `자산 소유자 ${d.name}`;
        break;
      }
      case "asset_record_snapshot": {
        const saved = await recordAssetSnapshot(client, actor, command.input);
        result = saved;
        label = `${saved.owner.name} ${saved.as_of} 자산`;
        break;
      }
      case "asset_update_item": {
        const changed = await updateAssetSnapshotItem(
          client,
          actor,
          command.input,
        );
        result = changed;
        label = `${changed.as_of} ${changed.name} 수정`;
        break;
      }
      case "asset_delete_snapshot": {
        const removed = await deleteAssetSnapshot(
          client,
          actor,
          command.input.id,
        );
        result = removed;
        label = `${removed.as_of} 자산 기록 삭제`;
        break;
      }
      case "asset_save_real_estate": {
        const saved = await saveAssetRealEstate(client, actor, command.input);
        result = saved;
        label = `${saved.month} 부동산 순자산`;
        break;
      }
      case "asset_delete_real_estate": {
        const removed = await deleteAssetRealEstate(
          client,
          actor,
          command.input.id,
        );
        result = removed;
        label = `${removed.month} 부동산 순자산 삭제`;
        break;
      }
      case "asset_save_buy_plan": {
        const saved = await saveAssetBuyPlan(client, actor, command.input);
        result = saved;
        label = `${saved.owner.name} ${saved.kind === "cash" ? "현금" : "월급"} 분할매수 전략`;
        break;
      }
      case "meal_create": {
        const dish = await createMeal(client, actor, command.input);
        result = dish;
        label = `집밥 ${dish.title}`;
        break;
      }
      case "meal_update": {
        const dish = await updateMeal(client, actor, command.input);
        result = dish;
        label = `집밥 ${dish.title} 수정`;
        break;
      }
      case "meal_delete": {
        const removed = await deleteMeal(client, actor, command.input);
        result = removed;
        label = `집밥 ${removed.title} 삭제`;
        break;
      }
      case "fridge_add": {
        const items = await addFridgeItems(client, actor, command.input);
        result = { items };
        label = `냉장고 ${fridgePlaceLabels[command.input.place]}에 ${items.map((i) => i.name).join(", ")}`;
        break;
      }
      case "fridge_remove": {
        const item = await removeFridgeItem(client, actor, command.input);
        result = item;
        label = `냉장고 ${item.name} ${command.input.reason === "eaten" ? "다 먹음" : "버림"}`;
        break;
      }
      case "fridge_restore": {
        const item = await restoreFridgeItem(client, actor, command.input);
        result = item;
        label = `냉장고 ${item.name} 되돌림`;
        break;
      }
      case "fridge_move": {
        const item = await moveFridgeItem(client, actor, command.input);
        result = item;
        label = `냉장고 ${item.name} ${fridgePlaceLabels[item.place]}로 옮김`;
        break;
      }
      case "fridge_delete": {
        const removed = await deleteFridgeItems(client, actor, command.input);
        result = removed;
        label = `냉장고 ${removed.names.join(", ")} 넣기 취소`;
        break;
      }
      case "fridge_update": {
        const item = await updateFridgeItem(client, actor, command.input);
        result = item;
        label = `냉장고 ${item.name}(${fridgeKindLabels[item.kind]}) 고침`;
        break;
      }
      case "luxury_item_create": {
        const item = await createLuxuryItem(client, actor, command.input);
        result = item;
        label = `명품 ${item.name} ${luxuryWon(item.price)} 기록`;
        break;
      }
      case "luxury_item_update": {
        const item = await updateLuxuryItem(client, actor, command.input);
        result = item;
        label = `명품 ${item.name} 고침`;
        break;
      }
      case "luxury_item_delete": {
        const removed = await deleteLuxuryItem(client, actor, command.input);
        result = removed;
        label = `명품 ${removed.name} 삭제`;
        break;
      }
      case "luxury_deposit_create": {
        const deposit = await createLuxuryDeposit(client, actor, command.input);
        result = deposit;
        label = `명품 ${luxuryDepositLabel(deposit)} ${luxuryWon(Math.abs(deposit.amount))}`;
        break;
      }
      case "luxury_deposit_update": {
        const deposit = await updateLuxuryDeposit(client, actor, command.input);
        result = deposit;
        label = `명품 ${luxuryDepositLabel(deposit)} ${deposit.deposited_on} 고침`;
        break;
      }
      case "luxury_deposit_delete": {
        const deposit = await deleteLuxuryDeposit(client, actor, command.input);
        result = deposit;
        label = `명품 ${luxuryDepositLabel(deposit)} ${deposit.deposited_on} ${luxuryWon(Math.abs(deposit.amount))} 삭제`;
        break;
      }
      case "family_invite": {
        const d = command.input;
        [result] = await query(
          "INSERT INTO household_invites(household_id,email,role) VALUES($1,$2,$3) ON CONFLICT(household_id,email) DO UPDATE SET role=EXCLUDED.role,active=true RETURNING *",
          [actor.householdId, d.email, d.role],
          client,
        );
        label = "가족 초대";
        break;
      }
      case "family_remove": {
        const d = command.input;
        if (d.user_id === actor.userId)
          throw new AppError(
            "INVALID_INPUT",
            "자신의 접근 권한은 해제할 수 없습니다.",
          );
        const [target] = await query(
          'SELECT m.*,u.email FROM household_members m JOIN "user" u ON u.id=m.user_id WHERE m.household_id=$1 AND m.user_id=$2 FOR UPDATE OF m',
          [actor.householdId, d.user_id],
          client,
        );
        if (!target)
          throw new AppError("NOT_FOUND", "가족을 찾을 수 없습니다.", 404);
        if (target.role === "owner")
          throw new AppError(
            "FORBIDDEN",
            "관리자 해제는 운영자가 처리해야 합니다.",
            403,
          );
        await query(
          "UPDATE household_members SET active=false WHERE household_id=$1 AND user_id=$2",
          [actor.householdId, d.user_id],
          client,
        );
        await query(
          "UPDATE household_invites SET active=false WHERE household_id=$1 AND email=$2",
          [actor.householdId, target.email],
          client,
        );
        await query(
          'DELETE FROM session WHERE "userId"=$1',
          [d.user_id],
          client,
        );
        // 만료 없는 단축어 토큰은 다시 초대했을 때 되살아나지 않게 함께 해제한다.
        await query(
          "UPDATE shortcut_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL",
          [d.user_id],
          client,
        );
        result = { removed: true };
        label = "가족 접근 해제";
        break;
      }
      case "family_cancel_invite": {
        const d = command.input;
        const rows = await query(
          "UPDATE household_invites SET active=false WHERE household_id=$1 AND id=$2 RETURNING id",
          [actor.householdId, d.id],
          client,
        );
        if (!rows.length)
          throw new AppError("NOT_FOUND", "초대를 찾을 수 없습니다.", 404);
        result = { cancelled: true };
        label = "초대 취소";
        break;
      }
    }
    await query(
      "INSERT INTO activity_log(household_id,user_id,operation,channel,client_id,label) VALUES($1,$2,$3,$4,$5,$6)",
      [
        actor.householdId,
        actor.userId,
        operation,
        actor.channel,
        actor.clientId ?? null,
        label,
      ],
      client,
    );
    await query(
      "UPDATE mutation_requests SET result=$5::jsonb WHERE household_id=$1 AND user_id=$2 AND operation=$3 AND request_key=$4",
      [...keys, JSON.stringify(result)],
      client,
    );
    return JSON.parse(JSON.stringify(result)) as Record<string, unknown>;
  });
}
export async function snapshot(actor: Actor): Promise<Snapshot> {
  return transaction(async (client) => {
    await client.query(
      "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
    );
    const [member] = await query(
      'SELECT m.role,u.name FROM household_members m JOIN "user" u ON u.id=m.user_id WHERE household_id=$1 AND user_id=$2 AND active=true',
      [actor.householdId, actor.userId],
      client,
    );
    if (!member)
      throw new AppError("FORBIDDEN", "가족 접근 권한이 없습니다.", 403);
    const [household] = await query(
      "SELECT id,name FROM households WHERE id=$1",
      [actor.householdId],
      client,
    );
    const read = (table: string, order = "id") =>
      query(
        `SELECT * FROM ${table} WHERE household_id=$1 ORDER BY ${order}`,
        [actor.householdId],
        client,
      );
    const coffee = actor.scopes.includes("coffee:read"),
      wine = actor.scopes.includes("wine:read");
    const data = {
      household,
      user: { id: actor.userId, name: member.name, role: member.role },
      brands: coffee
        ? await query(
            "SELECT b.*,EXISTS(SELECT 1 FROM coffee_brand_photos ph WHERE ph.brand_id=b.id) AS has_photo FROM coffee_brands b WHERE b.household_id=$1 ORDER BY b.name",
            [actor.householdId],
            client,
          )
        : [],
      // price·weight_g·archived 열은 이전 코드 호환용으로만 남아 있어 내보내지 않는다(019).
      beans: coffee
        ? await query(
            "SELECT b.id,b.brand_id,b.name,b.product_url,b.image_url,b.roast,b.flavor,b.version,b.created_by,COALESCE((SELECT json_agg(json_build_object('weight_g',p.weight_g,'price',p.price) ORDER BY p.position) FROM coffee_bean_prices p WHERE p.bean_id=b.id),'[]') AS prices FROM coffee_beans b WHERE b.household_id=$1 ORDER BY b.created_at DESC,b.id",
            [actor.householdId],
            client,
          )
        : [],
      preferences: coffee ? await read("coffee_preferences") : [],
      brews: coffee
        ? await read("coffee_brew_settings", "created_at DESC,id")
        : [],
      wines: wine
        ? await query(
            "SELECT w.*,EXISTS(SELECT 1 FROM wine_photos ph WHERE ph.wine_id=w.id) AS has_photo,w.display_id::int,COALESCE(s.stock,0)::int AS stock FROM wines w LEFT JOIN (SELECT wine_id,sum(delta) stock FROM wine_stock_events WHERE household_id=$1 GROUP BY wine_id) s ON s.wine_id=w.id WHERE w.household_id=$1 ORDER BY w.display_id DESC",
            [actor.householdId],
            client,
          )
        : [],
      events: wine ? await read("wine_stock_events", "created_at DESC,id") : [],
      purchases: wine
        ? await read("wine_purchases", "purchased_on DESC,id")
        : [],
      tastings: wine ? await read("wine_tastings", "tasted_on DESC,id") : [],
      glasses: wine ? await read("wine_glasses", "name") : [],
      placements: wine
        ? await query(
            "SELECT wine_id,shelf::int,quantity,placed_at FROM wine_cellar_placements WHERE household_id=$1 ORDER BY shelf,placed_at,wine_id",
            [actor.householdId],
            client,
          )
        : [],
      members:
        actor.channel === "web"
          ? await query(
              'SELECT m.user_id,u.name,m.role,m.active FROM household_members m JOIN "user" u ON u.id=m.user_id WHERE household_id=$1',
              [actor.householdId],
              client,
            )
          : [],
      invites:
        actor.channel === "web" && actor.role === "owner"
          ? await read("household_invites")
          : [],
      activities:
        actor.channel === "web"
          ? await query(
              "SELECT id,operation,user_id,channel,created_at,label FROM activity_log WHERE household_id=$1 ORDER BY created_at DESC LIMIT 30",
              [actor.householdId],
              client,
            )
          : [],
    };
    return JSON.parse(JSON.stringify(data)) as Snapshot;
  });
}
