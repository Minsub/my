// iOS 단축어(Siri) 연결의 공통 정의. 화면과 서버가 같이 쓴다.
export type ShortcutScope = "baby:movement";
export type ShortcutToken = {
  id: string;
  // 토큰 끝 네 글자. 어느 토큰인지 알아보는 용도다.
  hint: string;
  created_at: string;
  last_used_at: string | null;
};
export const SHORTCUT_MAX_TOKENS = 5;
