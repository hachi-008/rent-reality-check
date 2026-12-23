import { useMemo, useSyncExternalStore } from "react";
import { readNotebook, writeNotebook, type Notebook } from "../lib/room.ts";

const KEY = "jachi-rooms";
/** 저장을 막아 둔 브라우저에서는 화면이 열려 있는 동안만 들고 있는다. */
let unsaved: string | null = null;

function read() {
  if (unsaved !== null) return unsaved;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
function write(text: string) {
  try {
    localStorage.setItem(KEY, text);
    unsaved = null;
  } catch {
    unsaved = text;
  }
  // 브라우저는 다른 탭에만 알리므로 이 탭에도 알린다
  dispatchEvent(new Event("storage"));
}
function subscribe(tell: () => void) {
  addEventListener("storage", tell);
  return () => removeEventListener("storage", tell);
}

/** 적어 둔 방. 고칠 때마다 저장된 것을 다시 읽어 다른 탭에서 적은 방을 지우지 않는다. */
export function useNotebook(placeNames: ReadonlyMap<string, string>) {
  const text = useSyncExternalStore(subscribe, read, () => null);
  const notebook = useMemo(() => readNotebook(text, placeNames), [text, placeNames]);
  function change(edit: (now: Notebook) => Notebook) {
    const now = readNotebook(read(), placeNames);
    const next = edit(now);
    if (next !== now) write(writeNotebook(next));
  }
  return { notebook, change, kept: unsaved === null };
}
