"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Check, Copy, Mic, Plus, Unplug } from "lucide-react";
import { dateLabel } from "@/lib/format";
import type { ShortcutToken } from "@/lib/shortcuts";
const subscribe = () => () => {};
const getMovementUrl = () => `${window.location.origin}/api/shortcuts/movement`;
const getServerUrl = () => "";
async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw Error(body?.error?.message ?? "처리하지 못했습니다.");
  return body.data;
}
function CopyField({
  label,
  value,
  onError,
}: {
  label: string;
  value: string;
  onError: (message: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <label className="connection-url">
      <span>{label}</span>
      <div>
        <input readOnly value={value} aria-label={label} />
        <button
          type="button"
          className="icon-button"
          aria-label={`${label} 복사`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              onError("값을 선택해 직접 복사해주세요.");
            }
          }}
        >
          {copied ? <Check size={17} /> : <Copy size={17} />}
        </button>
      </div>
    </label>
  );
}
export function ShortcutTokens({ demo = false }: { demo?: boolean }) {
  const url = useSyncExternalStore(subscribe, getMovementUrl, getServerUrl);
  const [tokens, setTokens] = useState<ShortcutToken[]>([]),
    [created, setCreated] = useState<{ id: string; token: string } | null>(
      null,
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!demo)
      request<ShortcutToken[]>("/api/shortcuts/tokens")
        .then(setTokens)
        .catch(() => setError("단축어 토큰 목록을 가져오지 못했습니다."));
  }, [demo]);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했습니다.");
    }
    setBusy(false);
  }
  return (
    <section className="panel connections">
      <div className="section-heading compact">
        <h2>
          <Mic size={20} /> iOS 단축어 · Siri
        </h2>
        <button
          className="text-button"
          disabled={demo || busy}
          onClick={() =>
            run(async () => {
              const { token, item } = await request<{
                token: string;
                item: ShortcutToken;
              }>("/api/shortcuts/tokens", { method: "POST" });
              setCreated({ id: item.id, token });
              setTokens((list) => [item, ...list]);
            })
          }
        >
          <Plus size={15} />
          토큰 만들기
        </button>
      </div>
      <p className="muted">
        단축어로 태동을 기록할 수 있어요. 토큰은 태동 추가에만 쓰이고 해제할
        때까지 유효합니다. 토큰을 넣은 단축어는 다른 사람과 공유하지 마세요.
      </p>
      <CopyField label="태동 기록 주소" value={url} onError={setError} />
      {created && (
        <>
          <CopyField
            key={created.id}
            label="Authorization 헤더 값"
            value={`Bearer ${created.token}`}
            onError={setError}
          />
          <p className="muted small">
            이 값은 지금 한 번만 보입니다. 단축어의 Authorization 헤더에
            붙여넣으세요.
          </p>
        </>
      )}
      <h3>내 토큰</h3>
      {tokens.length ? (
        tokens.map((t) => (
          <div className="consent-row" key={t.id}>
            <div>
              <strong>····{t.hint}</strong>
              <p>
                {dateLabel(t.created_at)} 생성 ·{" "}
                {t.last_used_at
                  ? `${dateLabel(t.last_used_at)} 마지막 사용`
                  : "아직 사용 안 함"}
              </p>
            </div>
            <button
              className="button secondary small-button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await request(`/api/shortcuts/tokens?id=${t.id}`, {
                    method: "DELETE",
                  });
                  setTokens((list) => list.filter((x) => x.id !== t.id));
                  setCreated((c) => (c?.id === t.id ? null : c));
                })
              }
            >
              <Unplug size={14} />
              해제
            </button>
          </div>
        ))
      ) : (
        <p className="muted small">아직 만든 토큰이 없습니다.</p>
      )}
      {error && (
        <p className="error-box" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
