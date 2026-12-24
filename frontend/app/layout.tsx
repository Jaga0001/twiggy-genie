import type { ReactNode } from "react";
import "./globals.css";
import "./concierge.css";

export const metadata = { title: "Twiggy Genie" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
