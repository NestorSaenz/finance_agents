"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "safi:resumen-ampliado";

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // blocked (private mode, policy)
  }
}

/** The stored choice; false when absent or storage is unavailable. */
export function readExpanded(store: Pick<Storage, "getItem"> | null): boolean {
  try {
    return store?.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeExpanded(store: Pick<Storage, "setItem"> | null, value: boolean): void {
  try {
    store?.setItem(STORAGE_KEY, value ? "1" : "0");
  } catch {
    // The choice just is not remembered.
  }
}

/**
 * Whether the user widened the summary panel (desktop). Persisted, off by default.
 * Read on the client after mount so the first render matches the server.
 */
export function useSummaryExpanded(): [boolean, () => void] {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setExpanded(readExpanded(storage()));
  }, []);

  const toggle = useCallback(() => {
    const next = !expanded;
    setExpanded(next);
    writeExpanded(storage(), next);
  }, [expanded]);

  return [expanded, toggle];
}
