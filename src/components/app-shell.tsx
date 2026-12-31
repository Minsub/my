"use client";
import { CashOld } from "./cash-old";
import { CashDashboard } from "./cash-dashboard";
import { AssetHub } from "./asset-hub";
import { MenuHub, clockMenus, hobbyMenus, kkomiMenus } from "./menu-hub";
import { PregnancyLog } from "./pregnancy-log";
import { BakingRecipeList } from "./baking-recipes";
import { BakingRecipeView } from "./baking-recipe";
import { MealList } from "./meal-list";
import { FridgeBoard } from "./fridge-board";
import { LuxuryLedger } from "./luxury-ledger";
import { FridgeScreen } from "./fridge-screen";
import { ClockScreen } from "./clock-screen";
import { ClockSettingsPage } from "./clock-settings";
import { AssetStatus } from "./asset-status";
import { AssetRecords } from "./asset-records";
import { AssetPlans } from "./asset-plans";
import { HtmlPageList, HtmlPageView, UploadedHtmlView } from "./html-pages";
import { WorkspaceHome } from "./workspace-home";
import { WineCellar, WineDetailPhoto } from "./wine-cellar";
import { WineShares } from "./wine-share";
import { WinePhotoUpload } from "./wine-photo-upload";
import { PlacementEditor, WineCellarMap } from "./wine-cellar-map";
import { BrandMark, BrandPhotoButton } from "./coffee-brand-photo";
import {
  COFFEE_MAX_PRICES,
  beanStatus,
  mainPrice,
  weightLabel,
} from "@/lib/coffee";
import { placementLabel, wineFacts, winePlacement } from "@/lib/wine-cellar";
/* eslint-disable @next/next/no-location-assign-relative-destination -- Full navigation deliberately clears all cached family data when a session ends. */
import Link from "next/link";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  Coffee,
  ExternalLink,
  Heart,
  Home,
  Wallet,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Shapes,
  Baby,
  Users,
  Wine as WineIcon,
  X,
  GlassWater,
  Archive,
  FileCode2,
  Undo2,
  Pencil,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { findHtmlPage, isHtmlUploadId } from "@/lib/html-pages";
import { findBakingRecipe } from "@/lib/baking";
import type { Bean, Purchase, Snapshot, Wine } from "@/lib/types";
import { wineTypes, glassTypes } from "@/lib/types";
import { money, today, dateLabel, vintageLabel } from "@/lib/format";
import type { Operation } from "@/lib/contracts";
import { RecordForm, type FormSpec, type Field } from "./record-form";
import { ConnectionSettings } from "./connections";
import { ShortcutTokens } from "./shortcut-tokens";
const nav = [
  { href: "/", label: "홈", icon: Home },
  { href: "/hobby", label: "취미", icon: Shapes },
  { href: "/assets", label: "자산관리", icon: Wallet },
  { href: "/baby", label: "꼬미", icon: Baby },
  { href: "/etc/html", label: "기타", icon: FileCode2 },
  { href: "/settings", label: "설정", icon: Settings },
];
const select = (values: string[]) =>
  values.map((value) => ({ value, label: value }));
