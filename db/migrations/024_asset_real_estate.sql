-- 부동산 순자산. 현재가에서 대출을 뺀 금액을 한 달에 한 번 화면에서 직접 적는다.
-- 구성원(asset_owners)에 속하지 않는 공간 전체의 자산이라 소유자 없이 공간 x 월에 한 건만 둔다.
-- 금융자산 스냅샷처럼 원본 항목을 두지 않는다. 화면은 종합 보기의 요약(총자산·구성·위험/안전·추이)에만 합친다.
-- 0원은 "이 달부터 부동산 없음"이다. 기록이 없는 달은 직전 기록을 이어 쓰므로, 처분했으면 0원을 적어 끊는다.
CREATE TABLE asset_real_estate (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 household_id uuid NOT NULL REFERENCES households(id),
 month date NOT NULL CHECK(extract(day FROM month)=1),
 amount bigint NOT NULL CHECK(amount>=0 AND amount<=1000000000000),
 version int NOT NULL DEFAULT 1 CHECK(version>0),
 created_by text NOT NULL REFERENCES "user"(id),
 updated_by text NOT NULL REFERENCES "user"(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(household_id,id), UNIQUE(household_id,month)
);
