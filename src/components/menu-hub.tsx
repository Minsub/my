"use client";
import Link from "next/link";
import {
  ArrowUpRight,
  CakeSlice,
  Clock,
  Maximize2,
  SlidersHorizontal,
  Coffee,
  CookingPot,
  Gem,
  Refrigerator,
  Timer,
  Wine,
  type LucideIcon,
} from "lucide-react";
export type HubItem = {
  path: string;
  title: string;
  description: string;
  icon: LucideIcon;
};
// 한 메뉴 아래 하위 화면을 카드로 나열한다. 자산관리·취미·꼬미가 같은 모양을 쓴다.
export function MenuHub({
  eyebrow,
  title,
  description,
  items,
  href,
}: {
  eyebrow: string;
  title: string;
  description: string;
  items: HubItem[];
  href: (path: string) => string;
}) {
  return (
    <div className="hub-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h1>
            {title}
            <span className="heading-dot">.</span>
          </h1>
          <p>{description}</p>
        </div>
      </div>
      <section className="hub-menu" aria-label={`${title} 하위 화면`}>
        {items.map((item) => (
          <Link
            className="hub-menu-card"
            href={href(item.path)}
            key={item.path}
          >
            <span className="hub-menu-icon">
              <item.icon size={22} />
            </span>
            <div>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
            </div>
            <ArrowUpRight size={18} />
          </Link>
        ))}
      </section>
    </div>
  );
}
export const hobbyMenus: HubItem[] = [
  {
    path: "/coffee",
    title: "커피 원두",
    description: "원두·브랜드·머신 추출 설정과 구성원별 평가를 봅니다.",
    icon: Coffee,
  },
  {
    path: "/wine",
    title: "와인 셀러",
    description: "보유 와인, 입고·소비, 시음 기록과 와인잔을 관리합니다.",
    icon: Wine,
  },
  {
    path: "/hobby/baking",
    title: "베이킹",
    description: "케이크·구움과자 레시피를 재료·오븐·공정별로 봅니다.",
    icon: CakeSlice,
  },
  {
    path: "/hobby/meals",
    title: "집밥",
    description: "집에서 해먹을 요리를 재료·카테고리·태그로 모아보고 고릅니다.",
    icon: CookingPot,
  },
  {
    path: "/hobby/fridge",
    title: "냉장고",
    description:
      "냉장·냉동실에 있는 재료와 그걸로 해먹을 집밥을 한 화면에서 봅니다.",
    icon: Refrigerator,
  },
  {
    path: "/hobby/luxury",
    title: "명품",
    description:
      "해마다 적립하는 돈으로 산 귀금속·가방과 남은 돈, 지금 시세를 기록합니다.",
    icon: Gem,
  },
  {
    path: "/hobby/clock",
    title: "시계",
    description:
      "iPad를 켜두고 보는 큰 시계와 지금 날씨를 검정 화면에 띄웁니다.",
    icon: Clock,
  },
];
export const clockMenus: HubItem[] = [
  {
    path: "/hobby/clock/view",
    title: "시계 보기",
    description:
      "날짜·지금 날씨와 초까지 나오는 큰 시계를 검정 전체 화면으로 켭니다.",
    icon: Maximize2,
  },
  {
    path: "/hobby/clock/settings",
    title: "시계 설정",
    description:
      "시계 글꼴·굵기·색·크기, 세로 늘이기와 초 표시를 이 기기에 맞춥니다.",
    icon: SlidersHorizontal,
  },
];
export const kkomiMenus: HubItem[] = [
  {
    path: "/baby/pregnancy",
    title: "임신 기록",
    description: "배뭉침·통증 주기, 출혈, 진료·검사 기록을 한곳에서 봅니다.",
    icon: Timer,
  },
];
