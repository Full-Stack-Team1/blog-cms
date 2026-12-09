// 통계 screens read the numbers again each time they open (GET /api/stats/*, button_action.md 8-8), and redraw when they arrive.
import { useEffect } from "react";
import { usesLocalAuth } from "@/utils/local-auth";
import { loadStats, useServerData } from "@/utils/server-data";

export function useStats() {
  useServerData();
  useEffect(() => { if (!usesLocalAuth()) void loadStats(); }, []);
}
