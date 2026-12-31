import { AppError, errorResponse, rateLimit } from "@/server/security";
import { recordShortcutMovement } from "@/server/pregnancy";
import { shortcutActor } from "@/server/shortcuts";
export const runtime = "nodejs";
// iOS 단축어의 태동 기록. 쿠키를 쓰지 않고 토큰만 받으므로 sameOrigin 검사는 하지 않는다.
// 단축어가 응답을 그대로 읽을 수 있게 성공·오류 모두 한 문장의 일반 텍스트로 답한다.
const say = (text: string, status = 200) =>
  new Response(text, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
export async function POST(request: Request) {
  try {
    const actor = await shortcutActor(request, "baby:movement");
    await rateLimit(`shortcut:${actor.userId}`, 30);
    const text = await request.text();
    if (text.length > 1024)
      throw new AppError("TOO_LARGE", "입력이 너무 큽니다.", 413);
    const body: unknown = JSON.parse(text);
    return say(
      await recordShortcutMovement(
        actor,
        (body as { level?: unknown } | null)?.level,
      ),
    );
  } catch (e) {
    const response = errorResponse(e);
    const { error } = await response.json();
    return say(error.message, response.status);
  }
}
