"use client";
import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { assetCompact, assetMoney, periodLabel } from "@/lib/assets";
import { today } from "@/lib/format";
import type { Operation } from "@/lib/contracts";
import type { AssetRealEstateRow } from "@/server/assets";

// 부동산 순자산(현재가 - 대출)을 한 달씩 적는 창. 기록 이력 화면에서만 연다.
// 증권사 기록처럼 원본 항목이 없으므로 월과 금액 하나만 받는다. 같은 달을 다시 적으면 그 달 값을 고친다.
// 지난 달을 몇 달치 이어서 넣는 일이 많아 저장해도 창을 닫지 않는다. 월을 바꿔 다음 달을 바로 적는다.
export function AssetRealEstateDialog({
  records,
  initialMonth,
  onClose,
  onSave,
}: {
  records: AssetRealEstateRow[];
  initialMonth?: string;
  onClose: () => void;
  onSave: (
    operation: Operation,
    input: Record<string, unknown>,
  ) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef(crypto.randomUUID());
  const [month, setMonth] = useState(() => initialMonth ?? today().slice(0, 7));
  const [amount, setAmount] = useState(() => {
    const row = records.find(
      (r) => r.month === (initialMonth ?? today().slice(0, 7)),
    );
    return row ? String(row.amount) : "";
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, busy]);
  const existing = records.find((r) => r.month === month);
  // 바로 앞에 적은 달. 금액을 적을 때 지난달과 크게 어긋나는 오타를 눈으로 잡게 한다.
  const prior = [...records].reverse().find((r) => r.month < month);
  const value = Number(amount.replace(/[,\s원]/g, ""));
  const valid =
    /^\d{4}-\d{2}$/.test(month) &&
    amount.trim() !== "" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 1e12;
  const pick = (next: string) => {
    setMonth(next);
    const row = records.find((r) => r.month === next);
    setAmount(row ? String(row.amount) : "");
    setError("");
    setSaved("");
  };
  async function submit() {
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await onSave("asset_save_real_estate", {
        idempotency_key: key.current,
        month,
        amount: value,
        expected_version: existing?.version ?? null,
      });
      setSaved(`${periodLabel(month)} ${assetMoney(value)} 저장했습니다.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      // 같은 키로 다시 보내면 서버가 첫 시도의 결과를 돌려준다. 다음 저장은 새 작업이다.
      key.current = crypto.randomUUID();
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="record-dialog asset-realty-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
      aria-label="부동산 순자산 기록"
    >
      <div className="asset-upload-body">
        <header className="dialog-heading">
          <div>
            <span className="eyebrow">ASSETS / REAL ESTATE</span>
            <h2>부동산 순자산 기록</h2>
          </div>
          <button
            className="icon-button"
            aria-label="닫기"
            disabled={busy}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>
        <p className="muted small">
          부동산 현재가에서 대출을 뺀 금액을 한 달씩 적습니다. 저장해도 창이
          닫히지 않으니 월을 바꿔 이어서 적으세요. 적지 않은 달은 직전 달 값을
          이어 쓰고, 처분했으면 0원을 적습니다.
        </p>
        <form
          className="asset-upload-fields"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="field">
            <span>월</span>
            <input
              type="month"
              value={month}
              disabled={busy}
              required
              onChange={(e) => pick(e.target.value)}
            />
          </label>
          <label className="field">
            <span>순자산 (원)</span>
            <input
              inputMode="numeric"
              value={amount}
              disabled={busy}
              required
              autoFocus
              placeholder="현재가 - 대출"
              onChange={(e) => {
                setAmount(e.target.value);
                setSaved("");
              }}
            />
          </label>
          <p className="asset-realty-preview field-wide">
            {valid ? (
              <strong>{assetMoney(value)}</strong>
            ) : amount.trim() ? (
              "0원 이상 정수로 적어주세요."
            ) : (
              "금액을 적으면 여기서 확인합니다."
            )}
            {existing && (
              <span>이 달 기록 {assetCompact(existing.amount)}을 고칩니다</span>
            )}
            {prior && (
              <span>
                직전 기록 {periodLabel(prior.month)}{" "}
                {assetCompact(prior.amount)}
              </span>
            )}
          </p>
        </form>
        {saved && (
          <p className="asset-realty-saved" role="status">
            <Check size={15} /> {saved}
          </p>
        )}
        {error && <div className="error-box">{error}</div>}
        <div className="dialog-footer">
          <button
            className="button secondary"
            disabled={busy}
            onClick={onClose}
          >
            닫기
          </button>
          <button
            className="button primary"
            disabled={!valid || busy || (existing && !existing.canEdit)}
            onClick={submit}
          >
            {busy ? <LoaderCircle size={16} className="spin" /> : null}
            {existing ? "고쳐서 저장" : "저장"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
