-- iOS 단축어(Siri)에서 쓰는 개인 토큰. 만료는 없고 설정 화면에서 해제한다. 원문은 만들 때 한 번만 보여주고
-- 여기에는 SHA-256만 둔다. scopes는 토큰이 할 수 있는 일이며(baby:movement = 태동 추가) MCP scope와 별개다.
CREATE TABLE IF NOT EXISTS shortcut_tokens (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 household_id uuid NOT NULL REFERENCES households(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
 token_hash text NOT NULL UNIQUE CHECK(length(token_hash)=64),
 hint text NOT NULL CHECK(length(hint)=4),
 scopes text[] NOT NULL CHECK(cardinality(scopes) > 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 last_used_at timestamptz,
 revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS shortcut_tokens_user ON shortcut_tokens(household_id, user_id, created_at DESC);
