import { useSyncExternalStore } from "react";
import type { ContractBook } from "../lib/types.ts";

type File = { state: "none" | "loading" | "slow" | "error" } | { state: "ready"; book: ContractBook };

const NONE: File = { state: "none" };
let file: File = NONE;
const readers = new Set<() => void>();

function set(next: File) {
  file = next;
  readers.forEach((tell) => tell());
}
function subscribe(tell: () => void) {
  readers.add(tell);
  return () => readers.delete(tell);
}

async function load() {
  if (file.state !== "none" && file.state !== "error") return;
  set({ state: "loading" });
  const slow = setTimeout(() => set({ state: "slow" }), 2000);
  try {
    const res = await fetch("/rent/seoul.json", { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(String(res.status));
    set({ state: "ready", book: (await res.json()) as ContractBook });
  } catch {
    set({ state: "error" });
  } finally {
    clearTimeout(slow);
  }
}

/** 계약 파일. 한 화면에서 여럿이 불러도 한 번만 받는다. */
export const useBook = () => ({ file: useSyncExternalStore(subscribe, () => file, () => NONE), load });
