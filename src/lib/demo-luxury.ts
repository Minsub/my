import type { LuxuryState } from "./luxury";
// 둘러보기(/demo?view=/hobby/luxury)용 예시. 화면에서만 보이고 저장하지 않는다. 사진은 없다.
export const demoLuxury = (): LuxuryState => ({
  items: [
    {
      id: "demo-lx-3",
      bought_on: "2026-10-03",
      name: "클래식 체인 숄더백",
      kind: "가방",
      price: 5800000,
      current_price: 6300000,
      current_price_on: "2026-12-01",
      has_photo: false,
      version: 1,
    },
    {
      id: "demo-lx-2",
      bought_on: "2025-12-20",
      name: "18K 진주 드롭 귀걸이",
      kind: "귀걸이",
      price: 1450000,
      current_price: 1600000,
      current_price_on: "2026-11-15",
      has_photo: false,
      version: 1,
    },
    {
      id: "demo-lx-1",
      bought_on: "2025-05-11",
      name: "골드 테니스 목걸이",
      kind: "목걸이",
      price: 2300000,
      current_price: null,
      current_price_on: null,
      has_photo: false,
      version: 1,
    },
  ],
  deposits: [
    {
      id: "demo-dp-3",
      deposited_on: "2026-06-15",
      amount: -300000,
      memo: "목걸이 수선비로 꺼내 씀",
      version: 1,
    },
    {
      id: "demo-dp-2",
      deposited_on: "2026-01-01",
      amount: 5000000,
      memo: "2026년 적립",
      version: 1,
    },
    {
      id: "demo-dp-1",
      deposited_on: "2025-01-01",
      amount: 5000000,
      memo: "2025년 적립",
      version: 1,
    },
  ],
});
