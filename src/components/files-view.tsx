"use client";

import { HistoryPanel } from "@/components/history-panel";

/** The My files page: the same panel as inside a video, with no video open (so no Use). */
export function FilesView() {
  return <HistoryPanel page refs={[]} />;
}
