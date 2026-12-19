import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { z } from "zod";
import { query, transaction } from "./db";
import { AppError, requireScope } from "./security";
import { normalizePhoto } from "./wine-photos";
import { today } from "@/lib/format";
import type { LuxuryDeposit, LuxuryItem, LuxuryState } from "@/lib/luxury";
import type { Actor } from "@/lib/types";

// 취미 / 명품 저장·조회. 쓰기는 execute(공통 명령) 안의 트랜잭션에서 부른다(사진만 따로 올린다).
// 구성원이 함께 보는 기록이라 공간 안의 누구나 고치고 지운다. 같은 행을 동시에 고치면 version으로 막는다.
const ITEM_COLUMNS = `i.id::text AS id, i.bought_on, i.name, i.kind, i.price, i.current_price, i.current_price_on, i.version,
  EXISTS(SELECT 1 FROM luxury_item_photos p WHERE p.item_id=i.id) AS has_photo`;
const DEPOSIT_COLUMNS = "id::text AS id, deposited_on, amount, memo, version";
type Ref = { id: string; expected_version: number };
type ItemInput = {
  bought_on: string;
  name: string;
  kind: string;
  price: number;
  current_price: number | null;
};
type DepositInput = { deposited_on: string; amount: number; memo: string };

const conflict = () =>
  new AppError(
    "VERSION_CONFLICT",
    "다른 곳에서 바뀌었습니다. 새로고침 후 다시 시도해주세요.",
    409,
  );
async function lock(
  client: PoolClient,
  actor: Actor,
  table: "luxury_items" | "luxury_deposits",
  { id, expected_version }: Ref,
) {
  const [row] = await query<{ version: number; current_price: number | null }>(
    `SELECT version${table === "luxury_items" ? ", current_price" : ""} FROM ${table} WHERE household_id=$1 AND id=$2 FOR UPDATE`,
    [actor.householdId, id],
    client,
  );
  if (!row)
    throw new AppError(
      "NOT_FOUND",
      table === "luxury_items"
        ? "기록을 찾을 수 없습니다."
        : "적립 기록을 찾을 수 없습니다.",
      404,
    );
  if (row.version !== expected_version) throw conflict();
  return row;
}
async function readItem(client: PoolClient, actor: Actor, id: string) {
  const [row] = await query<LuxuryItem>(
    `SELECT ${ITEM_COLUMNS} FROM luxury_items i WHERE i.household_id=$1 AND i.id=$2`,
    [actor.householdId, id],
    client,
  );
  return row;
}

export async function createLuxuryItem(
  client: PoolClient,
  actor: Actor,
  input: ItemInput,
) {
  const [row] = await query<{ id: string }>(
    `INSERT INTO luxury_items(household_id,bought_on,name,kind,price,current_price,current_price_on,created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8) RETURNING id::text AS id`,
    [
      actor.householdId,
      input.bought_on,
      input.name,
      input.kind,
      input.price,
      input.current_price,
      input.current_price === null ? null : today(),
      actor.userId,
    ],
    client,
  );
  return readItem(client, actor, row.id);
}
// 현재가를 바꿨을 때만 current_price_on을 오늘로 옮긴다. 다른 칸만 고치면 기준일은 그대로다.
export async function updateLuxuryItem(
  client: PoolClient,
  actor: Actor,
  input: Ref & ItemInput,
) {
  const row = await lock(client, actor, "luxury_items", input);
  const priceChanged = row.current_price !== input.current_price;
  await query(
    `UPDATE luxury_items SET bought_on=$3, name=$4, kind=$5, price=$6, current_price=$7,
       current_price_on=CASE WHEN $7::int IS NULL THEN NULL WHEN $8 THEN $9::date ELSE current_price_on END,
       updated_by=$10, updated_at=now(), version=version+1
     WHERE household_id=$1 AND id=$2`,
    [
      actor.householdId,
      input.id,
      input.bought_on,
      input.name,
      input.kind,
      input.price,
      input.current_price,
      priceChanged,
      today(),
      actor.userId,
    ],
    client,
  );
  return readItem(client, actor, input.id);
}
export async function deleteLuxuryItem(
  client: PoolClient,
  actor: Actor,
  input: Ref,
) {
  await lock(client, actor, "luxury_items", input);
  const [row] = await query<{ name: string }>(
    "DELETE FROM luxury_items WHERE household_id=$1 AND id=$2 RETURNING name",
    [actor.householdId, input.id],
    client,
  );
  return { id: input.id, name: row.name };
}

