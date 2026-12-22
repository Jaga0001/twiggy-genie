import type { ReactNode } from "react";

const paths = {
  spark: "M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  send: "M3 3l18 9-18 9 4-9-4-9Zm4 9h14",
  search: "M15.5 15.5 21 21M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  chat: "M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.6-3.1A7.5 7.5 0 1 1 20 11.5Z",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6m-6 4h6",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-1a8 5 0 0 1 16 0v1",
  cart: "M4 8h16l1 13H3L4 8Zm4 1V6a4 4 0 0 1 8 0v3",
  menu: "M4 6h16M4 12h16M4 18h16",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  up: "M12 20V4m-6 6 6-6 6 6",
  panel: "M3 5h18v14H3zM15 5v14",
  leaf: "M5 19c-4-8 5-14 14-14 0 9-6 18-14 14Zm0 0 9-9",
  wallet: "M4 6h15v13H4zM4 6l12-3v3m3 4h2v5h-6v-5z",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }): ReactNode {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
