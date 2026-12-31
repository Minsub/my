import { createHash, randomBytes } from "node:crypto";
import { query, transaction } from "./db";
import { actorForUser, AppError } from "./security";
import {
  SHORTCUT_MAX_TOKENS,
  type ShortcutScope,
  type ShortcutToken,
} from "@/lib/shortcuts";
import type { Actor } from "@/lib/types";

// iOS 단축어는 로그인 쿠키도 OAuth 갱신도 쓸 수 없어 만료 없는 개인 토큰을 쓴다.
// 대신 토큰이 할 수 있는 일을 scopes로 좁히고, 원문은 저장하지 않으며, 설정 화면에서 바로 해제한다.
const tokenPattern = /^mono_[A-Za-z0-9_-]{43}$/;
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const COLUMNS = "id, hint, created_at, last_used_at";
type Row = Omit<ShortcutToken, "created_at" | "last_used_at"> & {
  created_at: Date;
  last_used_at: Date | null;
};
const toToken = (r: Row): ShortcutToken => ({
  id: r.id,
  hint: r.hint,
  created_at: r.created_at.toISOString(),
  last_used_at: r.last_used_at?.toISOString() ?? null,
});
function webOnly(actor: Actor) {
  if (actor.channel !== "web")
    throw new AppError("FORBIDDEN", "웹 화면에서만 할 수 있습니다.", 403);
}

// 토큰은 만든 사람 본인만 보고 해제한다.
export async function listShortcutTokens(actor: Actor) {
  webOnly(actor);
  const rows = await query<Row>(
    `SELECT ${COLUMNS} FROM shortcut_tokens
     WHERE household_id=$1 AND user_id=$2 AND revoked_at IS NULL ORDER BY created_at DESC`,
    [actor.householdId, actor.userId],
  );
  return rows.map(toToken);
}
export async function createShortcutToken(actor: Actor) {
  webOnly(actor);
  const token = `mono_${randomBytes(32).toString("base64url")}`;
  const scopes: ShortcutScope[] = ["baby:movement"];
  return transaction(async (client) => {
    await query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      [`shortcut_tokens:${actor.userId}`],
      client,
    );
    const [{ count }] = await query<{ count: number }>(
      "SELECT count(*)::int AS count FROM shortcut_tokens WHERE household_id=$1 AND user_id=$2 AND revoked_at IS NULL",
      [actor.householdId, actor.userId],
      client,
    );
    if (count >= SHORTCUT_MAX_TOKENS)
      throw new AppError(
        "LIMIT_REACHED",
        `토큰은 ${SHORTCUT_MAX_TOKENS}개까지 만들 수 있습니다. 쓰지 않는 토큰을 해제해주세요.`,
        409,
      );
    const [row] = await query<Row>(
      `INSERT INTO shortcut_tokens(household_id,user_id,token_hash,hint,scopes)
       VALUES($1,$2,$3,$4,$5) RETURNING ${COLUMNS}`,
      [
        actor.householdId,
        actor.userId,
        hashToken(token),
        token.slice(-4),
        scopes,
      ],
      client,
    );
    // 원문은 이 응답에서만 나간다.
    return { token, item: toToken(row) };
  });
}
export async function revokeShortcutToken(actor: Actor, id: string) {
  webOnly(actor);
  const [row] = await query(
    `UPDATE shortcut_tokens SET revoked_at=now()
     WHERE household_id=$1 AND user_id=$2 AND id=$3 AND revoked_at IS NULL RETURNING id`,
    [actor.householdId, actor.userId, id],
  );
  if (!row) throw new AppError("NOT_FOUND", "토큰을 찾을 수 없습니다.", 404);
}

// 단축어 요청의 Actor. scopes를 비워 두므로 공통 명령(execute)이나 MCP 도구에는 쓸 수 없고,
// 각 단축어 API가 channel "shortcut"을 명시적으로 받아들인 일만 한다.
export async function shortcutActor(
  request: Request,
  scope: ShortcutScope,
): Promise<Actor> {
  const invalid = () =>
    new AppError(
      "UNAUTHORIZED",
      "토큰이 맞지 않아요. 모노 설정에서 다시 만들어 주세요.",
      401,
    );
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer\s+(\S+)\s*$/i)?.[1];
  if (!token || !tokenPattern.test(token)) throw invalid();
  const [row] = await query<{
    user_id: string;
    household_id: string;
    scopes: string[];
  }>(
    `UPDATE shortcut_tokens SET last_used_at=now()
     WHERE token_hash=$1 AND revoked_at IS NULL RETURNING user_id, household_id, scopes`,
    [hashToken(token)],
  );
  if (!row) throw invalid();
  if (!row.scopes.includes(scope))
    throw new AppError("FORBIDDEN", "이 토큰으로는 할 수 없는 일이에요.", 403);
  const actor = await actorForUser(row.user_id, "shortcut", []);
  if (actor.householdId !== row.household_id) throw invalid();
  return actor;
}
