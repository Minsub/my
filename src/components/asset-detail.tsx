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
  return (
    <div className="asset-drawer-backdrop" onClick={onClose}>
      <aside
        className={`asset-drawer${compare ? " asset-drawer-wide" : ""}`}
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

// 서랍의 비교는 원 단위까지 적는다. 다른 화면의 증감은 만·억으로 줄여 적는다.
const exactChange = (n: number) =>
  `${n > 0 ? "+" : n < 0 ? "-" : "±"}${assetMoney(Math.abs(n))}`;
const itemMeta = (
  item: Pick<AssetItemRow, "broker" | "owner_name" | "group_name">,
) =>
  [item.broker, item.owner_name, item.group_name].filter(Boolean).join(" · ");

// 두 기간의 원본 항목을 구성원·증권사·이름이 같은 것끼리 짝짓는다.
// 한 기록 안에 같은 이름이 여러 줄이면 금액·수량을 더해 한 줄로 본다.
type Side = { amount: number; quantity: number | null };
type Status = "new" | "gone" | "up" | "down" | "same";
type Pair = {
  key: string;
  name: string;
  meta: string;
  before: Side | null;
  now: Side | null;
  change: number;
  rate: number | null;
  status: Status;
};
const STATUS_LABEL: Record<Status, string> = {
  new: "새로 생김",
  gone: "없어짐",
  up: "늘어남",
  down: "줄어듦",
  same: "그대로",
};
const STATUS_ORDER: Status[] = ["new", "gone", "up", "down", "same"];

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
      quantity:
        was?.quantity == null && item.quantity == null
          ? null
          : (was?.quantity ?? 0) + (item.quantity ?? 0),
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
    };
  });
}

// 직전 기간과 고른 기간의 원본 항목을 나란히 놓고 무엇이 생기고·없어지고·바뀌었는지 본다.
// 바뀐 것은 증감 크기순, 그대로인 것은 아래에 접어 둔다.
function AssetItemCompare({
  now,
  before,
  at,
  compareAt,
  hide,
}: {
  now: AssetItemRow[];
  before: AssetItemRow[];
  at: string;
  compareAt: string;
  hide: boolean;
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
  const nowLabel = periodLabel(at);
  const beforeLabel = periodLabel(compareAt);
  if (!pairs.length)
    return <p className="muted">두 기간 모두 담긴 항목이 없습니다.</p>;
  return (
    <>
      <div className="asset-compare-sum">
        <div>
          <span>{beforeLabel}</span>
          <b>{hide ? `${before.length}개` : assetMoney(totalBefore)}</b>
        </div>
        <div>
          <span>{nowLabel}</span>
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
      <p className="asset-compare-counts">
        {counts.map(([s, n]) => (
          <span key={s} className={`asset-compare-badge ${s}`}>
            {STATUS_LABEL[s]} {n}
          </span>
        ))}
      </p>
      {carried.length > 0 && (
        <p className="asset-compare-note">
          {nowLabel}에 새 기록이 없어 직전 기록을 그대로 쓴 구성원:{" "}
          {carried.map((i) => `${i.owner_name}(${i.as_of} 기록)`).join(", ")}
        </p>
      )}
      <ul className="asset-item-list asset-compare-list">
        {changed.map((p) => (
          <ComparePair
            key={p.key}
            pair={p}
            hide={hide}
            beforeLabel={beforeLabel}
            nowLabel={nowLabel}
            totalBefore={totalBefore}
            totalNow={totalNow}
          />
        ))}
      </ul>
      {!changed.length && <p className="muted small">바뀐 항목이 없습니다.</p>}
      {same.length > 0 && (
        <>
          <button
            className="asset-compare-toggle"
            onClick={() => setShowSame((v) => !v)}
            aria-expanded={showSame}
          >
            그대로인 항목 {same.length}개 {showSame ? "접기" : "보기"}
          </button>
          {showSame && (
            <ul className="asset-item-list asset-compare-list">
              {same.map((p) => (
                <ComparePair
                  key={p.key}
                  pair={p}
                  hide={hide}
                  beforeLabel={beforeLabel}
                  nowLabel={nowLabel}
                  totalBefore={totalBefore}
                  totalNow={totalNow}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

function ComparePair({
  pair: p,
  hide,
  beforeLabel,
  nowLabel,
  totalBefore,
  totalNow,
}: {
  pair: Pair;
  hide: boolean;
  beforeLabel: string;
  nowLabel: string;
  totalBefore: number;
  totalNow: number;
}) {
  const qty = (s: Side | null) =>
    s?.quantity == null ? "—" : `${s.quantity.toLocaleString("ko-KR")}주`;
  const qtyChanged =
    p.before?.quantity != null &&
    p.now?.quantity != null &&
    p.before.quantity !== p.now.quantity;
  // 금액을 가리면 묶음 안 비중으로 적는다.
  const figure = (s: Side | null, of: number) =>
    !s
      ? "없음"
      : hide
        ? assetPct(of > 0 ? s.amount / of : null)
        : assetMoney(s.amount);
  return (
    <li className={`asset-compare-row is-${p.status}`}>
      <div>
        <strong>
          {p.name}
          <span className={`asset-compare-badge ${p.status}`}>
            {STATUS_LABEL[p.status]}
          </span>
        </strong>
        <small>{p.meta}</small>
        {qtyChanged && !hide && (
          <small className="asset-compare-qty">
            수량 {qty(p.before)} → {qty(p.now)}
          </small>
        )}
      </div>
      <div className="asset-item-figures">
        <strong className={assetChangeTone(p.change)}>
          {p.status === "same"
            ? "변동 없음"
            : hide
              ? assetChangeText(p.change, p.rate, true)
              : exactChange(p.change)}
        </strong>
        {!hide && p.rate !== null && p.status !== "same" && (
          <em className={assetChangeTone(p.change)}>
            {assetSignedPct(p.rate)}
          </em>
        )}
        <dl className="asset-compare-amounts">
          <dt>{beforeLabel}</dt>
          <dd className={p.before ? "" : "none"}>
            {figure(p.before, totalBefore)}
          </dd>
          <dt>{nowLabel}</dt>
          <dd className={p.now ? "" : "none"}>{figure(p.now, totalNow)}</dd>
        </dl>
      </div>
    </li>
  );
}
