"use client";
/* eslint-disable @next/next/no-img-element -- 인증된 앱 라우트의 WebP와 고른 파일 미리보기를 그대로 보여준다. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Gem, ImagePlus, PiggyBank, Plus, X } from "lucide-react";
import {
  LUXURY_KIND_MAX,
  LUXURY_MEMO_MAX,
  LUXURY_NAME_MAX,
  LUXURY_YEARLY_DEPOSIT,
  luxuryDepositLabel,
  luxuryKindSuggestions,
  luxuryLedger,
  luxuryPhotoUrl,
  luxurySummary,
  luxuryWon,
  parseLuxuryAmount,
  type LuxuryDeposit,
  type LuxuryItem,
  type LuxuryState,
} from "@/lib/luxury";
import { demoLuxury } from "@/lib/demo-luxury";
import { today } from "@/lib/format";
import type { Operation } from "@/lib/contracts";
import { photoBase64 } from "./wine-photo-upload";

// 취미 > 명품. 해마다 정액을 적립(이월)하고 그 돈으로 산 귀금속·가방을 기록한다.
// 남은 돈 = 적립 합계 - 산 가격 합계. 현재가(시세)는 사람이 계속 고쳐 적고, 비워두면 산 가격으로 본다.
// 목록은 /api/luxury, 저장은 공통 /api/commands(luxury_*), 사진은 /api/luxury/{id}/photo. 데모는 저장하지 않는다.
const DEMO_TEXT = "둘러보기 화면입니다. 로그인하면 기록할 수 있어요.";
const dateLabel = (d: string) => d.replaceAll("-", ".");
const signedWon = (n: number) =>
  (n > 0 ? "+" : n < 0 ? "−" : "") + luxuryWon(Math.abs(n));
// 남은 돈은 부호 없이, 모자라면 −를 붙인다.
const balanceWon = (n: number) => (n < 0 ? "−" : "") + luxuryWon(Math.abs(n));
const amountText = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : new Intl.NumberFormat("ko-KR").format(n);

async function command(operation: Operation, input: Record<string, unknown>) {
  const r = await fetch("/api/commands", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ operation, input }),
  });
  const body = await r.json();
  if (!r.ok) throw Error(body.error?.message ?? "저장하지 못했습니다.");
  return body.data as Record<string, unknown>;
}
async function uploadPhoto(item: LuxuryItem, file: File) {
  const image_base64 = await photoBase64(file);
  const r = await fetch(`/api/luxury/${item.id}/photo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expected_version: item.version, image_base64 }),
  });
  const body = await r.json();
  if (!r.ok) throw Error(body.error?.message ?? "사진을 올리지 못했습니다.");
}

function Sheet({
  eyebrow,
  title,
  busy,
  onClose,
  children,
}: {
  eyebrow: string;
  title: string;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="record-dialog lx-sheet"
      aria-labelledby="lx-sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="lx-sheet-body">
        <div className="dialog-heading">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h2 id="lx-sheet-title">{title}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="닫기"
            disabled={busy}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function Photo({ item, src }: { item?: LuxuryItem; src?: string | null }) {
  const url = src ?? (item?.has_photo ? luxuryPhotoUrl(item) : null);
  return url ? (
    <img className="lx-photo-img" src={url} alt="" loading="lazy" />
  ) : (
    <Gem className="lx-photo-empty" size={28} aria-hidden />
  );
}

// 지울 때 한 번 더 누르게 하는 버튼. 지우면 되돌릴 수 없다.
function DeleteButton({
  busy,
  onDelete,
}: {
  busy: boolean;
  onDelete: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <span className="lx-confirm">
      <span>지우면 되돌릴 수 없어요.</span>
      <button
        type="button"
        className="button lx-danger"
        disabled={busy}
        onClick={onDelete}
      >
        지우기
      </button>
    </span>
  ) : (
    <button
      type="button"
      className="button secondary lx-delete"
      disabled={busy}
      onClick={() => setConfirm(true)}
    >
      지우기
    </button>
  );
}

function ItemSheet({
  item,
  kinds,
  balance,
  demo,
  onClose,
  onSaved,
}: {
  item: LuxuryItem | null;
  kinds: string[];
  balance: number;
  demo: boolean;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const key = useRef(crypto.randomUUID());
  const [boughtOn, setBoughtOn] = useState(item?.bought_on ?? today());
  const [name, setName] = useState(item?.name ?? "");
  const [kind, setKind] = useState(item?.kind ?? "");
  const [price, setPrice] = useState(amountText(item?.price));
  const [current, setCurrent] = useState(amountText(item?.current_price));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 고른 파일 미리보기. 다른 파일을 고르거나 닫으면 주소를 놓아준다.
  const preview = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const priceValue = parseLuxuryAmount(price);
  const currentValue = current.trim() ? parseLuxuryAmount(current) : null;
  const currentInvalid = current.trim() !== "" && currentValue === null;
  // 이 기록을 저장한 뒤의 남은 돈. 고칠 때는 원래 가격을 되돌려 놓고 계산한다.
  const after =
    priceValue === null ? null : balance + (item?.price ?? 0) - priceValue;
  const chips = [...new Set([...kinds, ...luxuryKindSuggestions])].slice(0, 10);
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(boughtOn) &&
    name.trim() !== "" &&
    kind.trim() !== "" &&
    priceValue !== null &&
    !currentInvalid;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    if (demo) return setError(DEMO_TEXT);
    setBusy(true);
    setError("");
    const input = {
      idempotency_key: key.current,
      bought_on: boughtOn,
      name: name.trim(),
      kind: kind.trim(),
      price: priceValue,
      current_price: currentValue,
    };
    let saved: LuxuryItem;
    try {
      saved = (await (item
        ? command("luxury_item_update", {
            ...input,
            id: item.id,
            expected_version: item.version,
          })
        : command("luxury_item_create", input))) as unknown as LuxuryItem;
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      return;
    }
    key.current = crypto.randomUUID();
    // 기록은 이미 저장됐다. 사진만 실패하면 알려주고 닫는다(다시 열어 사진만 올리면 된다).
    let text = item
      ? `${saved.name}을(를) 고쳤어요.`
      : `${saved.name}을(를) 기록했어요.`;
    if (file)
      try {
        await uploadPhoto(saved, file);
      } catch (err) {
        text = `${saved.name}은(는) 저장했지만 사진을 올리지 못했어요. ${(err as Error).message}`;
      }
    setBusy(false);
    onSaved(text);
  }
  async function remove() {
    if (!item) return;
    if (demo) return setError(DEMO_TEXT);
    setBusy(true);
    setError("");
    try {
      await command("luxury_item_delete", {
        idempotency_key: key.current,
        id: item.id,
        expected_version: item.version,
      });
      onSaved(`${item.name}을(를) 지웠어요.`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet
      eyebrow={item ? "LUXURY / EDIT" : "LUXURY / NEW"}
      title={item ? item.name : "구매 기록"}
      busy={busy}
      onClose={onClose}
    >
      <form className="lx-form" onSubmit={submit}>
        <div className="lx-form-top">
          <label className="lx-photo-pick">
            <span className="lx-photo">
              <Photo item={item ?? undefined} src={preview} />
            </span>
            <span className="lx-photo-label">
              <ImagePlus size={14} />
              {preview || item?.has_photo ? "사진 바꾸기" : "사진 고르기"}
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <div className="lx-form-head">
            <label className="field">
              <span>이름</span>
              <input
                value={name}
                maxLength={LUXURY_NAME_MAX}
                required
                autoFocus={!item}
                placeholder="예: 18K 진주 귀걸이"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="field">
              <span>산 날짜</span>
              <input
                type="date"
                value={boughtOn}
                required
                max={today()}
                onChange={(e) => setBoughtOn(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="form-fields">
          <div className="field field-wide">
            <span>타입</span>
            <input
              value={kind}
              maxLength={LUXURY_KIND_MAX}
              required
              placeholder="귀걸이, 목걸이, 가방…"
              onChange={(e) => setKind(e.target.value)}
              aria-label="타입"
            />
            <span className="lx-kind-chips">
              {chips.map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={kind.trim() === k}
                  onClick={() => setKind(k)}
                >
                  {k}
                </button>
              ))}
            </span>
          </div>
          <label className="field">
            <span>산 가격 (원)</span>
            <input
              inputMode="numeric"
              value={price}
              required
              placeholder="예: 1,450,000 또는 145만"
              onChange={(e) => setPrice(e.target.value)}
            />
            <small>
              {price.trim() === ""
                ? "적립금에서 이만큼 빠집니다."
                : priceValue === null
                  ? "0원 이상 숫자로 적어주세요."
                  : luxuryWon(priceValue)}
            </small>
          </label>
          <label className="field">
            <span>
              지금 시세 (원) <em>선택</em>
            </span>
            <input
              inputMode="numeric"
              value={current}
              placeholder="비우면 산 가격으로 봐요"
              onChange={(e) => setCurrent(e.target.value)}
            />
            <small>
              {currentInvalid
                ? "0원 이상 숫자로 적어주세요."
                : currentValue !== null
                  ? `${luxuryWon(currentValue)}${
                      item?.current_price_on &&
                      item.current_price === currentValue
                        ? ` · ${dateLabel(item.current_price_on)} 기준`
                        : " · 저장하면 오늘 기준"
                    }`
                  : "시세가 바뀔 때마다 고쳐 적어요."}
            </small>
          </label>
        </div>
        {after !== null && (
          <p className={`lx-after${after < 0 ? " negative" : ""}`}>
            저장하면 남은 돈 <strong>{balanceWon(after)}</strong>
            {after < 0 && <span> · 적립금보다 많이 썼어요</span>}
          </p>
        )}
        {error && <p className="error-box">{error}</p>}
        <div className="dialog-footer">
          {item && <DeleteButton busy={busy} onDelete={remove} />}
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            취소
          </button>
          <button className="button primary" disabled={!valid || busy}>
            {busy ? "저장하는 중…" : "저장"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function DepositSheet({
  deposit,
  balance,
  demo,
  onClose,
  onSaved,
}: {
  deposit: LuxuryDeposit | null;
  balance: number;
  demo: boolean;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const key = useRef(crypto.randomUUID());
  // 적립 표의 음수 금액이 차감이다. 화면에서는 적립/차감을 고르고 금액은 양수로 적는다.
  const yearMemo = `${today().slice(0, 4)}년 적립`;
  const [minus, setMinus] = useState((deposit?.amount ?? 1) < 0);
  const [on, setOn] = useState(deposit?.deposited_on ?? today());
  const [amount, setAmount] = useState(
    amountText(Math.abs(deposit?.amount ?? LUXURY_YEARLY_DEPOSIT)),
  );
  const [memo, setMemo] = useState(deposit?.memo ?? yearMemo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const parsed = parseLuxuryAmount(amount);
  const value =
    parsed === null || parsed === 0 ? null : minus ? -parsed : parsed;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(on) && value !== null;
  const after =
    value === null ? null : balance - (deposit?.amount ?? 0) + value;
  const word = minus ? "차감" : "적립";
  // 새로 적을 때 기본 메모("2026년 적립")·기본 금액(500만원)은 차감으로 바꾸면 비우고, 적립으로 돌아오면 되살린다.
  const pick = (next: boolean) => {
    setMinus(next);
    if (deposit) return;
    if (next && memo === yearMemo) setMemo("");
    if (!next && memo === "") setMemo(yearMemo);
    const yearly = amountText(LUXURY_YEARLY_DEPOSIT);
    if (next && amount === yearly) setAmount("");
    if (!next && amount === "") setAmount(yearly);
  };

  async function run(
    operation: Operation,
    input: Record<string, unknown>,
    text: string,
  ) {
    if (demo) return setError(DEMO_TEXT);
    setBusy(true);
    setError("");
    try {
      await command(operation, { idempotency_key: key.current, ...input });
      onSaved(text);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    const input = { deposited_on: on, amount: value, memo: memo.trim() };
    if (deposit)
      run(
        "luxury_deposit_update",
        { ...input, id: deposit.id, expected_version: deposit.version },
        `${word} 기록을 고쳤어요.`,
      );
    else
      run(
        "luxury_deposit_create",
        input,
        `${luxuryWon(Math.abs(value!))} ${word}했어요.`,
      );
  };

  return (
    <Sheet
      eyebrow={deposit ? "LUXURY / DEPOSIT EDIT" : "LUXURY / DEPOSIT"}
      title={deposit ? `${word} 고치기` : `${word}`}
      busy={busy}
      onClose={onClose}
    >
      <form className="lx-form" onSubmit={submit}>
        <div className="lx-sign" role="radiogroup" aria-label="적립 또는 차감">
          <button
            type="button"
            role="radio"
            aria-checked={!minus}
            onClick={() => pick(false)}
          >
            적립 <small>+ 더하기</small>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={minus}
            className="minus"
            onClick={() => pick(true)}
          >
            차감 <small>− 빼기</small>
          </button>
        </div>
        <p className="lx-hint">
          {minus
            ? "적립금에서 따로 빼야 할 돈을 적습니다. 물건을 산 것은 구매 기록으로 적어주세요."
            : "해마다 정한 금액을 직접 적립합니다. 쓰지 않은 돈은 다음 해로 이어집니다."}
        </p>
        <div className="form-fields">
          <label className="field">
            <span>{word}한 날</span>
            <input
              type="date"
              value={on}
              required
              onChange={(e) => setOn(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{word} 금액 (원)</span>
            <input
              inputMode="numeric"
              value={amount}
              required
              onChange={(e) => setAmount(e.target.value)}
            />
            <small>
              {value !== null
                ? signedWon(value)
                : "1원 이상 숫자로 적어주세요."}
            </small>
          </label>
          <label className="field field-wide">
            <span>
              메모 <em>선택</em>
            </span>
            <input
              value={memo}
              maxLength={LUXURY_MEMO_MAX}
              placeholder={minus ? "예: 수선비로 꺼내 씀" : "예: 2027년 적립"}
              onChange={(e) => setMemo(e.target.value)}
            />
          </label>
        </div>
        {after !== null && (
          <p className={`lx-after${after < 0 ? " negative" : ""}`}>
            저장하면 남은 돈 <strong>{balanceWon(after)}</strong>
          </p>
        )}
        {error && <p className="error-box">{error}</p>}
        <div className="dialog-footer">
          {deposit && (
            <DeleteButton
              busy={busy}
              onDelete={() =>
                run(
                  "luxury_deposit_delete",
                  { id: deposit.id, expected_version: deposit.version },
                  `${luxuryDepositLabel(deposit)} 기록을 지웠어요.`,
                )
              }
            />
          )}
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            취소
          </button>
          <button className="button primary" disabled={!valid || busy}>
            {busy ? "저장하는 중…" : "저장"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function PriceChange({ item }: { item: LuxuryItem }) {
  if (item.current_price === null)
    return <span className="lx-muted">시세 미기록</span>;
  const diff = item.current_price - item.price;
  const pct = item.price ? (diff / item.price) * 100 : null;
  return (
    <span className={diff > 0 ? "lx-up" : diff < 0 ? "lx-down" : "lx-muted"}>
      {luxuryWon(item.current_price)}
      {diff !== 0 &&
        pct !== null &&
        ` (${diff > 0 ? "+" : ""}${pct.toFixed(1)}%)`}
    </span>
  );
}

export function LuxuryLedger({ demo = false }: { demo?: boolean }) {
  const [state, setState] = useState<LuxuryState | null>(
    demo ? demoLuxury() : null,
  );
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [kindFilter, setKindFilter] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<LuxuryItem | "new" | null>(
    null,
  );
  const [editingDeposit, setEditingDeposit] = useState<
    LuxuryDeposit | "new" | null
  >(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (demo) return;
    let live = true;
    fetch("/api/luxury", { cache: "no-store" })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw Error(body.error?.message ?? "불러오지 못했습니다.");
        if (live) {
          setState(body as LuxuryState);
          setError("");
        }
      })
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [demo, revision]);

  const summary = useMemo(() => (state ? luxurySummary(state) : null), [state]);
  const ledger = useMemo(() => (state ? luxuryLedger(state) : []), [state]);
  const kinds = useMemo(() => {
    const count = new Map<string, number>();
    for (const i of state?.items ?? [])
      count.set(i.kind, (count.get(i.kind) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [state]);
  const items = (state?.items ?? []).filter(
    (i) => !kindFilter || i.kind === kindFilter,
  );

  const saved = (text: string) => {
    setEditingItem(null);
    setEditingDeposit(null);
    setRevision((r) => r + 1);
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 4000);
  };

  return (
    <div className="lx-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">MONO / HOBBY / LUXURY</span>
          <h1>
            명품<span className="heading-dot">.</span>
          </h1>
          <p>
            해마다 {luxuryWon(LUXURY_YEARLY_DEPOSIT)}씩 적립하고 이월하는 돈으로
            산 귀금속·가방을 기록합니다.
          </p>
        </div>
        <div className="lx-actions">
          <button
            className="button secondary"
            onClick={() => setEditingDeposit("new")}
          >
            <PiggyBank size={16} /> 적립·차감
          </button>
          <button
            className="button primary"
            onClick={() => setEditingItem("new")}
          >
            <Plus size={16} /> 구매 기록
          </button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}
      {!state && !error && <p className="lx-empty">불러오는 중…</p>}

      {state && summary && (
        <>
          <section className="lx-summary" aria-label="적립금 요약">
            <div
              className={`lx-balance${summary.balance < 0 ? " negative" : ""}`}
            >
              <span>남은 돈</span>
              <strong>{balanceWon(summary.balance)}</strong>
              <small>
                적립 {luxuryWon(summary.deposited)}
                {summary.deducted > 0 &&
                  ` − 차감 ${luxuryWon(summary.deducted)}`}{" "}
                − 구매 {luxuryWon(summary.spent)}
              </small>
            </div>
            <div className="lx-stat">
              <span>산 물건</span>
              <strong>{state.items.length}개</strong>
              <small>산 가격 합계 {luxuryWon(summary.spent)}</small>
            </div>
            <div className="lx-stat">
              <span>지금 시세 합계</span>
              <strong>{luxuryWon(summary.value)}</strong>
              <small
                className={
                  summary.gain > 0 ? "lx-up" : summary.gain < 0 ? "lx-down" : ""
                }
              >
                산 가격보다 {signedWon(summary.gain)}
              </small>
            </div>
          </section>

          <section className="lx-section" aria-labelledby="lx-items-title">
            <div className="lx-section-head">
              <h2 id="lx-items-title">산 물건</h2>
              {kinds.length > 1 && (
                <div className="lx-chips" role="group" aria-label="타입">
                  <button
                    aria-pressed={!kindFilter}
                    onClick={() => setKindFilter(null)}
                  >
                    전체 <small>{state.items.length}</small>
                  </button>
                  {kinds.map(([k, n]) => (
                    <button
                      key={k}
                      aria-pressed={kindFilter === k}
                      onClick={() => setKindFilter(kindFilter === k ? null : k)}
                    >
                      {k} <small>{n}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {state.items.length === 0 ? (
              <div className="lx-empty">
                <strong>아직 기록한 물건이 없어요</strong>
                <p>
                  먼저 올해 적립금을 넣고, 물건을 사면 구매 기록에 날짜·가격·
                  사진을 적어두세요.
                </p>
              </div>
            ) : (
              <div className="lx-grid">
                {items.map((i) => (
                  <button
                    key={i.id}
                    className="lx-card"
                    onClick={() => setEditingItem(i)}
                  >
                    <span className="lx-photo">
                      <Photo item={i} />
                    </span>
                    <span className="lx-card-text">
                      <span className="lx-kind">{i.kind}</span>
                      <strong>{i.name}</strong>
                      <small>{dateLabel(i.bought_on)}</small>
                      <span className="lx-prices">
                        <span>
                          <em>산 가격</em>
                          {luxuryWon(i.price)}
                        </span>
                        <span>
                          <em>
                            지금 시세
                            {i.current_price_on &&
                              ` · ${dateLabel(i.current_price_on).slice(2)}`}
                          </em>
                          <PriceChange item={i} />
                        </span>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="lx-section" aria-labelledby="lx-ledger-title">
            <div className="lx-section-head">
              <h2 id="lx-ledger-title">적립·사용 내역</h2>
            </div>
            {ledger.length === 0 ? (
              <p className="lx-empty">
                적립하거나 물건을 기록하면 여기에 쌓여요.
              </p>
            ) : (
              <ol className="lx-ledger">
                {ledger.map((r) => (
                  <li
                    key={`${r.type}-${r.type === "deposit" ? r.deposit.id : r.item.id}`}
                  >
                    <button
                      onClick={() =>
                        r.type === "deposit"
                          ? setEditingDeposit(r.deposit)
                          : setEditingItem(r.item)
                      }
                    >
                      <span className="lx-ledger-date">
                        {dateLabel(r.date)}
                      </span>
                      <span
                        className={`lx-ledger-type ${r.type === "deposit" && r.amount < 0 ? "deduct" : r.type}`}
                      >
                        {r.type === "deposit"
                          ? luxuryDepositLabel(r.deposit)
                          : "구매"}
                      </span>
                      <span className="lx-ledger-label">
                        {r.type === "deposit"
                          ? r.deposit.memo || luxuryDepositLabel(r.deposit)
                          : `${r.item.name} · ${r.item.kind}`}
                      </span>
                      <span
                        className={`lx-ledger-amount ${r.amount >= 0 ? "plus" : "minus"}`}
                      >
                        {signedWon(r.amount)}
                      </span>
                      <span
                        className={`lx-ledger-balance${r.balance < 0 ? " negative" : ""}`}
                      >
                        {balanceWon(r.balance)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      )}

      {editingItem && summary && (
        <ItemSheet
          item={editingItem === "new" ? null : editingItem}
          kinds={kinds.map(([k]) => k)}
          balance={summary.balance}
          demo={demo}
          onClose={() => setEditingItem(null)}
          onSaved={saved}
        />
      )}
      {editingDeposit && summary && (
        <DepositSheet
          deposit={editingDeposit === "new" ? null : editingDeposit}
          balance={summary.balance}
          demo={demo}
          onClose={() => setEditingDeposit(null)}
          onSaved={saved}
        />
      )}
      {toast && (
        <p className="lx-toast" role="status">
          {toast}
        </p>
      )}
    </div>
  );
}