const number = (name: string, label: string, value?: number | null): Field => ({
  name,
  label,
  type: "number",
  value,
});
const txt = (
  name: string,
  label: string,
  value?: string,
  required = false,
): Field => ({ name, label, value, required });
const area = (name: string, label: string, value?: string): Field => ({
  name,
  label,
  value,
  type: "textarea",
});
const options = (
  name: string,
  label: string,
  values: string[],
  value?: string | null,
  required = false,
): Field => ({
  name,
  label,
  type: "select",
  options: select(values),
  value,
  required,
});
const RECOMMEND_ANY = "any-추천";
const RECOMMEND_CHIPS = [
  { value: "", label: "전체 원두" },
  { value: RECOMMEND_ANY, label: "누군가 추천" },
  { value: "추천", label: "추천" },
  { value: "보통", label: "보통" },
  { value: "비추천", label: "비추천" },
];
function Tag({
  children,
  tone = "",
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={`tag ${tone}`}>{children}</span>;
}
export function AppShell({
  initial,
  path = "/",
  demo = false,
  initialQuery = {},
}: {
  initial: Snapshot;
  path?: string;
  demo?: boolean;
  initialQuery?: Record<string, string>;
}) {
  const router = useRouter();
  const [data, setData] = useState(initial),
    [form, setForm] = useState<FormSpec | null>(null),
    [placementFor, setPlacementFor] = useState<Wine | null>(null),
    [toast, setToast] = useState(""),
    [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState(initialQuery.q ?? ""),
    [brand, setBrand] = useState(initialQuery.brand ?? ""),
    [recommend, setRecommend] = useState(initialQuery.recommend ?? ""),
    [status, setStatus] = useState(initialQuery.status ?? ""),
    [person, setPerson] = useState(initialQuery.person ?? initial.user.id),
    [stockOnly, setStockOnly] = useState(initialQuery.stock !== "all"),
    [coffeeSort, setCoffeeSort] = useState(initialQuery.sort ?? "name");
  const active =
    path.startsWith("/hobby") ||
    path.startsWith("/coffee") ||
    path.startsWith("/wine")
      ? "/hobby"
      : path.startsWith("/cash") || path.startsWith("/assets")
        ? "/assets"
        : path.startsWith("/baby")
          ? "/baby"
          : path.startsWith("/etc")
            ? "/etc/html"
            : path.startsWith("/settings")
              ? "/settings"
              : "/";
  const href = (url: string) => {
    if (!demo) return url;
    const target = new URL(url, "https://mono.local");
    target.searchParams.set("view", target.pathname);
    return `/demo?${target.searchParams}${target.hash}`;
  };
  const coffeeQuery = new URLSearchParams({
    q: search,
    brand,
    recommend,
    status,
    person,
    sort: coffeeSort,
  }).toString();
  const coffeeListUrl = `/coffee?${coffeeQuery}`;
  const updateFilter = (key: string, value: string) => {
    const url = new URL(window.location.href);
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
  };
  const inform = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 5000);
  };
  async function reload() {
    if (demo) {
      inform("문서에 있는 초기 목록을 미리 보고 있습니다.");
      return;
    }
    setRefreshing(true);
    try {
      const r = await fetch("/api/data", { cache: "no-store" });
      if (!r.ok) {
        if (r.status === 401) window.location.assign("/login");
        throw Error("새로고침하지 못했습니다.");
      }
      setData(await r.json());
    } catch (e) {
      inform((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }
  async function save(operation: Operation, input: Record<string, unknown>) {
    if (demo)
      throw Error("미리보기에서는 저장하지 않습니다. 로그인 후 이용해주세요.");
    const r = await fetch("/api/commands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operation, input }),
    });
    const body = await r.json();
    if (!r.ok) throw Error(body.error?.message ?? "저장하지 못했습니다.");
    // 지운 와인의 상세에 머물지 않도록 목록으로 먼저 옮긴다.
    if (operation === "wine_delete") {
      router.push(href("/wine"));
      await reload();
      inform("와인을 삭제했습니다.");
      return;
    }
    await reload();
    if (operation === "wine_create") {
      setStockOnly(false);
      updateFilter("stock", "all");
    }
    inform("기록을 저장했습니다.");
  }
  const open = (spec: FormSpec) => {
    if (demo) {
      inform("둘러보기 화면입니다. 로그인하면 기록을 저장할 수 있어요.");
      return;
    }
    setForm(spec);
  };
  const ownPrefs = data.preferences.filter(
    (p) => person === "all" || p.user_id === person,
  );
  const myPref = (bean: Bean) =>
    data.preferences.find(
      (p) => p.bean_id === bean.id && p.user_id === data.user.id,
    );
  const recommenders = (beanId: string) =>
    data.preferences.filter(
      (p) => p.bean_id === beanId && p.recommendation === "추천",
    );
  const brandName = (bean: Bean) =>
    data.brands.find((b) => b.id === bean.brand_id)?.name ?? "";
  const brandIndex = (id: string) => data.brands.findIndex((b) => b.id === id);
  const memberName = (id: string) =>
    data.members.find((m) => m.user_id === id)?.name ?? "가족";
  const editAllowed = (row: { created_by?: string | null }) =>
    data.user.role === "owner" || row.created_by === data.user.id;
  const anyRecommend = recommend === RECOMMEND_ANY;
  const ownRecommend = anyRecommend ? "" : recommend;
  const beans = data.beans
    .filter(
      (b) =>
        (!search ||
          (b.name + " " + brandName(b) + " " + b.flavor)
            .toLowerCase()
            .includes(search.toLowerCase())) &&
        (!brand || b.brand_id === brand) &&
        (!anyRecommend || recommenders(b.id).length > 0) &&
        // 경험은 선택한 평가 사용자의 취향 기록 여부다(사용자 전체면 누군가의 기록).
        (!status || beanStatus(b.id, ownPrefs) === status) &&
        (!ownRecommend ||
          ownPrefs.some(
            (p) => p.bean_id === b.id && p.recommendation === ownRecommend,
          )),
    )
    .sort((a, b) => {
      if (coffeeSort === "price-asc" || coffeeSort === "price-desc") {
        // 가격 정렬은 목록에 보이는 대표 옵션(가장 비싼 옵션) 기준이다.
        const price = (x: Bean) => mainPrice(x)?.price ?? null;
        const left = price(a);
        const right = price(b);
        if (left === null && right !== null) return 1;
        if (right === null && left !== null) return -1;
        if (left !== null && right !== null && left !== right)
          return (left - right) * (coffeeSort === "price-desc" ? -1 : 1);
      }
      if (coffeeSort === "brand")
        return (
          brandName(a).localeCompare(brandName(b), "ko") ||
          a.name.localeCompare(b.name, "ko")
        );
      return a.name.localeCompare(b.name, "ko");
    });
  function beanForm(bean?: Bean) {
    open({
      title: bean ? "원두 정보 수정" : "새로운 원두",
      operation: bean ? "coffee_update_bean" : "coffee_create_bean",
      extra: bean ? { id: bean.id, expected_version: bean.version } : {},
      description: "새로운 취향의 시작. 알고 있는 정보부터 채워보세요.",
      fields: [
        txt("name", "제품 이름", bean?.name, true),
        {
          name: "brand_id",
          label: "브랜드",
          type: "select",
          required: true,
          value: bean?.brand_id,
          options: data.brands.map((b) => ({ value: b.id, label: b.name })),
        },
        {
          name: "product_url",
          label: "상품 링크",
          type: "url",
          value: bean?.product_url,
        },
        {
          name: "prices",
          label: "용량별 가격",
          type: "rows",
          columns: [
            { name: "weight_g", label: "포장 중량 (g)" },
            { name: "price", label: "판매 가격 (원)" },
          ],
          rows: bean?.prices,
          max: COFFEE_MAX_PRICES,
          hint: "같은 원두를 용량별로 팔면 줄을 추가하세요. 목록에는 가장 비싼 옵션이 보입니다.",
        },
        options("roast", "배전", ["약배전", "중배전", "강배전"], bean?.roast),
        area("flavor", "맛과 향", bean?.flavor),
      ],
      transform: (v) => {
        const prices = (v.prices as Record<string, number | null>[]).filter(
          (p) => p.weight_g !== null || p.price !== null,
        );
        if (prices.some((p) => p.weight_g !== null && p.weight_g <= 0))
          throw Error("포장 중량은 1g 이상으로 입력해주세요.");
        return {
          ...v,
          prices,
          roast: v.roast || null,
          image_url: bean?.image_url ?? null,
        };
      },
    });
  }
  function preferenceForm(bean: Bean) {
    const p = myPref(bean);
    open({
      title: "내 취향 기록",
      operation: "coffee_save_preference",
      extra: { bean_id: bean.id, expected_version: p?.version ?? null },
      description: `${bean.name} · 기록하면 먹어봄으로 표시됩니다.`,
      fields: [
        options(
          "recommendation",
          "내 추천",
          ["추천", "보통", "비추천"],
          p?.recommendation,
        ),
        area("note", "나의 평가", p?.note),
      ],
      transform: (v) => ({
        ...v,
        recommendation: v.recommendation || null,
      }),
    });
  }
  function brewForm(bean: Bean) {
    const b = data.brews.find(
      (x) => x.bean_id === bean.id && x.user_id === data.user.id,
    );
    open({
      title: "내 머신 세팅",
      description: "분쇄도와 용량은 머신에 표시되는 설정 숫자입니다.",
      operation: "coffee_log_brew_setting",
      extra: { bean_id: bean.id },
      fields: [
        {
          ...number("grind", "분쇄도 설정", b?.grind),
          required: true,
          step: "any",
        },
        {
          ...number("dose", "용량 설정", b?.dose),
          required: true,
          step: "any",
        },
        area("note", "세팅 메모"),
      ],
    });
  }
  function wineForm(wine?: Wine) {
    open({
      title: wine ? "와인 정보 수정" : "셀러에 새로운 와인",
      description: "제품을 등록한 다음 구매 내역을 추가하면 재고에 반영됩니다.",
      operation: wine ? "wine_update" : "wine_create",
      extra: wine ? { id: wine.id, expected_version: wine.version } : {},
      fields: [
        txt("name", "한글 이름", wine?.name, true),
        txt("english_name", "영어 이름", wine?.english_name),
        txt("producer", "생산자", wine?.producer),
        options("type", "종류", wineTypes, wine?.type, true),
        txt("country", "나라", wine?.country),
        txt("region", "지역", wine?.region),
        txt("grapes", "품종", wine?.grapes),
        {
          name: "vintage_kind",
          label: "빈티지 구분",
          type: "select",
          required: true,
          value: wine?.vintage_kind ?? "unknown",
          options: [
            { value: "unknown", label: "아직 모름" },
            { value: "year", label: "연도 있음" },
            { value: "non_vintage", label: "NV (논 빈티지)" },
          ],
        },
        {
          ...number("vintage", "빈티지 연도", wine?.vintage),
          min: 1800,
          max: 2200,
        },
        { ...number("volume_ml", "병 용량 (ml)", wine?.volume_ml), min: 1 },
      ],
      transform: (v) => ({
        ...v,
        vintage: v.vintage_kind === "year" ? v.vintage : null,
      }),
    });
  }
  function receiveForm(wine: Wine) {
    open({
      title: "와인 입고",
      description: wine.name,
      operation: "wine_receive_stock",
      extra: { wine_id: wine.id },
      fields: [
        {
          ...number("quantity", "입고 수량 (병)", 1),
          required: true,
          min: 1,
          max: 1000,
        },
        number("unit_price", "병당 구매가 (원)"),
        {
          name: "purchased_on",
          label: "구매일",
          type: "date",
          required: true,
          value: today(),
        },
        txt("store", "구매처"),
      ],
    });
  }
  function priceForm(wine: Wine, purchase?: Purchase) {
    const current = purchase
      ? purchase.unit_price
      : (wine.reference_price ?? null);
    open({
      title: "구입가 수정",
      description: purchase
        ? `${wine.name} · ${dateLabel(purchase.purchased_on)} 입고 ${purchase.quantity}병`
        : `${wine.name} · 이관 기록의 참고 가격`,
      operation: "wine_update_price",
      extra: {
        wine_id: wine.id,
        expected_version: wine.version,
        ...(purchase ? { purchase_id: purchase.id } : {}),
      },
      fields: [
        { ...number("unit_price", "병당 구매가 (원)", current), min: 0 },
      ],
    });
  }
  function stockForm(wine: Wine) {
    open({
      title: "수량 수정",
      description: `${wine.name} · 기록상 ${wine.stock}병. 실제 병 수로 맞추며 차이만큼 조정 기록이 남습니다. 새로 산 병은 입고, 마신 병은 소비로 기록하세요.`,
      operation: "wine_adjust_stock",
      extra: { wine_id: wine.id, expected_stock: wine.stock },
      fields: [
        {
          ...number("quantity", "실제 보유 수량 (병)", wine.stock),
          required: true,
          min: 0,
          max: 1000,
        },
        txt("reason", "사유"),
        ...shelfField(wine, "줄였다면 뺀 셀러 층"),
      ],
      transform: shelfTransform,
    });
  }
  // 셀러에 든 와인을 소비·감소할 때 꺼낸 층을 고른다. 고를 필요가 없으면 미리 선택해 둔다
  // (자리 없는 병이 있으면 그 병, 한 층에만 있으면 그 층). 서버가 같은 규칙으로 다시 검사한다.
  function shelfField(wine: Wine, label: string): Field[] {
    const { shelves, unplaced } = winePlacement(wine, data.placements);
    if (!shelves.length) return [];
    return [
      {
        name: "shelf",
        label,
        type: "select",
        required: true,
        value: unplaced > 0 ? "none" : String(shelves[0].shelf),
        options: [
          ...(unplaced > 0
            ? [{ value: "none", label: `자리 없는 병 (${unplaced}병)` }]
            : []),
          ...shelves.map((p) => ({
            value: String(p.shelf),
            label: `${p.shelf}층 (${p.quantity}병)`,
          })),
        ],
        hint:
          shelves.length > 1 || unplaced > 0
            ? "꺼낸 병만큼 셀러 위치에서 빠집니다."
            : undefined,
      },
    ];
  }
  function shelfTransform(v: Record<string, unknown>) {
    const { shelf, ...rest } = v;
    return shelf && shelf !== "none" ? { ...rest, shelf: Number(shelf) } : rest;
  }
  function deleteForm(wine: Wine) {
    const events = data.events.filter((e) => e.wine_id === wine.id).length;
    const tastings = data.tastings.filter((t) => t.wine_id === wine.id).length;
    open({
      title: "와인 삭제",
      description: `잘못 등록한 와인을 지웁니다. 구매·재고 기록 ${events}건, 시음 기록 ${tastings}건${wine.has_photo ? ", 사진" : ""}이 함께 지워지며 되돌릴 수 없습니다. 더 이상 갖고 있지 않은 와인이면 보관하기를 쓰세요.`,
      operation: "wine_delete",
      submitLabel: "삭제하기",
      extra: { id: wine.id, expected_version: wine.version },
      fields: [
        txt("confirm_name", `확인을 위해 "${wine.name}" 입력`, "", true),
      ],
      transform: ({ confirm_name, ...rest }) => {
        if (String(confirm_name).trim() !== wine.name.trim())
          throw Error("와인 이름이 일치하지 않습니다.");
        return rest;
      },
    });
  }
  function tastingFields(): Field[] {
    return [
      {
        name: "tasted_on",
        label: "시음일",
        type: "date",
        required: true,
        value: today(),
      },
      { ...number("score", "점수 (0~100)"), max: 100 },
      {
        name: "repurchase",
        label: "재구매 의사",
        type: "select",
        options: [
          { value: "true", label: "다시 사고 싶어요" },
          { value: "false", label: "이번으로 충분해요" },
        ],
      },
      area("note", "시음 노트"),
    ];
  }
  function consumeForm(wine: Wine) {
    open({
      title: "오늘의 한 병",
      description: `${wine.name} · 현재 ${wine.stock}병`,
      operation: "wine_consume",
      extra: { wine_id: wine.id },
      fields: [
        {
          ...number("quantity", "소비 수량 (병)", 1),
          required: true,
          min: 1,
          max: wine.stock,
        },
        ...shelfField(wine, "꺼낸 위치"),
        ...tastingFields(),
      ],
      transform: (v) => {
        const { score, note, repurchase, tasted_on, ...rest } =
          shelfTransform(v);
        return {
          ...rest,
          occurred_on: tasted_on,
          ...(score !== null || note || repurchase
            ? {
                tasting: {
                  score,
                  note,
                  repurchase: repurchase === "" ? null : repurchase === "true",
                  tasted_on,
                },
              }
            : {}),
        };
      },
    });
  }
  function tastingForm(wine: Wine) {
    open({
      title: "시음 노트 남기기",
      description: "시음 기록만 추가하며 재고는 변경하지 않습니다.",
      operation: "wine_log_tasting",
      extra: { wine_id: wine.id },
      fields: tastingFields(),
      transform: (v) => ({
        ...v,
        repurchase: v.repurchase === "" ? null : v.repurchase === "true",
      }),
    });
  }
  function archiveForm(row: Wine, domain: "wine") {
    open({
      title: row.archived ? "보관 해제" : "목록에서 보관하기",
      description: row.name,
      operation: "archive_item",
      extra: {
        domain,
        id: row.id,
        expected_version: row.version,
        archived: !row.archived,
      },
      fields: [],
    });
  }
  function coffeeCard(bean: Bean) {
    const preferences = ownPrefs.filter((p) => p.bean_id === bean.id);
    const recommended = recommenders(bean.id);
    const option = mainPrice(bean);
    const brand = data.brands.find((b) => b.id === bean.brand_id);
    const status = beanStatus(bean.id, ownPrefs);
    return (
      <article className="coffee-row" key={bean.id}>
        {brand && (
          <Link
            className="coffee-brand-mark"
            href={href(`/coffee/brands?${coffeeQuery}#brand-${bean.brand_id}`)}
            aria-hidden
            tabIndex={-1}
          >
            <BrandMark brand={brand} tone={brandIndex(brand.id) % 4} small />
          </Link>
        )}
        <div className="coffee-identity">
          <Link
            className="brand-label"
            href={href(`/coffee/brands?${coffeeQuery}#brand-${bean.brand_id}`)}
          >
            {brandName(bean)}
          </Link>
          <div className="coffee-title">
            <Link href={href(`/coffee/beans/${bean.id}?${coffeeQuery}`)}>
              <h3>{bean.name}</h3>
            </Link>
            {bean.product_url && (
              <a
                className="icon-button coffee-product-link"
                href={bean.product_url}
                target="_blank"
                rel="noreferrer"
                aria-label={`${bean.name} 상품 페이지 열기`}
                title="상품 페이지"
              >
                <ExternalLink size={15} />
              </a>
            )}
          </div>
          <p className="coffee-flavor">{bean.flavor || "맛과 향 미입력"}</p>
          {bean.roast && <Tag>{bean.roast}</Tag>}
        </div>
        <div className="coffee-price">
          <span className="coffee-column-label">판매 가격</span>
          <strong>
            {money(option?.price)}
            {option?.price != null && option.weight_g != null && (
              <span className="coffee-price-unit">
                {" "}
                / {weightLabel(option.weight_g)}
              </span>
            )}
          </strong>
        </div>
        <div className="coffee-preferences">
          <span className="coffee-column-label">
            {person === "all"
              ? "사용자 평가"
              : person === data.user.id
                ? "내 평가"
                : `${memberName(person)}의 평가`}
          </span>
          {/* 모바일은 이 한 줄(경험·추천)만 남기고 추천 인원·메모·기록 버튼은 숨긴다. */}
          <div className="bean-tags coffee-pref-tags">
            <Tag tone={status === "먹어봄" ? "" : "plan"}>{status}</Tag>
            {preferences.map(
              (p) =>
                p.recommendation && (
                  <Tag
                    key={p.id}
                    tone={
                      p.recommendation === "추천"
                        ? "green"
                        : p.recommendation === "비추천"
                          ? "rose"
                          : ""
                    }
                  >
                    {person === "all"
                      ? `${memberName(p.user_id)} ${p.recommendation}`
                      : p.recommendation}
                  </Tag>
                ),
            )}
            <span
              className={`bean-recommend-count${recommended.length ? " on" : ""}`}
              title={
                recommended.length
                  ? `${recommended.map((p) => memberName(p.user_id)).join(", ")} 추천`
                  : "아직 추천한 사용자가 없어요."
              }
            >
              <Heart size={12} />
              추천 {recommended.length}명
            </span>
          </div>
          {preferences.map(
            (p) =>
              p.note && (
                <p className="coffee-flavor coffee-pref-note" key={p.id}>
                  {person === "all" && (
                    <small>{memberName(p.user_id)} · </small>
                  )}
                  {p.note}
                </p>
              ),
          )}
          <button
            className="coffee-text-button"
            onClick={() => preferenceForm(bean)}
            aria-label={`${bean.name} 내 평가`}
          >
            내 평가 기록
          </button>
        </div>
      </article>
    );
  }
  function empty(
    title: string,
    desc: string,
    action?: () => void,
    label = "등록하기",
  ) {
    return (
      <div className="empty-state">
        <div className="empty-icon">
          {path.startsWith("/wine") ? (
            <WineIcon size={30} />
          ) : (
            <Coffee size={30} />
          )}
        </div>
        <h3>{title}</h3>
        <p>{desc}</p>
        {action && (
          <button className="button primary" onClick={action}>
            <Plus size={16} />
            {label}
          </button>
        )}
      </div>
    );
  }
  function pageHeading(
    eyebrow: string,
    title: string,
    description: string,
    action?: () => void,
    label = "새 기록",
  ) {
    return (
      <div className="page-heading">
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h1>
            {title}
            <span className="heading-dot">.</span>
          </h1>
          <p>{description}</p>
        </div>
        {action && (
          <button className="button primary add-button" onClick={action}>
            <Plus size={18} />
            <span>{label}</span>
          </button>
        )}
      </div>
    );
  }
  function tabs(domain: "coffee" | "wine") {
    return (
      <div className="section-tabs">
        <Link
          className={path === `/${domain}` ? "selected" : ""}
          href={href(domain === "coffee" ? coffeeListUrl : `/${domain}`)}
        >
          {domain === "coffee" ? "원두 컬렉션" : "나의 셀러"}{" "}
          <span>
            {domain === "coffee"
              ? data.beans.length
              : data.wines.filter((w) => !w.archived).length}
          </span>
        </Link>
        <Link
          className={
            path.endsWith(domain === "coffee" ? "brands" : "glasses")
              ? "selected"
              : ""
          }
          href={href(
            domain === "coffee"
              ? `/coffee/brands?${coffeeQuery}`
              : "/wine/glasses",
          )}
        >
          {domain === "coffee" ? "브랜드 스토어" : "와인잔"}
        </Link>
        {domain === "wine" && (
          <Link
            className={path === "/wine/cellar" ? "selected" : ""}
            href={href("/wine/cellar")}
          >
            셀러 배치
          </Link>
        )}
        {domain === "wine" && (
          <Link
            className={path === "/wine/shares" ? "selected" : ""}
            href={href("/wine/shares")}
          >
            공유한 목록
          </Link>
        )}
      </div>
    );
  }
  function renderHome() {
    return <WorkspaceHome data={data} href={href} />;
  }
  function renderCoffee() {
    return (
      <>
        {pageHeading(
          "THE COFFEE COLLECTION",
          "커피",
          "먹어본 원두를 돌아보고 다음에 살 원두를 고릅니다.",
          () => beanForm(),
          "원두 등록",
        )}
        {tabs("coffee")}
        <div className="filter-toolbar">
          <label className="search-field">
            <Search size={18} />
            <input
              aria-label="원두 검색"
              placeholder="원두, 브랜드, 맛과 향 검색"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                updateFilter("q", e.target.value);
              }}
            />
          </label>
          <div className="filter-selects">
            <select
              aria-label="브랜드 필터"
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value);
                updateFilter("brand", e.target.value);
              }}
            >
              <option value="">모든 브랜드</option>
              {data.brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              aria-label="평가한 사용자"
              value={person}
              onChange={(e) => {
                setPerson(e.target.value);
                updateFilter("person", e.target.value);
              }}
            >
              <option value="all">사용자 전체</option>
              {data.members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.user_id === data.user.id ? "내 취향" : m.name}
                </option>
              ))}
            </select>
            <select
              aria-label="경험 필터"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                updateFilter("status", e.target.value);
              }}
            >
              <option value="">모든 경험</option>
              <option>구매예정</option>
              <option>먹어봄</option>
            </select>
          </div>
        </div>
        <div className="collection-controls">
          <div className="filter-chips">
            {RECOMMEND_CHIPS.map((chip) => (
              <button
                key={chip.value}
                className={recommend === chip.value ? "active" : ""}
                onClick={() => {
                  setRecommend(chip.value);
                  updateFilter("recommend", chip.value);
                }}
              >
                {(chip.value === "추천" || chip.value === RECOMMEND_ANY) && (
                  <Heart size={13} />
                )}
                {chip.label}
              </button>
            ))}
          </div>
          <div className="view-controls">
            <span>{beans.length}개</span>
            <select
              aria-label="원두 정렬"
              value={coffeeSort}
              onChange={(e) => {
                setCoffeeSort(e.target.value);
                updateFilter("sort", e.target.value);
              }}
            >
              <option value="name">이름순</option>
              <option value="brand">브랜드순</option>
              <option value="price-asc">판매 가격 낮은순</option>
              <option value="price-desc">판매 가격 높은순</option>
            </select>
            <button
              className="coffee-text-button"
              onClick={() => {
                setSearch("");
                setBrand("");
                setRecommend("");
                setStatus("");
                setPerson(data.user.id);
                setCoffeeSort("name");
                for (const key of [
                  "q",
                  "brand",
                  "recommend",
                  "status",
                  "person",
                  "sort",
                ])
                  updateFilter(key, "");
              }}
            >
              초기화
            </button>
          </div>
        </div>
        {beans.length ? (
          <div className="coffee-list">{beans.map(coffeeCard)}</div>
        ) : (
          empty(
            "원두를 찾지 못했어요",
            "검색어 또는 필터를 바꾸거나 새로운 원두를 기록해보세요.",
            () => beanForm(),
            "원두 등록",
          )
        )}
        <div className="collection-footnote">
          판매 가격은 용량별 옵션 중 가장 비싼 포장 기준입니다. 가격 미입력
          항목은 가격 정렬 시 마지막에 표시합니다. 내 평가를 기록하면 먹어봄,
          기록이 없으면 구매예정입니다.
        </div>
      </>
    );
  }
  function renderBrands() {
    return (
      <>
        {pageHeading(
          "OUR FAVORITE ROASTERS",
          "브랜드 스토어",
          "좋은 원두를 만나는 곳들을 모았어요.",
          () =>
            open({
              title: "브랜드 등록",
              operation: "coffee_create_brand",
              fields: [
                txt("name", "브랜드 이름", "", true),
                { name: "url", label: "스토어 링크", type: "url" },
                area("description", "소개"),
              ],
            }),
          "브랜드 등록",
        )}
        {tabs("coffee")}
        <div className="brand-grid">
          {data.brands.map((b, i) => (
            <article className="brand-card" key={b.id} id={`brand-${b.id}`}>
              <BrandMark brand={b} tone={i % 4} />
              <div>
                <Link href={href(`/coffee?brand=${b.id}`)}>
                  <h3>{b.name}</h3>
                </Link>
                <Link
                  className="coffee-text-button"
                  href={href(`/coffee?brand=${b.id}`)}
                  aria-label={`${b.name} 원두 보기`}
                >
                  원두 {data.beans.filter((x) => x.brand_id === b.id).length}
                  개 보기 <ArrowRight size={13} />
                </Link>
              </div>
              <div className="brand-card-actions">
                {b.url && (
                  <a
                    href={b.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${b.name} 스토어 열기`}
                  >
                    <ArrowUpRight size={20} />
                  </a>
                )}
                {editAllowed(b) && (
                  <BrandPhotoButton
                    brand={b}
                    onUpdated={reload}
                    onMessage={inform}
                    demo={demo}
                  />
                )}
                {editAllowed(b) && (
                  <button
                    className="icon-button"
                    aria-label={`${b.name} 수정`}
                    onClick={() =>
                      open({
                        title: "브랜드 수정",
                        operation: "coffee_update_brand",
                        extra: { id: b.id, expected_version: b.version },
                        fields: [
                          txt("name", "브랜드 이름", b.name, true),
                          {
                            name: "url",
                            label: "스토어 링크",
                            type: "url",
                            value: b.url,
                          },
                          area("description", "소개", b.description),
                        ],
                      })
                    }
                  >
                    <Pencil size={15} />
                  </button>
                )}
              </div>
              {b.description && (
                <p className="brand-description">{b.description}</p>
              )}
            </article>
          ))}
        </div>
      </>
    );
  }
  function renderBean(bean: Bean) {
    const p = myPref(bean);
    const option = mainPrice(bean);
    const brand = data.brands.find((b) => b.id === bean.brand_id);
    return (
      <>
        <Link className="back-link" href={href(coffeeListUrl)}>
          <ChevronLeft size={16} />
          원두 컬렉션
        </Link>
        <div className="detail-top coffee-detail">
          <div className="detail-copy">
            <div className="coffee-detail-brand">
              {brand && (
                <BrandMark
                  brand={brand}
                  tone={brandIndex(brand.id) % 4}
                  small
                />
              )}
              <Link
                className="eyebrow"
                href={href(`/coffee?brand=${bean.brand_id}`)}
              >
                {brandName(bean)} · 원두 보기 <ArrowRight size={13} />
              </Link>
            </div>
            <h1>{bean.name}</h1>
            <div className="bean-tags">
              {bean.roast && <Tag>{bean.roast}</Tag>}
              <Tag tone={p ? "" : "plan"}>
                {beanStatus(bean.id, p ? [p] : [])}
              </Tag>
              {p?.recommendation && <Tag tone="green">{p.recommendation}</Tag>}
            </div>
            <p>{bean.flavor || "이 원두의 맛과 향을 기록해보세요."}</p>
            {bean.prices.length ? (
              <table className="bean-price-table">
                <thead>
                  <tr>
                    <th>포장 중량</th>
                    <th>판매 가격</th>
                  </tr>
                </thead>
                <tbody>
                  {bean.prices.map((x, i) => (
                    <tr
                      key={i}
                      className={
                        bean.prices.length > 1 && x === option ? "main" : ""
                      }
                    >
                      <td>{weightLabel(x.weight_g)}</td>
                      <td>{money(x.price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <dl className="detail-facts">
                <div>
                  <dt>판매 가격</dt>
                  <dd>가격 미입력</dd>
                </div>
              </dl>
            )}
            <div className="button-row">
              <button
                className="button primary"
                onClick={() => preferenceForm(bean)}
              >
                <Heart size={16} />내 평가 남기기
              </button>
              {bean.product_url && (
                <a
                  className="button secondary"
                  href={bean.product_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  상품 보기 <ExternalLink size={14} />
                </a>
              )}
            </div>
            {editAllowed(bean) && (
              <div className="text-actions">
                <button onClick={() => beanForm(bean)}>
                  <Pencil size={13} />
                  정보 수정
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="detail-columns">
          <section className="panel">
            <div className="section-heading compact">
              <h2>사용자별 평가</h2>
              <Heart size={18} />
            </div>
            {data.preferences
              .filter((x) => x.bean_id === bean.id)
              .map((x) => (
                <div className="note-card" key={x.id}>
                  <div>
                    <strong>{memberName(x.user_id)}</strong>
                    {x.recommendation && (
                      <Tag tone="green">{x.recommendation}</Tag>
                    )}
                    {x.status && <Tag>{x.status}</Tag>}
                  </div>
                  <p>{x.note || "아직 메모가 없어요."}</p>
                </div>
              ))}
            {!data.preferences.some((x) => x.bean_id === bean.id) && (
              <p className="muted">첫 번째 평가를 남겨보세요.</p>
            )}
          </section>
          <section className="panel">
            <div className="section-heading compact">
              <h2>머신 세팅 기록</h2>
              <button className="text-button" onClick={() => brewForm(bean)}>
                <Plus size={15} />
                추가
              </button>
            </div>
            {data.brews
              .filter((x) => x.bean_id === bean.id)
              .map((x) => (
                <div className="brew-row" key={x.id}>
                  <div>
                    <strong>{memberName(x.user_id)}</strong>
                    <small>{x.note}</small>
                  </div>
                  <div className="brew-values">
                    <span>
                      <small>분쇄도</small>
                      {x.grind}
                    </span>
                    <span>
                      <small>용량</small>
                      {x.dose}
                    </span>
                  </div>
                </div>
              ))}
            {!data.brews.some((x) => x.bean_id === bean.id) && (
              <p className="muted">머신 설정 숫자를 기록해두세요.</p>
            )}
          </section>
        </div>
      </>
    );
  }
  function renderWine() {
    return (
      <>
        {pageHeading(
          "WINE CELLAR",
          "와인 셀러",
          "보유 와인, 구매 내역과 시음 기록을 관리합니다.",
          () => wineForm(),
          "와인 등록",
        )}
        {tabs("wine")}
        <WineCellar
          key={`${stockOnly}:${data.wines.length}`}
          data={data}
          initialQuery={{ ...initialQuery, stock: stockOnly ? "" : "all" }}
          href={href}
          demo={demo}
        />
      </>
    );
  }
  function renderWineShares() {
    return (
      <>
        {pageHeading(
          "WINE CELLAR",
          "공유한 목록",
          "로그인 없이 볼 수 있게 공유한 와인 목록과 받은 선택입니다.",
        )}
        {tabs("wine")}
        <WineShares data={data} demo={demo} href={href} />
      </>
    );
  }
  function renderWineCellarMap() {
    return (
      <>
        {pageHeading(
          "WINE CELLAR",
          "셀러 배치",
          "셀러 층마다 어떤 와인이 있는지 봅니다. 1층이 맨 아래이고 층마다 8병까지 들어갑니다.",
        )}
        {tabs("wine")}
        <WineCellarMap
          data={data}
          save={save}
          href={href}
          demo={demo}
          inform={inform}
          initialWine={initialQuery.wine ?? ""}
        />
      </>
    );
  }
  function renderWineDetail(wine: Wine) {
    const events = data.events.filter((e) => e.wine_id === wine.id);
    const facts = wineFacts(wine, data);
    const receiveOf = (p: Purchase) =>
      events.find((e) => e.purchase_id === p.id && e.kind === "receive");
    const reversedIds = new Set(events.map((e) => e.reverses_id));
    const purchaseEditable = (p: Purchase) => {
      const e = receiveOf(p);
      return !!e && editAllowed(e) && !reversedIds.has(e.id);
    };
    // 목록에 보이는 가격(최근 유효 입고가, 없으면 이관 참고 가격)을 고친다.
    const pricePurchase = data.purchases.find(
      (p) => p.id === facts.purchase_id,
    );
    const priceEditable = pricePurchase
      ? purchaseEditable(pricePurchase)
      : editAllowed(wine);
    return (
      <>
        <Link className="back-link" href={href("/wine")}>
          <ChevronLeft size={16} />
          와인 셀러
        </Link>
        <div className="wine-detail">
          <aside className="wine-detail-side">
            <WineDetailPhoto wine={wine} />
            {editAllowed(wine) && (
              <WinePhotoUpload wine={wine} onUpdated={reload} demo={demo} />
            )}
          </aside>
          <div className="wine-detail-main">
            <div className="detail-copy">
              <span className="eyebrow">
                CELLAR NO. {String(wine.display_id).padStart(3, "0")}
              </span>
              <h1>{wine.name}</h1>
              <p>{wine.english_name}</p>
              <div className="bean-tags">
                <Tag tone="rose">{wine.type}</Tag>
                <Tag>{vintageLabel(wine)}</Tag>
                {wine.country && <Tag>{wine.country}</Tag>}
              </div>
              <dl className="detail-facts">
                <div>
                  <dt>병당 구입가</dt>
                  <dd>
                    {facts.price === null ? "미입력" : money(facts.price)}
                  </dd>
                </div>
                <div>
                  <dt>최근 구입일</dt>
                  <dd>{facts.purchased_on || "미입력"}</dd>
                </div>
                <div>
                  <dt>현재 보유</dt>
                  <dd>{wine.stock}병</dd>
                </div>
                <div>
                  <dt>셀러 위치</dt>
                  <dd>
                    {winePlacement(wine, data.placements).placed > 0 ? (
                      <Link href={href(`/wine/cellar?wine=${wine.id}`)}>
                        {placementLabel(wine, data.placements)}
                      </Link>
                    ) : wine.stock > 0 ? (
                      "셀러에 없음"
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>품종</dt>
                  <dd>{wine.grapes || "미입력"}</dd>
                </div>
                <div>
                  <dt>지역</dt>
                  <dd>{wine.region || "미입력"}</dd>
                </div>
                <div>
                  <dt>생산자</dt>
                  <dd>{wine.producer || "미입력"}</dd>
                </div>
              </dl>
              <div className="button-row">
                <button
                  className="button primary"
                  disabled={wine.stock === 0}
                  onClick={() => consumeForm(wine)}
                >
                  <WineIcon size={16} />한 병 소비하기
                </button>
                <button
                  className="button secondary"
                  onClick={() => receiveForm(wine)}
                >
                  <Plus size={16} />
                  입고
                </button>
                <button
                  className="button secondary"
                  onClick={() => tastingForm(wine)}
                >
                  시음 기록
                </button>
              </div>
              <div className="text-actions">
                {!wine.archived && (
                  <button onClick={() => stockForm(wine)}>
                    <Pencil size={13} />
                    수량 수정
                  </button>
                )}
                {!wine.archived && wine.stock > 0 && (
                  <button
                    onClick={() =>
                      demo
                        ? inform(
                            "둘러보기 화면입니다. 로그인하면 기록을 저장할 수 있어요.",
                          )
                        : setPlacementFor(wine)
                    }
                  >
                    <Pencil size={13} />
                    위치 수정
                  </button>
                )}
                {priceEditable && (
                  <button onClick={() => priceForm(wine, pricePurchase)}>
                    <Pencil size={13} />
                    가격 수정
                  </button>
                )}
                {editAllowed(wine) && (
                  <>
                    <button onClick={() => wineForm(wine)}>
                      <Pencil size={13} />
                      정보 수정
                    </button>
                    <button onClick={() => archiveForm(wine, "wine")}>
                      <Archive size={13} />
                      {wine.archived ? "보관 해제" : "보관하기"}
                    </button>
                    <button onClick={() => deleteForm(wine)}>
                      <Trash2 size={13} />
                      삭제
                    </button>
                  </>
                )}
                <a
                  href={`https://www.vivino.com/search/wines?q=${encodeURIComponent(`${wine.english_name || wine.name} ${wine.vintage ?? ""}`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Vivino에서 찾기 <ExternalLink size={13} />
                </a>
              </div>
            </div>
            <div className="detail-columns">
              <section className="panel">
                <div className="section-heading compact">
                  <h2>구매와 소비의 기록</h2>
                  <span className="muted small">{events.length}개</span>
                </div>
                {events.map((event) => {
                  return (
                    <div className="event-row" key={event.id}>
                      <span
                        className={`event-icon ${event.delta < 0 ? "out" : ""}`}
                      >
                        {event.delta > 0 ? (
                          <Plus size={16} />
                        ) : (
                          <ArrowDownLeft size={16} />
                        )}
                      </span>
                      <div>
                        <strong>
                          {event.kind === "receive"
                            ? "입고"
                            : event.kind === "consume"
                              ? "소비"
                              : event.kind === "adjust"
                                ? "수량 조정"
                                : event.kind === "reverse"
                                  ? "취소"
                                  : "초기 재고"}
                        </strong>
                        <p>
                          {dateLabel(event.occurred_on)} ·{" "}
                          {memberName(event.created_by)}
                        </p>
                        {event.reason && <small>{event.reason}</small>}
                      </div>
                      <b>
                        {event.delta > 0 ? "+" : ""}
                        {event.delta}병
                      </b>
                      {editAllowed(event) &&
                        !["reverse", "opening_balance"].includes(event.kind) &&
                        !data.events.some(
                          (e) => e.reverses_id === event.id,
                        ) && (
                          <button
                            className="icon-button"
                            aria-label="이 기록 취소"
                            onClick={() =>
                              open({
                                title: "기록 취소",
                                description:
                                  "원본 이력은 보존하고 반대 방향의 재고 기록을 남깁니다.",
                                operation: "wine_reverse_event",
                                extra: { event_id: event.id },
                                fields: [txt("reason", "취소 사유", "", true)],
                              })
                            }
                          >
                            <Undo2 size={14} />
                          </button>
                        )}
                    </div>
                  );
                })}
                {!events.length && (
                  <p className="muted">입고하면 재고가 기록됩니다.</p>
                )}
                {data.purchases.some((p) => p.wine_id === wine.id) && (
                  <div className="purchase-history">
                    <h3>구매 내역</h3>
                    {data.purchases
                      .filter((p) => p.wine_id === wine.id)
                      .map((p) => (
                        <div key={p.id}>
                          <span>
                            {dateLabel(p.purchased_on)} · {p.quantity}병
                            {receiveOf(p) &&
                              reversedIds.has(receiveOf(p)!.id) &&
                              " · 취소됨"}
                          </span>
                          <strong>
                            {money(p.unit_price)} / 병
                            {purchaseEditable(p) && (
                              <button
                                className="icon-button"
                                aria-label="이 입고의 가격 수정"
                                onClick={() => priceForm(wine, p)}
                              >
                                <Pencil size={12} />
                              </button>
                            )}
                          </strong>
                        </div>
                      ))}
                  </div>
                )}
              </section>
              <section className="panel">
                <div className="section-heading compact">
                  <h2>사용자별 시음 노트</h2>
                  <button
                    className="text-button"
                    onClick={() => tastingForm(wine)}
                  >
                    <Plus size={15} />
                    추가
                  </button>
                </div>
                {data.tastings
                  .filter((t) => t.wine_id === wine.id)
                  .map((t) => (
                    <div className="note-card" key={t.id}>
                      <div>
                        <strong>{memberName(t.user_id)}</strong>
                        {t.score !== null && <Tag>{t.score} / 100</Tag>}
                        {t.repurchase !== null && (
                          <Tag tone={t.repurchase ? "green" : ""}>
                            {t.repurchase ? "재구매 희망" : "재구매 안 함"}
                          </Tag>
                        )}
                      </div>
                      <p>{t.note || "평점만 남긴 시음이에요."}</p>
                      <time>{dateLabel(t.tasted_on)}</time>
                    </div>
                  ))}
                {!data.tastings.some((t) => t.wine_id === wine.id) && (
                  <div className="quiet-empty">
                    <BookOpen size={25} />
                    <p>첫 모금의 인상을 남겨보세요.</p>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      </>
    );
  }
  function renderGlasses() {
    const add = () =>
      open({
        title: "와인잔 등록",
        operation: "wine_save_glass",
        fields: [
          txt("name", "잔 이름", "", true),
          txt("brand", "브랜드"),
          options("type", "잔 종류", glassTypes, undefined, true),
          area("note", "메모"),
        ],
      });
    return (
      <>
        {pageHeading(
          "THE FINISHING TOUCH",
          "와인잔",
          "와인의 순간을 더 좋게 만드는 작은 차이.",
          add,
          "와인잔 등록",
        )}
        {tabs("wine")}
        {data.glasses.length ? (
          <div className="brand-grid">
            {data.glasses.map((g) => (
              <article className="glass-card panel" key={g.id}>
                <GlassWater size={50} strokeWidth={1} />
                <span className="brand-label">{g.brand}</span>
                <h3>{g.name}</h3>
                <Tag>{g.type}</Tag>
                <p>{g.note}</p>
                {editAllowed(g) && (
                  <button
                    className="text-button"
                    onClick={() =>
                      open({
                        title: "와인잔 수정",
                        operation: "wine_save_glass",
                        extra: { id: g.id, expected_version: g.version },
                        fields: [
                          txt("name", "잔 이름", g.name, true),
                          txt("brand", "브랜드", g.brand),
                          options("type", "잔 종류", glassTypes, g.type, true),
                          area("note", "메모", g.note),
                        ],
                      })
                    }
                  >
                    수정 <Pencil size={13} />
                  </button>
                )}
              </article>
            ))}
          </div>
        ) : (
          empty(
            "와인잔도 함께 기록해요",
            "AI가 보유 중인 잔을 참고해 와인과 어울리는 잔을 제안할 수 있어요.",
            add,
            "와인잔 등록",
          )
        )}
      </>
    );
  }
  function renderSettings() {
    return (
      <>
        {pageHeading(
          "MAKE YOURSELF AT HOME",
          "설정",
          "계정, 구성원, 도구와 AI 연결을 관리합니다.",
        )}
        <div className="settings-grid">
          <section className="panel">
            <div className="section-heading compact">
              <h2>
                <Users size={19} /> 함께하는 가족
              </h2>
              {data.user.role === "owner" && (
                <button
                  className="text-button"
                  onClick={() =>
                    open({
                      title: "가족 초대",
                      description:
                        "허용한 이메일의 Google 계정으로 로그인할 수 있어요. 초대 메일은 발송하지 않습니다.",
                      operation: "family_invite",
                      fields: [
                        {
                          name: "email",
                          label: "가족 이메일",
                          type: "email",
                          required: true,
                        },
                      ],
                      extra: { role: "member" },
                    })
                  }
                >
                  <Plus size={15} />
                  초대
                </button>
              )}
            </div>
            {data.members
              .filter((m) => m.active)
              .map((m) => (
                <div className="member-row" key={m.user_id}>
                  <span className="avatar">{m.name[0]}</span>
                  <div>
                    <strong>
                      {m.name}
                      {m.user_id === data.user.id ? " (나)" : ""}
                    </strong>
                    <p>{m.role === "owner" ? "관리자" : "구성원"}</p>
                  </div>
                  {data.user.role === "owner" && m.role !== "owner" && (
                    <button
                      className="text-button danger"
                      onClick={() =>
                        open({
                          title: "가족 접근 해제",
                          description: `${m.name}님의 로그인과 AI 접근을 차단합니다. 기존 기록은 보존합니다.`,
                          operation: "family_remove",
                          extra: { user_id: m.user_id },
                          fields: [],
                        })
                      }
                    >
                      접근 해제
                    </button>
                  )}
                </div>
              ))}
            {data.invites
              .filter((i) => i.active)
              .map((i) => (
                <div className="invite-row" key={i.id}>
                  <span>
                    {i.email}
                    <small>로그인 허용 이메일</small>
                  </span>
                  <button
                    className="icon-button"
                    aria-label={`${i.email} 초대 취소`}
                    onClick={() =>
                      open({
                        title: "초대 취소",
                        description:
                          "이미 가입한 가족은 위의 접근 해제를 사용해주세요.",
                        operation: "family_cancel_invite",
                        extra: { id: i.id },
                        fields: [],
                      })
                    }
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
          </section>
        </div>
        <ConnectionSettings demo={demo} />
        <ShortcutTokens demo={demo} />
        {!demo && (
          <button
            className="button secondary settings-signout"
            onClick={async () => {
              const response = await fetch("/api/auth/sign-out", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: "{}",
              });
              if (response.ok) window.location.assign("/login");
              else inform("로그아웃하지 못했습니다. 다시 시도해주세요.");
            }}
          >
            <LogOut size={16} />
            로그아웃
          </button>
        )}
      </>
    );
  }
  const selectedBean = path.startsWith("/coffee/beans/")
    ? data.beans.find((b) => b.id === path.split("/")[3])
    : undefined;
  const selectedWine =
    path.startsWith("/wine/") &&
    !path.endsWith("glasses") &&
    path !== "/wine/shares" &&
    path !== "/wine/cellar"
      ? data.wines.find((w) => w.id === path.split("/")[2])
      : undefined;
  let content: React.ReactNode;
  if (path === "/") content = renderHome();
  else if (path === "/coffee") content = renderCoffee();
  else if (path === "/coffee/brands") content = renderBrands();
  else if (selectedBean) content = renderBean(selectedBean);
  else if (path === "/wine") content = renderWine();
  else if (path === "/wine/glasses") content = renderGlasses();
  else if (path === "/wine/shares") content = renderWineShares();
  else if (path === "/wine/cellar") content = renderWineCellarMap();
  else if (selectedWine) content = renderWineDetail(selectedWine);
  else if (path === "/hobby")
    content = (
      <MenuHub
        eyebrow="MONO / HOBBY"
        title="취미"
        description="커피 원두, 와인 셀러, 베이킹 레시피, 집밥 요리, 냉장고, 명품, 시계를 한곳에서 엽니다."
        items={hobbyMenus}
        href={href}
      />
    );
  else if (path === "/hobby/baking")
    content = <BakingRecipeList initialQuery={initialQuery} href={href} />;
  else if (path === "/hobby/fridge")
    content = <FridgeBoard demo={demo} href={href} />;
  else if (path === "/hobby/luxury") content = <LuxuryLedger demo={demo} />;
  else if (path === "/hobby/fridge/view")
    content = (
      <FridgeScreen
        demo={demo}
        href={href}
        fromClock={initialQuery.from === "clock"}
      />
    );
  else if (path === "/hobby/clock")
    content = (
      <MenuHub
        eyebrow="MONO / HOBBY / CLOCK"
        title="시계"
        description="iPad를 켜두고 보는 큰 시계와 지금 날씨. 글꼴과 색은 설정에서 바꿉니다."
        items={clockMenus}
        href={href}
      />
    );
  else if (path === "/hobby/clock/view")
    content = <ClockScreen demo={demo} href={href} />;
  else if (path === "/hobby/clock/settings")
    content = <ClockSettingsPage demo={demo} href={href} />;
  else if (path === "/hobby/meals")
    content = (
      <MealList
        initialQuery={initialQuery}
        demo={demo}
        userId={data.user.id}
        isOwner={data.user.role === "owner"}
      />
    );
  else if (path.startsWith("/hobby/baking/")) {
    const recipe = findBakingRecipe(path.split("/")[3]);
    content = recipe ? (
      <BakingRecipeView key={recipe.id} recipe={recipe} href={href} />
    ) : null;
  } else if (path === "/baby")
    content = (
      <MenuHub
        eyebrow="MONO / KKOMI"
        title="꼬미"
        description="꼬미를 만나기까지의 기록을 모읍니다."
        items={kkomiMenus}
        href={href}
      />
    );
  else if (path === "/baby/pregnancy")
    content = (
      <PregnancyLog
        demo={demo}
        userId={data.user.id}
        initialQuery={initialQuery}
      />
    );
  else if (path === "/assets") content = <AssetHub href={href} />;
  else if (path === "/assets/status" || path === "/assets/trend")
    content = (
      <AssetStatus
        initialQuery={initialQuery}
        view={path === "/assets/trend" ? "trend" : "status"}
        demo={demo}
        href={href}
      />
    );
  else if (path === "/assets/records")
    content = (
      <AssetRecords initialQuery={initialQuery} demo={demo} href={href} />
    );
  else if (path === "/assets/strategy")
    content = (
      <AssetPlans initialQuery={initialQuery} demo={demo} href={href} />
    );
  else if (path === "/cash/old") content = <CashOld demo={demo} />;
  else if (path === "/cash")
    content = <CashDashboard initialQuery={initialQuery} demo={demo} />;
  else if (path === "/etc/html")
    content = <HtmlPageList href={href} demo={demo} />;
  else if (path.startsWith("/etc/html/")) {
    const id = path.split("/")[3] ?? "";
    const page = findHtmlPage(id);
    content = page ? (
      <HtmlPageView page={page} href={href} demo={demo} />
    ) : isHtmlUploadId(id) ? (
      <UploadedHtmlView key={id} id={id} href={href} demo={demo} />
    ) : null;
  } else if (path === "/settings") content = renderSettings();
  else
    content = empty(
      "기록을 찾을 수 없어요",
      "목록에서 다른 기록을 선택해주세요.",
    );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href={href("/")}>
          <span className="brand-mark">M</span>
          <div>
            MONO<small>PERSONAL WORKSPACE</small>
          </div>
        </Link>
        <div className="sidebar-family">
          <span className="family-house">
            <Home size={16} />
          </span>
          <div>
            <strong>Workspace</strong>
            <small>PERSONAL WORKSPACE</small>
          </div>
          <span className="family-dot" />
        </div>
        <span className="nav-caption">MY SPACE</span>
        <nav aria-label="PC 주 메뉴">
          {nav.map((n) => (
            <Link
              key={n.href}
              className={active === n.href ? "active" : ""}
              href={href(n.href)}
            >
              <n.icon size={19} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span>
              Your space,
              <br />
              your way.
            </span>
            <small>필요한 것을 하나의 공간에.</small>
          </div>
          <div className="profile">
            <span className="avatar">{data.user.name[0]}</span>
            <div>
              <strong>{data.user.name}</strong>
              <small>
                {demo
                  ? "둘러보기"
                  : data.user.role === "owner"
                    ? "관리자"
                    : "구성원"}
              </small>
            </div>
            {!demo && (
              <button
                className="icon-button"
                aria-label="로그아웃"
                onClick={async () => {
                  await fetch("/api/auth/sign-out", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: "{}",
                  });
                  window.location.assign("/login");
                }}
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <div className="main-wrap">
        <header className="topbar">
          <div className="breadcrumb">
            <span>MONO</span>
            {active !== "/" && (
              <>
                <span>/</span>
                <strong>{nav.find((n) => n.href === active)?.label}</strong>
              </>
            )}
          </div>
          <Link className="mobile-brand" href={href("/")}>
            <span className="brand-mark">M</span>
            <strong>MONO</strong>
          </Link>
          <div className="topbar-actions">
            <span className="private-indicator">
              <span />
              PRIVATE
            </span>
            <button
              className="icon-button"
              aria-label="새로고침"
              onClick={reload}
            >
              <RefreshCw size={17} className={refreshing ? "spin" : ""} />
            </button>
            <span className="avatar small-avatar">{data.user.name[0]}</span>
          </div>
        </header>
        {demo && (
          <div className="demo-banner">
            문서의 초기 원두 목록으로 둘러보는 화면입니다.{" "}
            <Link href="/login">
              로그인 <ArrowRight size={13} />
            </Link>
          </div>
        )}
        <main className="main-content" id="main-content">
          {content}
          <footer className="page-footer">
            <span>MONO</span>
            <span>Built for your everyday.</span>
          </footer>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="모바일 주 메뉴">
        {nav.map((n) => (
          <Link
            className={active === n.href ? "active" : ""}
            key={n.href}
            href={href(n.href)}
          >
            <n.icon size={21} />
            <span>{n.label}</span>
            {active === n.href && <i />}
          </Link>
        ))}
      </nav>
      {form && (
        <RecordForm spec={form} onClose={() => setForm(null)} onSave={save} />
      )}
      {placementFor && (
        <PlacementEditor
          wine={
            data.wines.find((w) => w.id === placementFor.id) ?? placementFor
          }
          data={data}
          save={save}
          onClose={() => setPlacementFor(null)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
    </div>
  );
}
