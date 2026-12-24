import type { ReactNode } from "react";
import {
  ArrowRight, ArrowUp, BadgeCheck, Bike, Check, ChevronDown, CircleX, ClipboardList, Clock3,
  CookingPot, Leaf, MapPin, Menu, MessageCircle, ShieldCheck, Minus, PanelRight, Plus, Search, Send, ShoppingBag, Sparkles, UserRound,
  WalletCards, X, type LucideIcon,
} from "lucide-react";

const icons = {
  spark: Sparkles,
  plus: Plus,
  minus: Minus,
  send: Send,
  search: Search,
  chat: MessageCircle,
  orders: ClipboardList,
  user: UserRound,
  cart: ShoppingBag,
  menu: Menu,
  arrow: ArrowRight,
  up: ArrowUp,
  panel: PanelRight,
  leaf: Leaf,
  safety: ShieldCheck,
  confirmed: Check,
  preparing: CookingPot,
  delivery: Bike,
  delivered: BadgeCheck,
  cancelled: CircleX,
  wallet: WalletCards,
  clock: Clock3,
  location: MapPin,
  close: X,
  down: ChevronDown,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }): ReactNode {
  const Lucide = icons[name];
  return <Lucide size={size} strokeWidth={1.8} aria-hidden="true" />;
}
