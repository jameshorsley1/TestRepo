"use client";

import { useState } from "react";

export function TagInput({
  value,
  onChange,
  placeholder,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState("");

  function commit() {
    const trimmed = draft.trim();
    if (trimmed && !value.includes(trimmed)) {
      onChange([...value, trimmed]);
    }
    setDraft("");
  }

  return (
    <div className="flex flex-wrap gap-2 rounded-lg border border-neutral-300 bg-white p-2 focus-within:ring-2 focus-within:ring-brand-500 dark:border-neutral-700 dark:bg-neutral-900">
      {value.map((tag) => (
        <span
          key={tag}
          className="flex items-center gap-1 rounded-full bg-brand-100 px-2.5 py-1 text-sm text-brand-800 dark:bg-brand-700/40 dark:text-brand-100"
        >
          {tag}
          <button
            type="button"
            onClick={() => onChange(value.filter((t) => t !== tag))}
            aria-label={`Remove ${tag}`}
            className="text-brand-600 hover:text-brand-900 dark:text-brand-200"
          >
            ×
          </button>
        </span>
      ))}
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit();
          }
        }}
        onBlur={commit}
        placeholder={value.length ? "" : placeholder}
        className="min-w-[8rem] flex-1 border-none bg-transparent p-1 text-sm outline-none placeholder:text-neutral-400"
      />
    </div>
  );
}
