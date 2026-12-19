import { webActor, errorResponse, rateLimit } from "@/server/security";
import { listLuxury } from "@/server/luxury";
export const runtime = "nodejs";
// 취미 / 명품 목록(산 물건·적립). 쓰기는 공통 POST /api/commands(luxury_*)를 쓴다. 웹 전용.
export async function GET(request: Request) {
  try {
    const actor = await webActor(request.headers);
    await rateLimit(`luxury-read:${actor.userId}`);
    return Response.json(await listLuxury(actor), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
