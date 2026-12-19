"use client";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Pencil, Trash2, X } from "lucide-react";
import {
  ASSET_HIDDEN,
  assetChangeRate,
  assetChangeText,
  assetChangeTone,
  assetCompact,
  assetMoney,
  periodLabel,
} from "@/lib/assets";
import { today } from "@/lib/format";
import type { Operation } from "@/lib/contracts";
import type { AssetRealEstateRow } from "@/server/assets";

// 부동산 순자산(현재가 - 대출)을 한 달에 한 번 적는 창. 구성원과 무관한 공간 전체의 값이다.
// 증권사 기록처럼 원본 항목이 없으므로 월과 금액 하나만 받는다. 같은 달을 다시 적으면 그 달 값을 고친다.
export function AssetRealEstateDialog({
  records,
  hide,
  onClose,
  onSave,
}: {
  records: AssetRealEstateRow[];
  hide: boolean;
  onClose: () => void;
  onSave: (
    operation: Operation,
    input: Record<string, unknown>,
    message?: string,
  ) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef(crypto.randomUUID());
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [amount, setAmount] = useState(() => {
    const now = records.find((r) => r.month === today().slice(0, 7));
    return now ? String(now.amount) : "";
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
  const value = Number(amount.replace(/[,\s원]/g, ""));
  const valid =
    /^\d{4}-\d{2}$/.test(month) &&
    amount.trim() !== "" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 1e12;
  // 최신 달이 위로 오게 적는다. 증감은 바로 앞에 적은 달과 비교한다.
  const rows = [...records].reverse().map((r, i, list) => {
    const prior = list[i + 1];
    return {
      ...r,
      change: prior ? r.amount - prior.amount : null,
      rate: prior ? assetChangeRate(r.amount, prior.amount) : null,
    };
  });
  const pick = (next: string) => {
    setMonth(next);
    const row = records.find((r) => r.month === next);
    setAmount(row ? String(row.amount) : "");
    setError("");
  };
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      // 같은 키로 다시 보내면 서버가 첫 시도의 결과를 돌려준다. 다음 저장은 새 작업이다.
      key.current = crypto.randomUUID();
      setBusy(false);
    }
  }
  const submit = () =>
    valid &&
    run(async () => {
      await onSave(
        "asset_save_real_estate",
        {
          idempotency_key: key.current,
          month,
          amount: value,
          expected_version: existing?.version ?? null,
        },
        `${periodLabel(month)} 부동산 순자산을 저장했습니다.`,
      );
      onClose();
    });
  const remove = (row: AssetRealEstateRow) => {
    if (
      !window.confirm(
        `${periodLabel(row.month)} 부동산 순자산 기록을 지울까요? 기록이 없는 달은 그 앞 달 값을 이어 씁니다.`,
      )
    )
      return;
    run(async () => {
      await onSave(
        "asset_delete_real_estate",
        { idempotency_key: key.current, id: row.id },
        `${periodLabel(row.month)} 부동산 순자산 기록을 지웠습니다.`,
      );
      if (row.month === month) setAmount("");
    });
  };
  return (
    <dialog
      ref={dialog}
      className="record-dialog asset-realty-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
      aria-label="부동산 순자산"
    >
      <div className="asset-upload-body">
        <header className="dialog-heading">
          <div>
            <span className="eyebrow">ASSETS / REAL ESTATE</span>
            <h2>부동산 순자산</h2>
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
          부동산 현재가에서 대출을 뺀 금액을 월마다 적습니다. 구성원에 속하지
          않고 종합 보기에만 원화·안전 자산으로 더합니다. 적지 않은 달은 직전 달
          값을 이어 쓰고, 처분했으면 0원을 적습니다.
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
              placeholder="현재가 - 대출"
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <p className="asset-realty-preview field-wide">
            {valid ? (
              <>
                <strong>{assetMoney(value)}</strong>
                {existing && (
                  <span>
                    {periodLabel(month)} 기록 {assetCompact(existing.amount)}을
                    고칩니다
                  </span>
                )}
              </>
            ) : amount.trim() ? (
              "0원 이상 정수로 적어주세요."
            ) : (
              "금액을 적으면 여기서 확인합니다."
            )}
          </p>
        </form>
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
        {rows.length > 0 && (
          <section className="asset-realty-history">
            <h3>지난 기록</h3>
            <ul>
              {rows.map((row) => (
                <li
                  key={row.id}
                  className={row.month === month ? "selected" : ""}
                >
                  <span>{periodLabel(row.month)}</span>
                  <b>{hide ? ASSET_HIDDEN : assetCompact(row.amount)}</b>
                  <em className={assetChangeTone(row.change)}>
                    {assetChangeText(row.change, row.rate, hide)}
                  </em>
                  <div>
                    <button
                      className="icon-button"
                      aria-label={`${periodLabel(row.month)} 고치기`}
                      title="고치기"
                      disabled={busy || !row.canEdit}
                      onClick={() => pick(row.month)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`${periodLabel(row.month)} 지우기`}
                      title="지우기"
                      disabled={busy || !row.canEdit}
                      onClick={() => remove(row)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </dialog>
  );
}
