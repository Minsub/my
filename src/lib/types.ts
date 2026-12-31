export type Role = "owner" | "member";
export type Scope =
  | "coffee:read"
  | "coffee:write"
  | "wine:read"
  | "wine:write"
  | "asset:read"
  | "asset:write"
  | "meal:read"
  | "meal:write"
  | "baby:write";
export type Actor = {
  userId: string;
  householdId: string;
  role: Role;
  scopes: Scope[];
  // shortcut은 iOS 단축어 토큰. scopes가 비어 있고 단축어 API가 허용한 일만 한다.
  channel: "web" | "mcp" | "shortcut";
  clientId?: string;
};
export type Brand = {
  id: string;
  name: string;
  url: string;
  description: string;
  version: number;
  created_by: string | null;
  has_photo?: boolean;
};
// 용량별 판매 가격 한 줄. 중량 또는 가격 중 하나는 있다.
export type BeanPrice = { weight_g: number | null; price: number | null };
export type Bean = {
  id: string;
  brand_id: string;
  name: string;
  product_url: string;
  image_url: string | null;
  roast: string | null;
  flavor: string;
  prices: BeanPrice[];
  version: number;
  created_by: string | null;
};
export type Preference = {
  id: string;
  bean_id: string;
  user_id: string;
  status: string | null;
  recommendation: string | null;
  note: string;
  version: number;
};
export type Brew = {
  id: string;
  bean_id: string;
  user_id: string;
  machine_id: string;
  grind: number;
  dose: number;
  note: string;
  created_at: string;
};
export type Wine = {
  reference_price?: number | null;
  reference_purchased_on?: string | null;
  has_photo?: boolean;
  id: string;
  display_id: number;
  name: string;
  english_name: string;
  producer: string;
  type: string;
  country: string;
  region: string;
  grapes: string;
  vintage_kind: string;
  vintage: number | null;
  volume_ml: number | null;
  stock: number;
  version: number;
  archived: boolean;
  created_by: string | null;
};
export type StockEvent = {
  purchase_id?: string | null;
  id: string;
  wine_id: string;
  kind: string;
  delta: number;
  occurred_on: string;
  created_at: string;
  created_by: string;
  reason: string;
  reverses_id: string | null;
};
export type Purchase = {
  id: string;
  wine_id: string;
  quantity: number;
  unit_price: number | null;
  purchased_on: string;
  store: string;
};
export type Tasting = {
  id: string;
  wine_id: string;
  user_id: string;
  tasted_on: string | null;
  score: number | null;
  note: string;
  repurchase: boolean | null;
  event_id: string | null;
};
// 셀러 층에 넣은 병 수. 와인별 합계는 재고 이하이고 나머지는 "자리 없음"이다.
export type Placement = {
  wine_id: string;
  shelf: number;
  quantity: number;
  placed_at: string;
};
export type Glass = {
  id: string;
  name: string;
  brand: string;
  type: string;
  note: string;
  version: number;
  created_by: string | null;
};
export type Member = {
  user_id: string;
  name: string;
  role: Role;
  active: boolean;
};
export type Invite = { id: string; email: string; role: Role; active: boolean };
export type Activity = {
  id: string;
  operation: string;
  user_id: string;
  channel: string;
  created_at: string;
  label: string;
};
export type Snapshot = {
  household: { id: string; name: string };
  user: { id: string; name: string; role: Role };
  brands: Brand[];
  beans: Bean[];
  preferences: Preference[];
  brews: Brew[];
  wines: Wine[];
  events: StockEvent[];
  purchases: Purchase[];
  tastings: Tasting[];
  glasses: Glass[];
  placements: Placement[];
  members: Member[];
  invites: Invite[];
  activities: Activity[];
};
export const allScopes: Scope[] = [
  "coffee:read",
  "coffee:write",
  "wine:read",
  "wine:write",
  "asset:read",
  "asset:write",
  "meal:read",
  "meal:write",
  // 꼬미 태동 추가 전용. 임신 기록 조회 권한은 만들지 않는다.
  "baby:write",
];
export const roastOptions = ["약배전", "중배전", "강배전"];
export const wineTypes = [
  "레드",
  "화이트",
  "로제",
  "스파클링",
  "디저트",
  "주정강화",
];
export const glassTypes = [
  "보르도형",
  "부르고뉴형",
  "유니버설",
  "화이트와인형",
  "샴페인 플루트",
  "샴페인 쿠페",
  "디저트/포트",
  "리델-쉬라",
  "리델-샴페인&리슬링",
  "리델-사케",
];
