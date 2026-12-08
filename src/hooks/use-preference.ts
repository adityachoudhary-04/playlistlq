"use client";

import { useEffect, useState } from "react";

export function usePreference<T extends number>(key: string, choices: readonly T[] | ((value: number) => boolean), initial: T) {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw?.trim()) return;
      const number = Number(raw);
      const saved = typeof choices === "function"
        ? (choices(number) ? number as T : undefined)
        : choices.find(item => String(item) === raw);
      if (saved !== undefined) setValue(saved);
    } catch { /* Preferences remain usable in memory. */ }
  }, [choices, key]);

  function update(next: T) {
    setValue(next);
    try { localStorage.setItem(key, String(next)); } catch { /* Storage may be disabled. */ }
  }
  return [value, update] as const;
}
