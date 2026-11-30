import { useEffect, useState } from "react";

const KEY = "cc.compare";
const EVT = "cc-compare-change";

const read = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
};

export function useCompare() {
  const [ids, setIds] = useState<string[]>(read);
  useEffect(() => {
    const h = () => setIds(read());
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, []);
  const write = (next: string[]) => {
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(EVT));
  };
  return {
    ids,
    has: (id: string) => ids.includes(id),
    toggle: (id: string) => write(ids.includes(id) ? ids.filter((x) => x !== id) : ids.length >= 4 ? ids : [...ids, id]),
    set: write,
    full: ids.length >= 4,
  };
}
