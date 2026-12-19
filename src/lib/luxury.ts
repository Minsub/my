// 취미 / 명품. 화면·서버가 같이 쓰는 타입과 계산.
// 남은 돈은 저장하지 않고 적립 합계 - 산 가격 합계로 계산한다.
export const LUXURY_NAME_MAX = 80;
export const LUXURY_KIND_MAX = 20;
export const LUXURY_MEMO_MAX = 100;
export const LUXURY_AMOUNT_MAX = 1000000000;
// 해마다 적립하기로 한 금액. 적립 창의 기본값일 뿐 다른 금액도 적을 수 있다.
export const LUXURY_YEARLY_DEPOSIT = 5000000;
// 타입 입력 제안. 고정 목록이 아니라 처음 쓸 때 고르기 쉽게 보여주는 예시다.
export const luxuryKindSuggestions = [
  "귀걸이",
  "목걸이",
  "반지",
  "팔찌",
  "가방",
  "시계",
];

export type LuxuryItem = {
  id: string;
  bought_on: string;
  name: string;
  kind: string;
  price: number;
  current_price: number | null;
  current_price_on: string | null;
  has_photo: boolean;
  version: number;
};
export type LuxuryDeposit = {
  id: string;
  deposited_on: string;
  amount: number;
  memo: string;
  version: number;
};
export type LuxuryState = { items: LuxuryItem[]; deposits: LuxuryDeposit[] };

// 적립 표의 음수 금액은 차감이다. 적립과 차감을 나눠 합한다.
export const luxuryDepositLabel = (d: { amount: number }) =>
  d.amount < 0 ? "차감" : "적립";
export function luxurySummary({ items, deposits }: LuxuryState) {
  const deposited = deposits.reduce((s, d) => s + Math.max(d.amount, 0), 0);
  const deducted = deposits.reduce((s, d) => s - Math.min(d.amount, 0), 0);
  const spent = items.reduce((s, i) => s + i.price, 0);
  // 현재가를 안 적은 물건은 산 가격으로 본다.
  const value = items.reduce((s, i) => s + (i.current_price ?? i.price), 0);
  return {
    deposited,
    deducted,
    spent,
    balance: deposited - deducted - spent,
    value,
    gain: value - spent,
  };
}

export type LuxuryLedgerRow =
  | {
      type: "deposit";
      date: string;
      amount: number;
      balance: number;
      deposit: LuxuryDeposit;
    }
  | {
      type: "item";
      date: string;
      amount: number;
      balance: number;
      item: LuxuryItem;
    };
// 적립·구매를 날짜순으로 이어 붙여 그때마다 남은 돈을 계산한다. 같은 날이면 적립을 먼저 둔다.
// 화면에는 최근 것부터 보여주므로 뒤집어서 돌려준다.
export function luxuryLedger({ items, deposits }: LuxuryState) {
  const rows = [
    ...deposits.map((d) => ({
      type: "deposit" as const,
      date: d.deposited_on,
      amount: d.amount,
      deposit: d,
    })),
    ...items.map((i) => ({
      type: "item" as const,
      date: i.bought_on,
      amount: -i.price,
      item: i,
    })),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.type === b.type ? 0 : a.type === "deposit" ? -1 : 1),
  );
  let balance = 0;
  return rows
    .map((r) => ({ ...r, balance: (balance += r.amount) }) as LuxuryLedgerRow)
    .reverse();
}

export const luxuryWon = (n: number) =>
  new Intl.NumberFormat("ko-KR").format(n) + "원";
// 금액 입력은 쉼표·공백·"원"·"만"을 허용한다("500만" → 5000000).
export function parseLuxuryAmount(text: string): number | null {
  const t = text.replace(/[,\s원]/g, "");
  if (!t) return null;
  const m = t.match(/^(\d+(?:\.\d+)?)(만)?$/);
  if (!m) return null;
  const n = Math.round(Number(m[1]) * (m[2] ? 10000 : 1));
  return Number.isSafeInteger(n) && n >= 0 && n <= LUXURY_AMOUNT_MAX ? n : null;
}
export const luxuryPhotoUrl = (i: LuxuryItem) =>
  `/api/luxury/${i.id}/photo?v=${i.version}`;
