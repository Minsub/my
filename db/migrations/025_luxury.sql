-- 취미 / 명품. 귀금속·명품 가방을 사는 돈을 해마다 정액으로 적립(이월)하고, 산 물건을 기록한다.
-- 남은 돈은 따로 저장하지 않고 적립 합계 - 산 가격 합계로 계산한다. 남은 돈보다 비싼 물건도 기록할 수 있다(음수로 보인다).
-- 적립은 해마다 사람이 직접 한 줄 넣는다(자동 적립 없음).
-- 구성원이 함께 보는 기록이라 공간 안의 누구나 고치고 지운다. 같은 행을 동시에 고치면 version으로 막는다.
CREATE TABLE IF NOT EXISTS luxury_deposits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 household_id uuid NOT NULL REFERENCES households(id) ON DELETE CASCADE,
 deposited_on date NOT NULL,
 amount int NOT NULL CHECK(amount > 0 AND amount <= 1000000000),
 memo text NOT NULL DEFAULT '' CHECK(length(memo) <= 100),
 version int NOT NULL DEFAULT 1 CHECK(version > 0),
 created_by text NOT NULL REFERENCES "user"(id),
 updated_by text NOT NULL REFERENCES "user"(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(household_id,id)
);
CREATE INDEX IF NOT EXISTS luxury_deposits_on ON luxury_deposits(household_id,deposited_on);
-- kind는 고정 목록이 아닌 문자열이다(귀걸이·목걸이·가방 등). current_price는 사람이 시세를 보고 계속 고쳐 적는 값이고
-- current_price_on은 그 값을 마지막으로 바꾼 날(서울 날짜)이다. 시세 이력은 남기지 않는다.
CREATE TABLE IF NOT EXISTS luxury_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 household_id uuid NOT NULL REFERENCES households(id) ON DELETE CASCADE,
 bought_on date NOT NULL,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
 kind text NOT NULL CHECK(length(kind) BETWEEN 1 AND 20),
 price int NOT NULL CHECK(price >= 0 AND price <= 1000000000),
 current_price int CHECK(current_price >= 0 AND current_price <= 1000000000),
 current_price_on date,
 version int NOT NULL DEFAULT 1 CHECK(version > 0),
 created_by text NOT NULL REFERENCES "user"(id),
 updated_by text NOT NULL REFERENCES "user"(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((current_price IS NULL) = (current_price_on IS NULL)),
 UNIQUE(household_id,id)
);
CREATE INDEX IF NOT EXISTS luxury_items_on ON luxury_items(household_id,bought_on);
-- 물건 사진 한 장. 웹에서만 올리고 저장 규칙은 와인·커피 브랜드 사진과 같다(1000px WebP, 300KB 상한).
CREATE TABLE IF NOT EXISTS luxury_item_photos (
 item_id uuid PRIMARY KEY REFERENCES luxury_items(id) ON DELETE CASCADE,
 content bytea NOT NULL CHECK(octet_length(content) <= 300000),
 content_hash text NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
