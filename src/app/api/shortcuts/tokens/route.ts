import { z } from "zod";
import {
  errorResponse,
  rateLimit,
  sameOrigin,
  webActor,
} from "@/server/security";
import {
  createShortcutToken,
  listShortcutTokens,
  revokeShortcutToken,
} from "@/server/shortcuts";
export const runtime = "nodejs";
// 설정 화면의 단축어 토큰 관리. 웹 세션 전용이다.
const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: Request) {
  try {
    const actor = await webActor(request.headers);
    return Response.json(
      { data: await listShortcutTokens(actor) },
      { headers },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const actor = await webActor(request.headers);
    await rateLimit(`shortcut-token:${actor.userId}`, 10);
    return Response.json(
      { data: await createShortcutToken(actor) },
      { headers },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
export async function DELETE(request: Request) {
  try {
    sameOrigin(request);
    const actor = await webActor(request.headers);
    const id = z.uuid().parse(new URL(request.url).searchParams.get("id"));
    await revokeShortcutToken(actor, id);
    return Response.json({ data: { id } }, { headers });
  } catch (e) {
    return errorResponse(e);
  }
}
