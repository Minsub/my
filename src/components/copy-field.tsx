"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";
export function CopyField({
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
