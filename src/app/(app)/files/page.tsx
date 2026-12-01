import type { Metadata } from "next";
import { FilesView } from "@/components/files-view";

export const metadata: Metadata = { title: "My files · Mavya" };

/**
 * My files as its own page (founder 2026-12-01): on a phone it is one of the three things Mavya does (make a hook, My
 * files, Content calendar). Everything made or used, across all videos: save, rename, delete. Using a file in a video
 * stays inside that video's My files.
 */
export default function FilesPage() {
  return <FilesView />;
}
