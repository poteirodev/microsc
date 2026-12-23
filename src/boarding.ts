import { useEffect, useState } from "react";
import type { Data } from "./model";
export function useBoarding(data: Data | null) {
  const [, tick] = useState(0);
  const windowData = data?.window;
  const bus = data?.buses.find((b) => b.id === data.ticket?.bus);
  useEffect(() => {
    if (!windowData) return;
    const timer = setInterval(() => tick((i) => i + 1), 500);
    return () => clearInterval(timer);
  }, [windowData]);
  if (!data || !windowData || bus?.live.received == null)
    return { open: false };
  const now = data.sampled + performance.now() - bus.live.received;
  const { opens, closes, leaves } = windowData;
  return {
    open: now >= opens && now < closes,
    late: now >= leaves,
    left: Math.ceil((closes - now) / 1000),
    eta: opens > now ? Math.ceil((opens - now) / 1000) : undefined,
  };
}