export async function createLuxuryDeposit(
  client: PoolClient,
  actor: Actor,
  input: DepositInput,
) {
  const [row] = await query<LuxuryDeposit>(
    `INSERT INTO luxury_deposits(household_id,deposited_on,amount,memo,created_by,updated_by)
     VALUES($1,$2,$3,$4,$5,$5) RETURNING ${DEPOSIT_COLUMNS}`,
    [
      actor.householdId,
      input.deposited_on,
      input.amount,
      input.memo,
      actor.userId,
    ],
    client,
  );
  return row;
}
export async function updateLuxuryDeposit(
  client: PoolClient,
  actor: Actor,
  input: Ref & DepositInput,
) {
  await lock(client, actor, "luxury_deposits", input);
  const [row] = await query<LuxuryDeposit>(
    `UPDATE luxury_deposits SET deposited_on=$3, amount=$4, memo=$5, updated_by=$6, updated_at=now(), version=version+1
     WHERE household_id=$1 AND id=$2 RETURNING ${DEPOSIT_COLUMNS}`,
    [
      actor.householdId,
      input.id,
      input.deposited_on,
      input.amount,
      input.memo,
      actor.userId,
    ],
    client,
  );
  return row;
}
export async function deleteLuxuryDeposit(
  client: PoolClient,
  actor: Actor,
  input: Ref,
) {
  await lock(client, actor, "luxury_deposits", input);
  const [row] = await query<LuxuryDeposit>(
    `DELETE FROM luxury_deposits WHERE household_id=$1 AND id=$2 RETURNING ${DEPOSIT_COLUMNS}`,
    [actor.householdId, input.id],
    client,
  );
  return row;
}

export async function listLuxury(actor: Actor): Promise<LuxuryState> {
  requireScope(actor, "asset:read");
  const [items, deposits] = await Promise.all([
    query<LuxuryItem>(
      `SELECT ${ITEM_COLUMNS} FROM luxury_items i WHERE i.household_id=$1
       ORDER BY i.bought_on DESC, i.created_at DESC`,
      [actor.householdId],
    ),
    query<LuxuryDeposit>(
      `SELECT ${DEPOSIT_COLUMNS} FROM luxury_deposits WHERE household_id=$1
       ORDER BY deposited_on DESC, created_at DESC`,
      [actor.householdId],
    ),
  ]);
  return { items, deposits };
}

// 물건 사진. 웹에서만 올린다(MCP 도구 없음). 저장 규칙은 와인·커피 브랜드 사진과 같다.
// 사진을 바꾸면 물건 version이 올라 화면의 사진 주소(?v=)도 바뀐다.
const photoSchema = z
  .object({
    item_id: z.uuid(),
    expected_version: z.number().int().positive(),
    image_base64: z.string().min(4).max(2800000),
  })
  .strict();
export async function uploadLuxuryPhoto(actor: Actor, raw: unknown) {
  requireScope(actor, "asset:write");
  if (actor.channel !== "web")
    throw new AppError(
      "FORBIDDEN",
      "사진은 웹 화면에서만 올릴 수 있습니다.",
      403,
    );
  const input = photoSchema.parse(raw);
  if (
    !/^[A-Za-z0-9+/]+={0,2}$/.test(input.image_base64) ||
    input.image_base64.length % 4 !== 0
  )
    throw new AppError("INVALID_PHOTO", "올바른 base64 사진이 필요합니다.");
  const content = await normalizePhoto(
    Buffer.from(input.image_base64, "base64"),
  );
  return transaction(async (client) => {
    const [member] = await query(
      "SELECT 1 FROM household_members WHERE household_id=$1 AND user_id=$2 AND active=true FOR SHARE",
      [actor.householdId, actor.userId],
      client,
    );
    if (!member)
      throw new AppError("FORBIDDEN", "가족 접근 권한이 없습니다.", 403);
    await lock(client, actor, "luxury_items", {
      id: input.item_id,
      expected_version: input.expected_version,
    });
    await query(
      "INSERT INTO luxury_item_photos(item_id,content,content_hash) VALUES($1,$2,$3) ON CONFLICT(item_id) DO UPDATE SET content=excluded.content,content_hash=excluded.content_hash,updated_at=now()",
      [
        input.item_id,
        content,
        createHash("sha256").update(content).digest("hex"),
      ],
      client,
    );
    await query(
      "UPDATE luxury_items SET version=version+1, updated_by=$2, updated_at=now() WHERE id=$1",
      [input.item_id, actor.userId],
      client,
    );
    return readItem(client, actor, input.item_id);
  });
}
