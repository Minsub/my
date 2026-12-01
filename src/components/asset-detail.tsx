"use client";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import {
  assetChangeRate,
  assetChangeText,
  assetChangeTone,
  assetMoney,
  assetPct,
  assetSignedMoney,
  assetSignedPct,
  periodLabel,
  type AssetAxis,
  type AssetPeriod,
} from "@/lib/assets";
import type { AssetItemRow } from "@/server/assets";
export type AssetDetailTarget = {
  at: string;
  axis: AssetAxis;
  bucket: string;
  label: string;
  // 있으면 이 기간(직전 기간)의 원본 항목과 나란히 비교한다. 추이 화면의 항목별 증감이 쓴다.
  compareAt?: string;
};
// 그래프나 표의 한 묶음을 눌렀을 때 그 안의 원본 종목을 오른쪽에서 밀어 보여준다.
export function AssetDetail({
  target,
  owner,
  period,
  demo,
  demoItems,
  hide = false,
  onClose,
}: {
  target: AssetDetailTarget;
  owner: string;
  period: AssetPeriod;
  demo?: boolean;
  demoItems?: (t: AssetDetailTarget) => AssetItemRow[];
  // 금액 가리기. 금액 자리에 묶음 안 비중을 적고, 수량·수익금은 빼고 수익률만 남긴다.
  hide?: boolean;
  onClose: () => void;
}) {
  const [items, setItems] = useState<AssetItemRow[] | null>(null);
  const [before, setBefore] = useState<AssetItemRow[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    async function fetchItems(at: string) {
      if (demo) return demoItems?.({ ...target, at }) ?? [];
      const q = new URLSearchParams({
        view: "items",
        owner,
        period,
        axis: target.axis,
        at,
        bucket: target.bucket,
      });
      const r = await fetch(`/api/assets?${q}`, { cache: "no-store" });
      const body = await r.json();
      if (!r.ok) throw Error(body.error?.message ?? "불러오지 못했습니다.");
      return body.items as AssetItemRow[];
    }
    async function load() {
      try {
        const [now, was] = await Promise.all([
          fetchItems(target.at),
          target.compareAt ? fetchItems(target.compareAt) : null,
        ]);
        if (!live) return;
        setItems(now);
        setBefore(was);
      } catch (e) {
        if (live) setError((e as Error).message);
      }
    }
    load();
    return () => {
      live = false;
    };
  }, [target, owner, period, demo, demoItems]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const total = (items ?? []).reduce((n, i) => n + i.amount, 0);
  const compare = Boolean(target.compareAt);
  const [layout, setLayout] = useState<CompareLayout>(readCompareLayout);
  const chooseLayout = (next: CompareLayout) => {
    setLayout(next);
    try {
      window.localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      // 저장소를 못 쓰는 창에서도 지금 서랍의 보기는 바뀐다.
    }
  };
  return (
    <div className="asset-drawer-backdrop" onClick={onClose}>
      <aside
        className={`asset-drawer${!compare ? "" : layout === "split" ? " asset-drawer-split" : " asset-drawer-wide"}`}
        role="dialog"
        aria-label={`${target.label} 상세`}
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="eyebrow">
              {target.compareAt
                ? `${periodLabel(target.compareAt)} → ${periodLabel(target.at)}`
                : periodLabel(target.at)}
            </span>
            <h2>{target.label}</h2>
            {items && !compare && (
              <p className="muted small">
                {items.length}개 항목{!hide && ` · ${assetMoney(total)}`}
              </p>
            )}
          </div>
          <button className="icon-button" aria-label="닫기" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        {error ? (
          <p className="asset-note">{error}</p>
        ) : !items || (compare && !before) ? (
          <p className="muted">불러오는 중입니다…</p>
        ) : compare && before ? (
          <AssetItemCompare
            now={items}
            before={before}
            at={target.at}
            compareAt={target.compareAt!}
            hide={hide}
            layout={layout}
            onLayout={chooseLayout}
          />
        ) : !items.length ? (
          <p className="muted">이 기간에 담긴 항목이 없습니다.</p>
        ) : (
          <ul className="asset-item-list">
            {items.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <small>{itemMeta(item)}</small>
                </div>
                {hide ? (
                  <div className="asset-item-figures">
                    <strong>
                      {assetPct(total > 0 ? item.amount / total : null)}
                    </strong>
                    {item.profit !== null && item.profit_rate !== null && (
                      <em className={item.profit >= 0 ? "up" : "down"}>
                        {item.profit_rate >= 0 ? "+" : ""}
                        {(item.profit_rate * 100).toFixed(2)}%
                      </em>
                    )}
                  </div>
                ) : (
                  <div className="asset-item-figures">
                    <strong>{assetMoney(item.amount)}</strong>
                    <small>
                      {assetPct(total > 0 ? item.amount / total : null)}
                      {item.quantity !== null &&
                        ` · ${item.quantity.toLocaleString("ko-KR")}주`}
                    </small>
                    {item.profit !== null && (
                      <em className={item.profit >= 0 ? "up" : "down"}>
                        {assetSignedMoney(item.profit)}
                        {item.profit_rate !== null &&
                          ` (${(item.profit_rate * 100).toFixed(2)}%)`}
                      </em>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

// 비교 서랍의 보기. 목록은 한 줄에 증감을, 좌우는 직전 기간(왼쪽)과 고른 기간(오른쪽)을 나란히 둔다.
// 고른 보기는 이 브라우저에 기억한다.
type CompareLayout = "list" | "split";
const LAYOUT_KEY = "mono.assets.compare-layout";
function readCompareLayout(): CompareLayout {
  try {
    return typeof window !== "undefined" &&
      window.localStorage.getItem(LAYOUT_KEY) === "split"
      ? "split"
      : "list";
  } catch {
    return "list";
  }
}

// 서랍의 비교는 원 단위까지 적는다. 다른 화면의 증감은 만·억으로 줄여 적는다.
const exactChange = (n: number) =>
  `${n > 0 ? "+" : n < 0 ? "-" : "±"}${assetMoney(Math.abs(n))}`;
const qtyText = (n: number) =>
  `${n.toLocaleString("ko-KR", { maximumFractionDigits: 4 })}주`;
const signedQty = (n: number) => `${n > 0 ? "+" : "-"}${qtyText(Math.abs(n))}`;
const unitPrice = (n: number) => assetMoney(Math.round(n));
const itemMeta = (
  item: Pick<AssetItemRow, "broker" | "owner_name" | "group_name">,
) =>
  [item.broker, item.owner_name, item.group_name].filter(Boolean).join(" · ");

// 두 기간의 원본 항목을 구성원·증권사·이름이 같은 것끼리 짝짓는다.
// 한 기록 안에 같은 이름이 여러 줄이면 금액·수량을 더해 한 줄로 본다(한 줄이라도 수량이 없으면 수량 없음).
type Side = { amount: number; quantity: number | null };
type Status = "new" | "gone" | "up" | "down" | "same";
// 수량이 있는 항목(주식 등)만 증감을 수량과 가격으로 나눈다. 예적금처럼 수량이 없으면 null이다.
// 수량 변화분은 늘거나 준 수량을 직전 주당 가격으로 계산하고, 가격 변화분은 지금 수량에 주당 가격 차이를 곱한다.
// 둘을 더하면 정확히 증감액이다.
type Move =
  | { kind: "price"; qty: number; p0: number; p1: number; priceRate: number }
  | {
      kind: "qty";
      q0: number;
      q1: number;
      p0: number;
      p1: number;
      priceRate: number;
      qtyEffect: number;
      priceEffect: number;
    };
type Pair = {
  key: string;
  name: string;
  meta: string;
  before: Side | null;
  now: Side | null;
  change: number;
  rate: number | null;
  status: Status;
  move: Move | null;
};
const STATUS_LABEL: Record<Status, string> = {
  new: "새로 생김",
  gone: "없어짐",
  up: "늘어남",
  down: "줄어듦",
  same: "그대로",
};
const STATUS_ORDER: Status[] = ["new", "gone", "up", "down", "same"];
const MOVE_LABEL = { price: "가격만 변동", qty: "수량 변동" } as const;

function moveOf(before: Side | null, now: Side | null): Move | null {
  const q0 = before?.quantity;
  const q1 = now?.quantity;
  if (!before || !now || !q0 || !q1 || q0 <= 0 || q1 <= 0) return null;
  const p0 = before.amount / q0;
  const p1 = now.amount / q1;
  const priceRate = (p1 - p0) / p0;
  if (q0 === q1)
    return before.amount === now.amount
      ? null
      : { kind: "price", qty: q1, p0, p1, priceRate };
  const qtyEffect = (q1 - q0) * p0;
  return {
    kind: "qty",
    q0,
    q1,
    p0,
    p1,
    priceRate,
    qtyEffect,
    priceEffect: now.amount - before.amount - qtyEffect,
  };
}

function pairItems(now: AssetItemRow[], before: AssetItemRow[]) {
  const map = new Map<
    string,
    { name: string; meta: string; before: Side | null; now: Side | null }
  >();
  const add = (item: AssetItemRow, side: "before" | "now") => {
    const key = `${item.owner_id}\u0000${item.broker}\u0000${item.name}`;
    const entry = map.get(key) ?? {
      name: item.name,
      meta: itemMeta(item),
      before: null,
      now: null,
    };
    const was = entry[side];
    entry[side] = {
      amount: (was?.amount ?? 0) + item.amount,
      quantity: !was
        ? item.quantity
        : was.quantity === null || item.quantity === null
          ? null
          : was.quantity + item.quantity,
    };
    if (side === "now") entry.meta = itemMeta(item);
    map.set(key, entry);
  };
  before.forEach((i) => add(i, "before"));
  now.forEach((i) => add(i, "now"));
  return [...map].map(([key, e]): Pair => {
    const a = e.now?.amount ?? 0;
    const b = e.before?.amount ?? 0;
    const change = a - b;
    const status: Status = !e.before
      ? "new"
      : !e.now
        ? "gone"
        : change > 0
          ? "up"
          : change < 0
            ? "down"
            : "same";
    return {
      key,
      ...e,
      change,
      rate: e.before && e.now ? assetChangeRate(a, b) : null,
      status,
      move: moveOf(e.before, e.now),
    };
  });
}

// 직전 기간과 고른 기간의 원본 항목을 나란히 놓고 무엇이 생기고·없어지고·바뀌었는지 본다.
// 바뀐 것은 증감 크기순, 그대로인 것은 아래에 접어 둔다. 목록·좌우 보기 모두 같은 순서다.
function AssetItemCompare({
  now,
  before,
  at,
  compareAt,
  hide,
  layout,
  onLayout,
}: {
  now: AssetItemRow[];
  before: AssetItemRow[];
  at: string;
  compareAt: string;
  hide: boolean;
  layout: CompareLayout;
  onLayout: (layout: CompareLayout) => void;
}) {
  const [showSame, setShowSame] = useState(false);
  const pairs = useMemo(() => pairItems(now, before), [now, before]);
  const totalNow = now.reduce((n, i) => n + i.amount, 0);
  const totalBefore = before.reduce((n, i) => n + i.amount, 0);
  const net = totalNow - totalBefore;
  const changed = pairs
    .filter((p) => p.status !== "same")
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const same = pairs
    .filter((p) => p.status === "same")
    .sort((a, b) => (b.now?.amount ?? 0) - (a.now?.amount ?? 0));
  const counts = STATUS_ORDER.map(
    (s) => [s, pairs.filter((p) => p.status === s).length] as const,
  ).filter(([, n]) => n > 0);
  // 새 기록을 남기지 않은 구성원은 직전 기록을 이어 쓴다. 그 구성원의 항목은 "그대로"로 나온다.
  const carried = [
    ...new Map(
      now
        .filter((i) =>
          before.some((b) => b.owner_id === i.owner_id && b.as_of === i.as_of),
        )
        .map((i) => [i.owner_id, i]),
    ).values(),
  ];
  const labels = { before: periodLabel(compareAt), now: periodLabel(at) };
  const totals = { before: totalBefore, now: totalNow };
  if (!pairs.length)
    return <p className="muted">두 기간 모두 담긴 항목이 없습니다.</p>;
  const rows = (list: Pair[]) =>
    layout === "split" ? (
      <div className="asset-split" role="list">
        {list.map((p) => (
          <SplitPair
            key={p.key}
            pair={p}
            hide={hide}
            labels={labels}
            totals={totals}
          />
        ))}
      </div>
    ) : (
      <ul className="asset-item-list asset-compare-list">
        {list.map((p) => (
          <ComparePair
            key={p.key}
            pair={p}
            hide={hide}
            labels={labels}
            totals={totals}
          />
        ))}
      </ul>
    );
  return (
    <>
      <div className="asset-compare-sum">
        <div>
          <span>{labels.before}</span>
          <b>{hide ? `${before.length}개` : assetMoney(totalBefore)}</b>
        </div>
        <div>
          <span>{labels.now}</span>
          <b>{hide ? `${now.length}개` : assetMoney(totalNow)}</b>
        </div>
        <div>
          <span>증감</span>
          <b className={assetChangeTone(net)}>
            {hide
              ? assetChangeText(
                  net,
                  assetChangeRate(totalNow, totalBefore),
                  true,
                )
              : exactChange(net)}
          </b>
          {!hide && (
            <small className={assetChangeTone(net)}>
              {assetSignedPct(assetChangeRate(totalNow, totalBefore))}
            </small>
          )}
        </div>
      </div>
      <div className="asset-compare-bar">
        <p className="asset-compare-counts">
          {counts.map(([s, n]) => (
            <span key={s} className={`asset-compare-badge ${s}`}>
              {STATUS_LABEL[s]} {n}
            </span>
          ))}
        </p>
        <div
          className="asset-chips asset-compare-layout"
          role="group"
          aria-label="비교 보기"
        >
          {(
            [
              ["list", "목록"],
              ["split", "좌우 비교"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              className={layout === key ? "selected" : ""}
              aria-pressed={layout === key}
              onClick={() => onLayout(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {carried.length > 0 && (
        <p className="asset-compare-note">
          {labels.now}에 새 기록이 없어 직전 기록을 그대로 쓴 구성원:{" "}
          {carried.map((i) => `${i.owner_name}(${i.as_of} 기록)`).join(", ")}
        </p>
      )}
      {layout === "split" && (
        <div className="asset-split-head" aria-hidden>
          <span>
            {labels.before}
            <small>직전</small>
          </span>
          <span>
            {labels.now}
            <small>고른 기간</small>
          </span>
        </div>
      )}
      {changed.length > 0 ? (
        rows(changed)
      ) : (
        <p className="muted small">바뀐 항목이 없습니다.</p>
      )}
      {same.length > 0 && (
        <>
          <button
            className="asset-compare-toggle"
            onClick={() => setShowSame((v) => !v)}
            aria-expanded={showSame}
          >
            그대로인 항목 {same.length}개 {showSame ? "접기" : "보기"}
          </button>
          {showSame && rows(same)}
        </>
      )}
    </>
  );
}

type PairProps = {
  pair: Pair;
  hide: boolean;
  labels: { before: string; now: string };
  totals: { before: number; now: number };
};
// 금액을 가리면 묶음 안 비중으로 적는다.
const figure = (s: Side | null, of: number, hide: boolean) =>
  !s
    ? "없음"
    : hide
      ? assetPct(of > 0 ? s.amount / of : null)
      : assetMoney(s.amount);

function StatusBadges({ pair: p }: { pair: Pair }) {
  return (
    <>
      <span className={`asset-compare-badge ${p.status}`}>
        {STATUS_LABEL[p.status]}
      </span>
      {p.move && (
        <span className={`asset-compare-kind ${p.move.kind}`}>
          {MOVE_LABEL[p.move.kind]}
        </span>
      )}
    </>
  );
}
function ChangeFigure({ pair: p, hide }: { pair: Pair; hide: boolean }) {
  return (
    <>
      <strong className={assetChangeTone(p.change)}>
        {p.status === "same"
          ? "변동 없음"
          : hide
            ? assetChangeText(p.change, p.rate, true)
            : exactChange(p.change)}
      </strong>
      {!hide && p.rate !== null && p.status !== "same" && (
        <em className={assetChangeTone(p.change)}>{assetSignedPct(p.rate)}</em>
      )}
    </>
  );
}
// 수량 있는 항목의 증감 풀이. 가격만 바뀌었으면 주당 가격 변화를, 수량이 바뀌었으면
// 수량 변화와 증감을 수량 변화분·가격 변화분으로 나눠 적는다. 금액을 가리면 비율만 남긴다.
function MoveDetail({ move: m, hide }: { move: Move; hide: boolean }) {
  if (m.kind === "price")
    return (
      <span className="asset-compare-move">
        {hide ? (
          <>
            수량 그대로 · 주당 가격{" "}
            <b className={assetChangeTone(m.priceRate)}>
              {assetSignedPct(m.priceRate)}
            </b>
          </>
        ) : (
          <>
            수량 그대로 {qtyText(m.qty)} · 주당 {unitPrice(m.p0)} →{" "}
            {unitPrice(m.p1)}{" "}
            <b className={assetChangeTone(m.priceRate)}>
              {assetSignedPct(m.priceRate)}
            </b>
          </>
        )}
      </span>
    );
  const dq = m.q1 - m.q0;
  return (
    <span className="asset-compare-move">
      {hide ? (
        <>
          수량 {dq > 0 ? "늘어남" : "줄어듦"} · 주당 가격{" "}
          <b className={assetChangeTone(m.priceRate)}>
            {assetSignedPct(m.priceRate)}
          </b>
        </>
      ) : (
        <>
          수량 {qtyText(m.q0)} → {qtyText(m.q1)}{" "}
          <b className={assetChangeTone(dq)}>{signedQty(dq)}</b>
          <span className="asset-compare-effects">
            <span>
              수량 변화분{" "}
              <b className={assetChangeTone(m.qtyEffect)}>
                {exactChange(Math.round(m.qtyEffect))}
              </b>
            </span>
            <span>
              가격 변화분{" "}
              <b className={assetChangeTone(m.priceEffect)}>
                {exactChange(Math.round(m.priceEffect))}
              </b>
            </span>
          </span>
        </>
      )}
    </span>
  );
}

function ComparePair({ pair: p, hide, labels, totals }: PairProps) {
  return (
    <li className={`asset-compare-row is-${p.status}`}>
      <div>
        <strong>
          {p.name}
          <StatusBadges pair={p} />
        </strong>
        <small>{p.meta}</small>
        {p.move && <MoveDetail move={p.move} hide={hide} />}
      </div>
      <div className="asset-item-figures">
        <ChangeFigure pair={p} hide={hide} />
        <dl className="asset-compare-amounts">
          <dt>{labels.before}</dt>
          <dd className={p.before ? "" : "none"}>
            {figure(p.before, totals.before, hide)}
          </dd>
          <dt>{labels.now}</dt>
          <dd className={p.now ? "" : "none"}>
            {figure(p.now, totals.now, hide)}
          </dd>
        </dl>
      </div>
    </li>
  );
}

// 좌우 보기의 한 항목. 이름·증감 줄 아래에 직전(왼쪽)·고른 기간(오른쪽) 칸을 둔다.
// 좁은 화면에서도 두 칸이 반씩 나눠 쓰도록 수량·주당 가격은 금액 아래 줄로 내린다.
function SplitPair({ pair: p, hide, labels, totals }: PairProps) {
  const m = p.move;
  const cell = (side: "before" | "now") => {
    const s = p[side];
    const label = labels[side];
    if (!s)
      return (
        <div className={`asset-split-cell ${side} empty`}>
          <span className="asset-split-period">{label}</span>
          <b>없음</b>
        </div>
      );
    const price = s.quantity && s.quantity > 0 ? s.amount / s.quantity : null;
    const changedQty = m?.kind === "qty" && side === "now";
    const changedPrice = m && side === "now";
    return (
      <div className={`asset-split-cell ${side}`}>
        <span className="asset-split-period">{label}</span>
        <b
          className={
            side === "now" && p.status !== "new"
              ? assetChangeTone(p.change)
              : ""
          }
        >
          {figure(s, totals[side], hide)}
        </b>
        {!hide && s.quantity !== null && (
          <small className={changedQty ? assetChangeTone(m.q1 - m.q0) : ""}>
            {qtyText(s.quantity)}
          </small>
        )}
        {!hide && price !== null && (
          <small className={changedPrice ? assetChangeTone(m.priceRate) : ""}>
            주당 {unitPrice(price)}
          </small>
        )}
      </div>
    );
  };
  return (
    <div className={`asset-split-row is-${p.status}`} role="listitem">
      <div className="asset-split-title">
        <div>
          <strong>
            {p.name}
            <StatusBadges pair={p} />
          </strong>
          <small>{p.meta}</small>
        </div>
        <div className="asset-item-figures">
          <ChangeFigure pair={p} hide={hide} />
        </div>
      </div>
      {cell("before")}
      {cell("now")}
      {m && (
        <div className="asset-split-foot">
          <MoveDetail move={m} hide={hide} />
        </div>
      )}
    </div>
  );
}
