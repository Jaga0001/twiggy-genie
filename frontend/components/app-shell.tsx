"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, Mic, Square } from "lucide-react";
import { Badge, Button, Dialog, Drawer, EmptyState, ErrorState, Skeleton } from "./ui";
import { DishCard, DishPhoto, RestaurantCard } from "./recommendation-cards";
import { Icon } from "./icon";
import { AccountForm, ProfileForm, SUPPORTED_CITIES } from "./account";
import { api, ApiError, clearAccountStorage, deliveryLocation, rupees, type Cart, type Order, type OrderStatus, type OrderSummary, type Preview, type Profile, type Reply } from "./genie-api";

const chatStorage = "twiggy-chat";

type Turn = { message: string; reply?: Reply };
type Panel = "account" | "orders" | "history";
type Thread = { title: string; turns: Turn[]; id: string | null };
type OrderFilter = "all" | "active" | "past";
const activeOrderStatuses: OrderStatus[] = ["Confirmed", "Preparing", "Out for delivery"];

function orderTone(status: OrderStatus) {
  if (status === "Cancelled") return "cancelled";
  if (status === "Preparing" || status === "Out for delivery") return "in-progress";
  return "complete";
}

function orderIcon(status: OrderStatus): "confirmed" | "preparing" | "delivery" | "delivered" | "cancelled" {
  const icons: Record<OrderStatus, "confirmed" | "preparing" | "delivery" | "delivered" | "cancelled"> = {
    Confirmed: "confirmed", Preparing: "preparing", "Out for delivery": "delivery",
    Delivered: "delivered", Cancelled: "cancelled",
  };
  return icons[status];
}

type ChatOperation = "chat" | "menu" | "add" | "preview" | "confirm";

const pendingLabels = {
  chat: "Thinking",
  menu: "Loading menu",
  add: "Adding to cart",
  preview: "Preparing order review",
  confirm: "Checking confirmation",
};

const demoCredentials = { email: "test@gmail.com", password: "test-twiggy-genie@2004" };

function Brand() {
  return <span className="brand"><span className="brand-mark"><Icon name="spark" size={20} /></span><span className="brand-wordmark">Twiggy <span className="brand-second">Genie</span></span></span>;
}

function DemoAccessDialog({ open, onClose, register }: { register: boolean; open: boolean; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"demo" | "login" | "register">(register ? "register" : "demo");
  useEffect(() => {
    if (register) {
      window.history.replaceState(null, "", "/");

    }
  }, [register]);
  const [copied, setCopied] = useState("");
  const [error, setError] = useState("");

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setError("");
    } catch {
      setError("Copy is unavailable here. Select the text and copy it manually.");
    }
  }

  async function signIn() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("auth/login", "POST", demoCredentials);
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (mode !== "demo") return <Dialog title={mode === "register" ? "Create an account" : "Sign in"}
    className="demo-access-dialog" icon={<Icon name="user" size={20} />} open={open}
    onClose={() => { setMode("demo"); onClose(); }}>
    {open && <div className="demo-access">
      <AccountForm key={mode} register={mode === "register"} onAlternate={() => setMode(mode === "register" ? "login" : "demo")} />
    </div>}
  </Dialog>;

  return <Dialog title="Sign in to Twiggy Genie" className="demo-access-dialog" icon={<Icon name="user" size={20} />}
    open={open} onClose={onClose}>
    <div className="demo-access">
      <p>Use the reviewer account to open chat, saved preferences and ordering features.</p>
      <label>Email
        <span className="demo-credential"><input className="input" readOnly value={demoCredentials.email} aria-label="Test login email" />
          <Button className="demo-copy" aria-label="Copy test login email" onClick={() => void copy("email", demoCredentials.email)}>{copied === "email" ? "Copied" : "Copy"}</Button>
        </span>
      </label>
      <label>Password
        <span className="demo-credential"><input className="input" readOnly value={demoCredentials.password} aria-label="Test login password" />
          <Button className="demo-copy" aria-label="Copy test login password" onClick={() => void copy("password", demoCredentials.password)}>{copied === "password" ? "Copied" : "Copy"}</Button>
        </span>
      </label>
      {error && <ErrorState message={error} />}
      <Button className="action" disabled={busy} onClick={() => void signIn()}>{busy ? "Signing in…" : "Continue with demo account"}</Button>
      <Button onClick={() => setMode("login")}>Sign in with email</Button>
      <Button className="demo-register" onClick={() => setMode("register")}>Create your own account</Button>
    </div>
  </Dialog>;
}

function comparisonSummary(dishes: Reply["dishes"]) {
  const cheapest = dishes.reduce((a, b) => a.price_paise <= b.price_paise ? a : b);
  const difference = Math.max(...dishes.map(d => d.price_paise)) - cheapest.price_paise;
  if (!difference) return "These dishes have the same listed price.";
  if (dishes.length !== 2) return `The listed prices differ by up to ${rupees(difference)}.`;
  const other = dishes[0] === cheapest ? dishes[1] : dishes[0];
  const jain = cheapest.jain_friendly && !other.jain_friendly;
  return `${cheapest.name} costs ${rupees(difference)} less than ${other.name}${jain ? " and is Jain-friendly" : ""}.`;
}

function DishComparison({ dishes, restaurants, disabled, onAdd }: Pick<Reply, "restaurants" | "dishes"> & {
  disabled: boolean; onAdd: (dish: Reply["dishes"][number]) => void;
}) {
  const prices = dishes.map(d => d.price_paise);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const venues = dishes.map(d => restaurants.findLast(r => r.id === d.restaurant_id));
  return <section className="comparison" data-count={dishes.length} aria-label="Dish comparison">
    <table style={{ "--comparison-width": 78 + dishes.length * 94 + "px" } as React.CSSProperties}>
      <thead><tr>
        <th scope="col"><h3>Compare dishes</h3></th>
        {dishes.map((dish, index) => <th scope="col" key={dish.id}>
          <DishPhoto name={dish.name} comparison />
          <span className="cmp-dish-name">{dish.name}</span>
          <small>{venues[index]?.name ?? "Restaurant unavailable"}</small>
        </th>)}
      </tr></thead>
      <tbody>
        <tr><th scope="row"><span>Price</span></th>{dishes.map(d => <td key={d.id} data-dish={d.name}>
          <strong>{rupees(d.price_paise)}</strong>
          {low !== high && d.price_paise === low && <mark>{dishes.length === 2 ? rupees(high - low) + " less" : "Lowest price"}</mark>}
        </td>)}</tr>
        <tr><th scope="row"><span>Diet</span></th>{dishes.map(d => <td key={d.id} data-dish={d.name}>
          {{veg: "Vegetarian", nonveg: "Non-vegetarian", egg: "Contains egg"}[d.veg_type]}
          {d.jain_friendly && " · Jain-friendly"}
        </td>)}</tr>
        <tr><th scope="row"><span>Delivery estimate</span></th>{dishes.map(d => <td key={d.id} data-dish={d.name}>
          {d.eta_minutes == null ? "Unavailable" : `${d.eta_minutes} min`}
        </td>)}</tr>
        <tr><th scope="row"><span>Listed allergens</span></th>{dishes.map(d => <td key={d.id} data-dish={d.name}>
          {d.allergens == null ? "Unavailable" : d.allergens.map(label => label.replaceAll("_", " ")).join(", ") || "None listed"}
        </td>)}</tr>
      </tbody>
      <tfoot><tr><th scope="row" aria-label="Cart actions" />{dishes.map((dish, index) => <td key={dish.id} data-dish={dish.name}>
        <Button className="action" disabled={disabled || dish.is_available === false || venues[index]?.is_open === false}
          aria-label={`Add ${dish.name} to cart`} onClick={() => onAdd(dish)}>Add to cart</Button>
      </td>)}</tr></tfoot>
    </table>
    <small>Representative photos · Cross-contact unknown.</small>
  </section>;
}

function MealProposal({ plan }: { plan: NonNullable<Reply["meal_plan"]> }) {
  return <section className="genie-plan" aria-label="Meal proposal">
    <h3>{plan.restaurant.name}</h3>
    <p>{plan.people} servings &middot; Food budget {rupees(plan.budget_paise)}</p>
    <ul>{plan.items.map(item => <li key={item.dish_id}>
      <span>{item.quantity} &times; {item.name} at {rupees(item.unit_price_paise)} each</span>
      <strong>{rupees(item.line_total_paise)}</strong>
    </li>)}</ul>
    <p>Subtotal <strong>{rupees(plan.subtotal_paise)}</strong></p>
    <p>Remaining before fees <strong>{rupees(plan.remaining_paise)}</strong></p>
    <small>Review your order for the final total including delivery, tax and platform fees.</small>
  </section>;
}

function Totals({ cart }: { cart: Cart }) {
  return <dl className="ticket-summary">
    <div><dt>Subtotal</dt><dd>{rupees(cart.subtotal_paise)}</dd></div>
    {cart.delivery_fee_paise > 0 && <div><dt>Delivery</dt><dd>{rupees(cart.delivery_fee_paise)}</dd></div>}
    {cart.platform_fee_paise > 0 && <div><dt>Platform fee</dt><dd>{rupees(cart.platform_fee_paise)}</dd></div>}
    {cart.tax_paise > 0 && <div><dt>Tax</dt><dd>{rupees(cart.tax_paise)}</dd></div>}
    <div className="ticket-total"><dt>Total</dt><dd>{rupees(cart.total_paise)}</dd></div>
  </dl>;
}

function Ticket({ cart, busy, onPreview, onClear, onQuantity }: {
  cart: Cart | null; busy: boolean; onPreview: () => void; onClear: () => void;
  onQuantity: (id: string, quantity: number) => void;
}) {
  return cart?.items.length ? <>
    <ul className="ticket-lines">{cart.items.map(item => <li key={item.dish_id}>
      <DishPhoto name={item.name} compact />
      <div className="ticket-item"><strong>{item.name}</strong><small>{rupees(item.line_total_paise)}</small>
        <div className="stepper" aria-label={`Quantity for ${item.name}`}>
          <Button aria-label={`Decrease ${item.name} quantity`} disabled={busy || item.quantity <= 1}
            onClick={() => onQuantity(item.dish_id, item.quantity - 1)}><Icon name="minus" size={15} /></Button>
          <span>{item.quantity}</span>
          <Button aria-label={`Increase ${item.name} quantity`} disabled={busy || item.quantity >= 99}
            onClick={() => onQuantity(item.dish_id, item.quantity + 1)}><Icon name="plus" size={15} /></Button>
        </div>
        <Button className="clear" aria-label={`Remove ${item.name}`} disabled={busy}
          onClick={() => onQuantity(item.dish_id, 0)}>Remove</Button>
      </div>
    </li>)}</ul>
    <div className="ticket-footer">
      <Totals cart={cart} />
      <Button className="action" disabled={busy} onClick={onPreview}>Review order</Button>
      <Button className="clear" disabled={busy} onClick={onClear}>Clear cart</Button>
    </div>
  </> : <EmptyState icon={<Icon name="cart" size={27} />} title="Your cart is empty"
    description="Add a dish from your conversation to start an order." />;
}

type SpeechSession = {
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
};

export function AppShell({ initialProfile, register = false }: { initialProfile: Profile | null; register?: boolean }) {
  const [expired, setExpired] = useState(false);
  const [scope, setScope] = useState<string | null>(null);
  const [retry, setRetry] = useState("");
  const [draft, updateDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("");
  const recognition = useRef<SpeechSession | null>(null);

  useEffect(() => () => {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
  }, []);

  function setDraft(value: string) {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    setListening(false);
    setVoiceStatus("");
    updateDraft(value);
  }

  function dictate() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const browser = window as Window & {
      SpeechRecognition?: new () => SpeechSession;
      webkitSpeechRecognition?: new () => SpeechSession;
    };
    const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceStatus("Voice input is unavailable in this browser. You can type your message.");
      return;
    }
    try {
      const session = new Recognition();
      recognition.current = session;
      session.lang = navigator.language;
      session.onresult = event => {
        if (recognition.current !== session) return;
        const transcript = event.results[0][0].transcript.trim();
        const message = [draft.trimEnd(), transcript].filter(Boolean).join(" ");
        updateDraft(message.slice(0, 1000));
        setVoiceStatus(message.length > 1000 ? "Message trimmed to 1,000 characters." : "");
        input.current?.focus();
      };
      session.onerror = event => {
        if (recognition.current !== session) return;
        setVoiceStatus(event.error === "not-allowed" ? "Allow microphone access to dictate a message."
          : "Couldn’t hear you. Try again or type your message.");
      };
      session.onend = () => {
        if (recognition.current !== session) return;
        recognition.current = null;
        setListening(false);
      };
      session.start();
      setVoiceStatus("");
      setListening(true);
    } catch {
      recognition.current = null;
      setListening(false);
      setVoiceStatus("Voice input couldn’t start. Try typing your message.");
    }
  }

  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [authDialogOpen, setAuthDialogOpen] = useState(!initialProfile);
  const [restoredSession, setRestoredSession] = useState<"ready" | "checking" | "unavailable">(initialProfile ? "ready" : "checking");
  const [loaded, setLoaded] = useState(false);
  const [cart, setCart] = useState<Cart | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>("all");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [review, setReview] = useState<{ quote: Preview; confirmation: NonNullable<Reply["confirmation_required"]> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<ChatOperation | null>(null);
  const responding = pending !== null;
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [drawer, setDrawer] = useState<"nav" | "cart" | "review" | "location" | null>(null);
  const [cartVisible, setCartVisible] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [toast, setToast] = useState("");
  const [previewAfterLocation, setPreviewAfterLocation] = useState(false);
  const [locationCity, setLocationCity] = useState("");
  const [locationLoading, setLocationLoading] = useState<"current" | "city" | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const latestTurn = useRef<HTMLElement>(null);
  const working = useRef(false);
  const cartButton = useRef<HTMLButtonElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function announceCart(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }

  async function loadAccount() {
    const [preferences, currentCart] = await Promise.all([api<Profile>("profile"), api<Cart>("cart")]);
    setProfile(preferences);
    setCart(currentCart);
  }

  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    function fit() {
      if (!field) return;
      field.style.height = "auto";
      field.style.height = field.scrollHeight + "px";
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(field.parentElement!);
    return () => observer.disconnect();
  }, [draft]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const workspace = input.current?.closest<HTMLElement>(".workspace");
    if (!viewport || !workspace) return;
    const resize = () => {
      if (viewport.scale === 1) {
        workspace.style.height = viewport.height + "px";
        workspace.style.setProperty("--viewport-height", viewport.height + "px");
        workspace.style.top = viewport.offsetTop + "px";
        const focusedInput = !!document.activeElement?.matches("input, textarea, select");
        workspace.dataset.keyboard = focusedInput && viewport.height < window.innerHeight * 0.78 ? "open" : "closed";
      }
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    document.addEventListener("focusin", resize);
    document.addEventListener("focusout", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
      document.removeEventListener("focusin", resize);
      document.removeEventListener("focusout", resize);
      workspace.style.removeProperty("height");
      workspace.style.removeProperty("top");
      workspace.style.removeProperty("--viewport-height");
      delete workspace.dataset.keyboard;
    };
  }, []);

  useEffect(() => {
    api<{ has_session: boolean; chat_scope: string | null }>("session").then(async ({ has_session, chat_scope }) => {
      if (!has_session) {
        clearAccountStorage();
        setProfile(null);
        setAuthDialogOpen(true);
        setRestoredSession("ready");
        return;
      }
      await loadAccount();
      try {
        const raw = sessionStorage.getItem(chatStorage);
        const saved = raw ? JSON.parse(raw) : null;
        if (saved?.scope === chat_scope) {
          setTurns(saved.turns);
          setConversationId(saved.conversationId);
          setThreads(saved.threads);
          setExpired(Boolean(saved.expired));
        }
      } catch { /* A fresh conversation works without storage. */ }
      setScope(chat_scope);
    }).catch(cause => {
      if (cause instanceof ApiError && cause.status === 401) {
        clearAccountStorage();
        setProfile(null);
        setAuthDialogOpen(true);
        setRestoredSession("ready");
      } else setError("Could not load your account. Try signing in again.");
    }).finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!scope) return;
    try {
      sessionStorage.setItem(chatStorage, JSON.stringify({ scope, turns, conversationId, threads, expired }));
    } catch { /* The conversation remains available in memory. */ }
  }, [scope, turns, conversationId, threads, expired]);

  useEffect(() => {
    if (turns.length) {
      const reply = turns.at(-1)?.reply;
      latestTurn.current?.scrollIntoView({ block: reply?.dishes.length || reply?.restaurants.length ? "start" : "end" });
    }
  }, [turns]);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  function clearAccount() {
    clearAccountStorage();
    setScope(null); setRetry("");
    setProfile(null); setCart(null); setOrders([]); setSelectedOrder(null); setReview(null); setThreads([]); setTurns([]);
    setConversationId(null); setDraft(""); setDrawer(null);
  }

  function expireSession() {
    clearAccount();
    setAuthDialogOpen(true);
    setRestoredSession("ready");
  }

  useEffect(() => {
    async function verifyRestoredSession(event: PageTransitionEvent) {
      if (!event.persisted) return;
      setRestoredSession("checking");
      try {
        setProfile(await api<Profile>("profile"));
        setRestoredSession("ready");
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401) {
          clearAccountStorage();
          setRestoredSession("checking");
          window.location.replace("/");
        }
        else setRestoredSession("unavailable");
      }
    }
    window.addEventListener("pageshow", verifyRestoredSession);
    return () => window.removeEventListener("pageshow", verifyRestoredSession);
  }, []);

  function fail(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 401) {
      expireSession();
      return;
    }
    setError(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
  }

  async function send(message: string, previewId?: string, displayMessage?: string, operation: ChatOperation = "chat") {
    const text = message.trim();
    const visibleMessage = displayMessage ?? text;
    if (!text || working.current || expired) return;
    if (!profile) { setAuthDialogOpen(true); return; }
    if (!loaded) return;
    working.current = true;
    setBusy(true);
    setPending(operation);
    setRetry("");
    setError("");
    if (!previewId) { setDrawer(null); setReview(null); }
    setTurns(previous => [...previous, { message: visibleMessage }]);
    setDraft("");
    try {
      const reply = await api<Reply>("chat", "POST", {
        message: text, ...(conversationId ? { conversation_id: conversationId } : {}),
        ...(previewId ? { preview_id: previewId } : {}),
      });
      const needsDeliveryLocation = reply.error === "Set delivery coordinates in your profile" &&
        reply.tools_executed?.includes("preview_order");
      setConversationId(reply.conversation_id);
      setTurns(previous => [...previous.slice(0, -1), {
        message: visibleMessage,
        reply: needsDeliveryLocation ? { ...reply, error: "Share your delivery location to preview this order." } : reply,
      }]);
      if (reply.profile) setProfile(reply.profile);
      if (reply.cart) setCart(reply.cart);
      if (reply.cart && reply.tools_executed?.includes("add_to_cart")) announceCart("Added to your cart");
      if (reply.order_preview && reply.confirmation_required) {
        setReview({ quote: reply.order_preview, confirmation: reply.confirmation_required });
        setDrawer("review");
      } else if (previewId) {
        setReview(null);
        if (reply.order && !reply.error) {
          setDrawer(null);
          setCart({ items: [], subtotal_paise: 0, delivery_fee_paise: 0,
            platform_fee_paise: 0, tax_paise: 0, total_paise: 0 });
        } else {
          setError(reply.error ?? reply.assistant_response);
          setCart(await api<Cart>("cart"));
        }
      } else if (needsDeliveryLocation) {
        openLocationDialog(true);
      } else if (reply.error && text === "preview order") {
        setDrawer("cart");
        setError(reply.error);
      }
      if (reply.error && text === "view my cart") setRetry(text);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404 && conversationId) {
        setExpired(true);
        setReview(null);
        setError("This conversation expired. Start a new chat to continue. Your cart is still available.");
      } else {
        fail(cause);
        if (!(cause instanceof ApiError && cause.status === 401) && text === "view my cart") {
          setRetry(text);
        }
      }
    } finally {
      working.current = false;
      setBusy(false);
      setPending(null);
    }
  }

  async function commerce(action: () => Promise<void>) {
    if (working.current) return;
    if (!profile) { setAuthDialogOpen(true); return; }
    working.current = true;
    setBusy(true);
    setError("");
    try { await action(); } catch (cause) { fail(cause); } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function openLocationDialog(forPreview = false) {
    if (!profile) { setAuthDialogOpen(true); return; }
    setLocationCity(SUPPORTED_CITIES.includes(profile.city) ? profile.city : "");
    setError("");
    setPreviewAfterLocation(forPreview);
    setDrawer("location");
  }

  async function requestCurrentDeliveryLocation() {
    if (!profile) return;
    let saved = false;
    setLocationLoading("current");
    await commerce(async () => {
      const location = await deliveryLocation();
      const current = await api<Profile>("profile");
      setProfile(await api<Profile>("profile", "PUT", { ...current, ...location }));
      saved = true;
    });
    setLocationLoading(null);
    if (!saved) return;
    setPreviewAfterLocation(false);
    setDrawer(null);
    if (previewAfterLocation) void send("preview order", undefined, undefined, "preview");
    else announceCart("Delivery location updated");
  }

  async function confirmDeliveryCity() {
    if (!profile || !SUPPORTED_CITIES.includes(locationCity)) return;
    let saved = false;
    const cityChanged = profile.city !== locationCity;
    setLocationLoading("city");
    await commerce(async () => {
      const updated = await api<Profile>("profile", "PUT", {
        ...profile,
        city: locationCity,
        ...(cityChanged ? { latitude: null, longitude: null } : {}),
      });
      setProfile(updated);
      saved = true;
    });
    setLocationLoading(null);
    if (!saved) return;
    if (cityChanged) newChat();
    setPreviewAfterLocation(false);
    setDrawer(null);
    announceCart("Delivery city updated");
  }

  function orderAction(id: string, cancel = false) {
    if (!/^[a-f0-9]{32}$/.test(id)) return;
    void commerce(async () => {
      if (cancel) await api<Order>(`orders/${id}/cancel`, "POST");
      setSelectedOrder(await api<Order>(`orders/${id}`));
      setOrders(await api<OrderSummary[]>("orders"));
    });
  }

  function openOrders(id?: string) {
    if (!profile) { setAuthDialogOpen(true); return; }
    if (working.current) return;
    setDrawer(null);
    setError("");
    setPanel("orders");
    setSelectedOrder(null);
    setOrderFilter("all");
    void commerce(async () => {
      setOrders(await api<OrderSummary[]>("orders"));
      if (id) setSelectedOrder(await api<Order>(`orders/${id}`));
    });
  }

  function changeQuantity(id: string, quantity: number) {
    void commerce(async () => {
      setCart(await api<Cart>(`cart/items/${id}`, "PUT", { quantity }));
      setReview(null);
      announceCart(quantity ? "Cart updated" : "Item removed");
    });
  }

  function clearCart() {
    void commerce(async () => {
      await api("cart", "DELETE");
      setCart(await api<Cart>("cart"));
      setReview(null);
      announceCart("Cart cleared");
    });
  }

  function rememberThread() {
    if (!turns.length || !conversationId || expired) return;
    setThreads(previous => [{ title: turns[0].message, turns, id: conversationId },
      ...previous.filter(item => item.id !== conversationId)].slice(0, 8));
  }

  const historyThreads = conversationId && turns.length
    ? [{ id: conversationId, title: turns[0].message, turns }, ...threads.filter(t => t.id !== conversationId)]
    : threads;

  function openThread(thread: Thread) {
    if (thread.id !== conversationId) {
      rememberThread();
      setExpired(false); setRetry(""); setTurns(thread.turns); setConversationId(thread.id);
      setError(""); setDraft(""); setReview(null);
    }
    setDrawer(null); setPanel(null);
    requestAnimationFrame(() => input.current?.focus());
  }

  async function deleteThread(thread: Thread) {
    if (!thread.id || working.current || !window.confirm("Delete this conversation and its messages?")) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      await api(`chat/${thread.id}`, "DELETE");
      setThreads(previous => previous.filter(item => item.id !== thread.id));
      if (thread.id === conversationId) {
        setConversationId(null); setTurns([]); setDraft(""); setRetry(""); setExpired(false); setReview(null);
      }
    } catch (cause) {
      fail(cause);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function newChat() {
    if (working.current) return;
    rememberThread();
    setExpired(false); setRetry("");
    setDrawer(null); setPanel(null); setConversationId(null); setTurns([]); setDraft(""); setError("");
    requestAnimationFrame(() => input.current?.focus());
  }

  function openPanel(section: Panel) {
    if (!profile) { setAuthDialogOpen(true); return; }
    setError("");
    setDrawer(null);
    setPanel(section);
  }

  const currentQuote = review?.quote;
  const confirmation = review?.confirmation;
  const showError = error && <ErrorState message={error} />;
  const count = cart?.items.reduce((total, item) => total + item.quantity, 0) ?? 0;
  const visibleOrders = orders.filter(order => orderFilter === "all" ||
    (orderFilter === "active" ? activeOrderStatuses.includes(order.status) : !activeOrderStatuses.includes(order.status)));
  const city = profile?.city;
  const diet = profile?.diet === "jain" ? "Jain" : "Vegetarian";
  const startingBudget = Math.min(300, (profile?.budget_paise ?? 30000) / 100);
  const ideas = [
    { name: `${diet} dishes under ₹${startingBudget}`, prompt: `Find ${diet} dishes under ₹${startingBudget}${city ? ` in ${city}` : ""}`, image: "thali" },
    { name: city ? "Lunch for my preferences" : "Explore restaurants in Pune", prompt: city ? "Suggest lunch matching my food preferences" : "Show restaurants in Pune", image: "street" },
    ...(profile && city && profile.latitude !== null && profile.longitude !== null
      ? [{ name: "Restaurants near my delivery location", prompt: "Show restaurants near my delivery location", image: "dosa" }] : []),
    { name: "View my cart", prompt: "view my cart", image: "bowl" },
  ];
  if (restoredSession !== "ready") return <main className="account-page" role="status">
    <h1>{restoredSession === "checking" || !profile ? "Verifying your session" : "Twiggy Genie is temporarily unavailable"}</h1>
    <p>{restoredSession === "checking" || !profile ? "Please wait while we verify your account." : "We couldn’t verify your session. Refresh to try again."}</p>
  </main>;
  const cartContent = <>
    {busy && !responding && <p role="status" className="cart-status">Updating workspace...</p>}
    {!loaded ? <p role="status">Loading cart...</p> : <Ticket cart={cart} busy={busy}
      onPreview={() => {
        if (expired) {
          setError("Start a new chat before requesting a fresh preview.");
          return;
        }
        if (profile && (profile.latitude == null || profile.longitude == null)) {
          setError("");
          setPreviewAfterLocation(true);
          setDrawer("location");
          return;
        }
        void send("preview order", undefined, undefined, "preview");
      }} onClear={clearCart} onQuantity={changeQuantity} />}
  </>;
  const navigation = <nav aria-label="Workspace" className="nav">
    <Button className="new-chat" aria-label="Start a new conversation" onClick={newChat} disabled={busy}><Icon name="plus" /><span>New conversation</span></Button>
    <Button className="nav-item" aria-label="Manage conversation history" data-active={panel === "history"} onClick={() => openPanel("history")}><Icon name="chat" /><span>Manage conversations</span></Button>
  </nav>;
  const conversationList = <section className="recent" aria-label="Conversation history">
    <h2>Conversation history</h2>
    {historyThreads.length > 0 ? historyThreads.slice(0, 8).map(thread =>
      <Button key={thread.id} disabled={busy} aria-current={thread.id === conversationId ? "true" : undefined}
        onClick={() => openThread(thread)}>
        <span>{thread.title}</span><Icon name="arrow" size={15} />
      </Button>
    ) : <p className="recent-empty">Your chats will appear here after Genie replies.</p>}
  </section>;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft);
  }

  return <div className={`workspace ${sidebarCollapsed ? "is-collapsed" : ""}`}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="app-header">
      <div className="header-start">
        <Button className="icon-button mobile-only" aria-label="Open navigation" aria-haspopup="dialog" onClick={() => setDrawer("nav")}><Icon name="menu" /></Button>
        <Brand />
        <Button className="location-button" onClick={() => openLocationDialog()}
          aria-label={profile?.city ? `Delivery location, ${profile.city}` : "Set delivery location"}>
          <Icon name="location" size={17} /><span><small>Deliver to</small><strong>{profile?.city ?? "Choose location"}</strong></span><Icon name="down" size={15} />
        </Button>
      </div>
      <nav className="top-nav desktop-only" aria-label="Main navigation">
        <Button className="top-link" aria-current={panel === null ? "page" : undefined} onClick={newChat}>Discover</Button>
        <Button className="top-link" aria-current={panel === "orders" ? "page" : undefined} onClick={() => openOrders()}>My Orders</Button>
      </nav>
      <div className="header-actions">
        <Button ref={cartButton} className="icon-button desktop-only" aria-label={cartVisible ? "Hide cart" : "Show cart"}
          aria-expanded={cartVisible} onClick={() => profile ? setCartVisible(!cartVisible) : setAuthDialogOpen(true)}><Icon name="cart" />{!cartVisible && count > 0 && <Badge>{count}</Badge>}</Button>
        <Button className="icon-button mobile-only" aria-label={`Open cart, ${count} items`} aria-haspopup="dialog"
          onClick={() => profile ? setDrawer("cart") : setAuthDialogOpen(true)}><Icon name="cart" />{count > 0 && <Badge>{count}</Badge>}</Button>
        <Button className="account-button" aria-label="Profile" aria-haspopup="dialog" onClick={() => openPanel("account")}><Icon name="user" size={17} />
          <span className="desktop-only">Profile</span></Button>
      </div>
    </header>
    <aside className="sidebar"><div className="sidebar-content">
      <div className="sidebar-heading"><h2>Workspace</h2><Button className="icon-button collapse-sidebar" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}><Icon name="panel" size={18} /></Button></div>
      {navigation}
      {conversationList}
    </div></aside>
    <div className="workspace-body">
      <div className={`workspace-columns ${cartVisible ? "with-cart" : ""}`}>
        <main id="main-content" tabIndex={-1} className="chat">
          <div className="chat-scroll">
          {!turns.length ? <section className="welcome" aria-labelledby="welcome-title">
            <div className="hero">
              <div className="hero-copy">
                <h1 id="welcome-title">{city ? `What sounds good in ${city}?` : "What are you craving?"}</h1>
                <p>Ask Genie for a dish, a cuisine, or a meal that fits your budget.</p>
                {profile && (profile.diet !== "any" || profile.budget_paise !== null) && <div className="hero-preferences" aria-label="Saved food preferences">
                  {profile.diet !== "any" && <span><Icon name="leaf" size={16} />{profile.diet === "jain" ? "Jain" : "Vegetarian"}</span>}
                  {profile.budget_paise !== null && <span><Icon name="wallet" size={16} />{rupees(profile.budget_paise)} budget</span>}
                </div>}
              </div>
              <div className="hero-image" aria-hidden="true" />
            </div>
            <h2 className="suggestion-title">Try asking Genie</h2>
            <div className="suggestions">
              {ideas.map(idea => <Button key={idea.name} className={`idea idea-${idea.image}`} onClick={() => {
                setDraft(idea.prompt);
                input.current?.focus();
              }}>
                <span className="idea-image" aria-hidden="true" />
                <span className="idea-label"><span><strong>{idea.name}</strong>{city && idea.image !== "bowl" && <small>{city}</small>}</span><Icon name="arrow" size={17} /></span>
              </Button>)}
            </div>
          </section> : <section className="thread" aria-label="Conversation">
            <h1 className="thread-heading">Your conversation</h1>
            <div role="log" aria-label="Messages">
              {turns.map((turn, index) => {
                const history = turns.slice(0, index + 1);
                const venues = history.flatMap(item => item.reply?.restaurants ?? []);
                const menuCommand = /^show the menu for (R\d{3})$/i.exec(turn.message);
                const addCommand = /^add one (D\d{4})$/i.exec(turn.message);
                const venueName = venues.findLast(item => item.id === menuCommand?.[1])?.name;
                const dishName = history.flatMap(item => item.reply?.dishes ?? [])
                  .findLast(item => item.id === addCommand?.[1])?.name;
                const message = venueName ? `Show the menu for ${venueName}` :
                  dishName ? `Add one ${dishName} to my cart` : turn.message;
                const wantsRestaurants = /\b(?:restaurants?|places to eat|where (?:can|should) i eat)\b/i.test(turn.message);
                const isSearch = !!turn.reply?.restaurants.length;
                const addDish = (dish: Reply["dishes"][number]) =>
                  void send(`add one ${dish.id}`, undefined, `Add one ${dish.name} to my cart`, "add");
                const dishCards = (wantsRestaurants || turn.reply?.comparison?.length ? [] : turn.reply?.dishes ?? []).map(dish => {
                    const restaurant = venues.findLast(item => item.id === dish.restaurant_id);
                    return <DishCard key={dish.id} dish={dish} restaurant={restaurant}
                      disabled={busy || expired}
                      onMenu={restaurant && isSearch ? () =>
                        void send(`show the menu for ${restaurant.id}`, undefined, `Show the menu for ${restaurant.name}`, "menu") : undefined}
                      onAdd={() => addDish(dish)} />;
                });
                return <article key={index} className="turn" ref={index === turns.length - 1 ? latestTurn : undefined}>
                <p className="user-message">{message}</p>
                {(turn.reply || (pending && index === turns.length - 1)) && <div className="assistant-message">
                  <span className="brand-mark"><Icon name="spark" size={17} /></span>
                  <div>
                    <strong className="assistant-name">Genie</strong>
                    {turn.reply ? <>
                      {!turn.reply.error && <p>{turn.reply.comparison?.length ? comparisonSummary(turn.reply.comparison) : turn.reply.assistant_response}</p>}
                      {turn.reply.error && <ErrorState message={turn.reply.error} />}
                      {!!turn.reply.comparison?.length && <DishComparison dishes={turn.reply.comparison} restaurants={venues} disabled={busy || expired} onAdd={addDish} />}
                      {turn.reply.meal_plan && <MealProposal plan={turn.reply.meal_plan} />}
                      {dishCards.length > 0 && <section className="recommendations" aria-label="Recommended dishes">
                        <h3>{turn.reply.tools_executed?.includes("get_menu") ? "Menu" : "Recommended dishes"}</h3>
                        <div className="results">{dishCards.slice(0, 3)}</div>
                        {dishCards.length > 3 && <details className="more-dishes">
                          <summary><span>Show {dishCards.length - 3} more dishes</span><span>Show fewer dishes</span></summary>
                          <div className="results">{dishCards.slice(3)}</div>
                        </details>}
                      </section>}
                      {wantsRestaurants && !!turn.reply.restaurants.length && (() => {
                        const restaurantCards = turn.reply.restaurants.map(restaurant =>
                          <RestaurantCard key={restaurant.id} restaurant={restaurant}
                            matchingDish={turn.reply?.dishes.find(dish => dish.restaurant_id === restaurant.id)}
                            disabled={busy || expired}
                            onMenu={() => void send(`show the menu for ${restaurant.id}`, undefined, `Show the menu for ${restaurant.name}`, "menu")} />);
                        return <section className="recommendations" aria-label="Matching restaurants">
                          <h3>Restaurants</h3>
                          <div className="results restaurant-results">{restaurantCards.slice(0, 3)}</div>
                          {restaurantCards.length > 3 && <details className="more-dishes">
                            <summary><span>Show {restaurantCards.length - 3} more restaurants</span><span>Show fewer restaurants</span></summary>
                            <div className="results restaurant-results">{restaurantCards.slice(3)}</div>
                          </details>}
                        </section>;
                      })()}
                      {!turn.reply.error && !turn.reply.meal_plan && !turn.reply.dishes.length &&
                        turn.reply.tools_executed?.some(tool => tool === "search_restaurants" || tool === "get_menu") &&
                        <p className="recommendation-empty">Try changing your budget, city, or food preferences.</p>}
                      {!!turn.reply.cart && turn.reply.tools_executed?.includes("add_to_cart") &&
                        <p className="card-confirmation" role="status">Cart updated.</p>}
                      {turn.reply.order_preview && <p>Order preview {rupees(turn.reply.order_preview.total_paise)}, {turn.reply.order_preview.eta_minutes} min</p>}
                      {turn.reply.order && <p className="order-note">Order {turn.reply.order.status.toLowerCase()} · <button
                        type="button" onClick={() => openOrders(turn.reply?.order?.order_id)}>View order</button></p>}
                      {index === turns.length - 1 && !expired && !!turn.reply.suggestions?.length &&
                        <div className="chat-suggestions" role="group" aria-label="Suggested follow-ups">
                          {turn.reply.suggestions.map(prompt => {
                            const venue = turn.reply?.meal_plan?.restaurant ?? turn.reply?.restaurants.find(r => prompt === `Show the menu for ${r.id}`);
                            if (!venue && !["Compare the first two dishes", "Something cheaper", "Show more options", "Plan a meal for two within my budget"].includes(prompt)) return null;
                            const label = venue ? `View menu at ${venue.name}` : prompt;
                            return <Button key={prompt} disabled={busy} onClick={() => void send(venue ? `Show the menu for ${venue.id}` : prompt, undefined, label, venue ? "menu" : "chat")}>
                              {label}
                            </Button>;
                          })}
                        </div>}
                    </> : pending && <p className="genie-thinking" role="status">
                      <LoaderCircle size={15} strokeWidth={1.75} aria-hidden="true" />
                      {pendingLabels[pending]}…
                    </p>}
                  </div>
                </div>}
              </article>;
              })}
            </div>
          </section>}
          </div>
          <div className="composer-area">
            {panel === null && showError}
            {expired && <p role="status">Conversation expired. <Button onClick={newChat}>Start a new chat</Button></p>}
            {retry && <Button disabled={busy} onClick={() => void send(retry)}>Retry viewing cart</Button>}
            <form className="composer" onSubmit={submit} aria-busy={responding}>
              <Icon name="spark" size={18} />
              <textarea className="input" rows={1} ref={input} aria-label="Message Genie" aria-describedby="composer-help" maxLength={1000} value={draft} disabled={expired}
                onKeyDown={event => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="What are you craving?" onChange={event => setDraft(event.target.value)} />
              <Button className="dictate" aria-label={listening ? "Stop listening" : "Start voice input"}
                aria-pressed={listening} disabled={busy || expired || !loaded || (!listening && draft.length >= 1000)}
                onClick={dictate}>
                {listening ? <Square size={16} fill="currentColor" /> : <Mic size={19} />}
              </Button>
              <Button className="send" type="submit" aria-label={responding ? "Sending message" : "Send message"} disabled={busy || expired || !draft.trim() || !loaded}><Icon name="up" size={20} /></Button>
            </form>
            <p id="composer-help"><span className="desktop-only">Enter to send <span aria-hidden="true"> / </span> Shift+Enter for a new line</span><span role="status">{voiceStatus || (listening ? "Listening…" : "Orders are simulated")}</span></p>
          </div>
        </main>
        {cartVisible && <aside className="cart-panel" aria-labelledby="cart-title">
          <div className="cart-stack">
            <div className="cart-heading"><h2 id="cart-title"><Icon name="cart" size={22} />Your cart <Badge>{count}</Badge></h2>
              <Button className="icon-button" aria-label="Collapse cart" onClick={() => {
                setCartVisible(false); cartButton.current?.focus();
              }}><Icon name="panel" size={18} /></Button>
            </div>
            <div className="cart-content">{drawer !== "cart" && drawer !== "review" && showError}{cartContent}</div>
          </div>
        </aside>}
      </div>
    </div>
    <Drawer title="Twiggy Genie" className="nav-drawer" icon={<Icon name="spark" size={18} />} side="left" open={drawer === "nav"} onClose={() => setDrawer(null)}>
      <div className="drawer-body nav-drawer-body">
        {navigation}
        {conversationList}
        <section className="nav-drawer-links" aria-label="Account and orders">
          <Button className="nav-item" onClick={() => openLocationDialog()}><Icon name="location" size={18} /><span>{city ? `Delivering to ${city}` : "Set delivery location"}</span></Button>
          <Button className="nav-item" onClick={() => openOrders()}><Icon name="orders" size={18} /><span>My Orders</span></Button>
          <Button className="nav-item" onClick={() => openPanel("account")}><Icon name="user" size={18} /><span>Profile & preferences</span></Button>
        </section>
      </div>
    </Drawer>
    <nav className="bottom-nav" aria-label="Quick navigation">
      <Button aria-current={drawer === null && panel === null ? "page" : undefined} onClick={() => { setDrawer(null); setPanel(null); input.current?.focus(); }}><Icon name="chat" /><span>Chat</span></Button>
      <Button aria-current={drawer === "cart" ? "page" : undefined} aria-label={count > 0 ? `Cart, ${count} items` : "Cart"} onClick={() => profile ? setDrawer("cart") : setAuthDialogOpen(true)}><span className="bottom-nav-icon"><Icon name="cart" />{count > 0 && <Badge>{count}</Badge>}</span><span>Cart</span></Button>
      <Button aria-current={panel === "orders" ? "page" : undefined} onClick={() => openOrders()}><Icon name="orders" /><span>Orders</span></Button>
      <Button aria-current={panel === "account" ? "page" : undefined} onClick={() => openPanel("account")}><Icon name="user" /><span>Profile</span></Button>
    </nav>
    <Drawer title="Your cart" className="cart-drawer" open={drawer === "cart"} onClose={() => setDrawer(null)}>
      <div className="drawer-body">{showError}{cartContent}</div>
    </Drawer>
    <Dialog title="Where should we deliver?" className="location-dialog" icon={<Icon name="location" size={22} />}
      open={drawer === "location"} onClose={() => {
      if (!busy) { setDrawer(null); setPreviewAfterLocation(false); }
    }}>
      <section className="location-content" aria-busy={busy}>
        <p className="location-copy">Choose your delivery city, or share your current location to check nearby delivery options.</p>
        {showError}
        <Button className="location-current" disabled={busy} onClick={() => void requestCurrentDeliveryLocation()}>
          <Icon name="location" size={18} />{locationLoading === "current" ? "Getting your location..." : "Use my current location"}
        </Button>
        <div className="location-divider" role="separator" aria-label="or choose manually"><span>or choose manually</span></div>
        <label className="location-label" htmlFor="delivery-city">Delivery city</label>
        <select id="delivery-city" className="input location-select" value={locationCity} disabled={busy}
          onChange={event => { setLocationCity(event.target.value); setError(""); }}>
          <option value="" disabled>Select a supported city</option>
          {SUPPORTED_CITIES.map(city => <option key={city} value={city}>{city}</option>)}
        </select>
        {locationLoading && <p className="location-status" role="status" aria-live="polite">
          {locationLoading === "current" ? "Checking your location and saving it..." : "Saving your delivery city..."}
        </p>}
        <Button className="location-confirm" disabled={busy || !SUPPORTED_CITIES.includes(locationCity)}
          onClick={() => void confirmDeliveryCity()}>Confirm location</Button>
      </section>
    </Dialog>
    <Dialog title="Review your order" className="order-review" open={drawer === "review"} onClose={() => { setDrawer(null); setReview(null); }}>
      {showError}
      {busy && <p role="status">Checking your confirmation...</p>}
      {currentQuote && confirmation && <section className="review-details" aria-label="Order confirmation">
        <ul className="ticket-lines">{currentQuote.items.map(item => <li key={item.dish_id}>
          <DishPhoto name={item.name} compact />
          <span>{item.name}<small>Qty {item.quantity}</small></span><strong>{rupees(item.line_total_paise)}</strong>
        </li>)}</ul>
        <Totals cart={currentQuote} />
        <div className="delivery"><Icon name="clock" /><span>Estimated delivery <strong>{currentQuote.eta_minutes} min</strong></span></div>
        <p>{confirmation === "confirm high-value order"
          ? "This simulated order exceeds ₹2,000. Confirm the total again to place it."
          : currentQuote.requires_high_value_confirmation
            ? "This simulated order will require a second confirmation."
            : "Confirm this preview to place a simulated order."}</p>
        <small>Quote expires {new Date(currentQuote.expires_at * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small>
        <Button className="action" disabled={busy || expired} onClick={() => void send(confirmation, currentQuote.preview_id, undefined, "confirm")}>
          {confirmation === "confirm high-value order" ? "Confirm high-value order" : "Confirm order"}
        </Button>
      </section>}
      <Button className="back-to-cart" disabled={busy} onClick={() => { setDrawer("cart"); setReview(null); }}>Back to cart</Button>
    </Dialog>
    <Dialog title="Profile & preferences" className="profile-dialog" icon={<Icon name="user" size={20} />}
      open={panel === "account"} onClose={() => setPanel(null)}>
      {panel === "account" && profile && <ProfileForm profile={profile} disabled={busy}
        onSave={updated => { setProfile(updated); newChat(); }}
        onChangeLocation={() => openLocationDialog()}
        onSessionEnded={expireSession}
        onSignOut={async () => {
          await api("auth/logout", "POST"); clearAccount(); setAuthDialogOpen(true); window.location.replace("/");
        }} />}
    </Dialog>
    <Dialog title="Conversations" open={panel === "history"} onClose={() => setPanel(null)}>
      <div className="history-list">
        {error && <ErrorState message={error} />}
        {historyThreads.length ? historyThreads.map(thread => <div className="history-row" key={thread.id}>
          <Button disabled={busy} onClick={() => openThread(thread)}>{thread.title}</Button>
          <Button disabled={busy} aria-label={`Delete conversation: ${thread.title}`} onClick={() => void deleteThread(thread)}>Delete</Button>
        </div>) : <EmptyState icon={<Icon name="chat" />} title="No conversations yet"
          description="Your chats will appear here after Genie replies." />}
      </div>
    </Dialog>
    <Dialog title="Orders" className="orders-dialog" open={panel === "orders"} onClose={() => setPanel(null)}>
      <div className="orders-content">
        {showError}
        {busy && !selectedOrder && <div className="order-loading" role="status" aria-label="Loading your orders">
          <Skeleton /><Skeleton /></div>}
        {selectedOrder ? <article className="order-detail">
          <Button className="order-back" disabled={busy} onClick={() => { setSelectedOrder(null); setError(""); }}>Back to orders</Button>
          <section className={`order-status-hero tone-${orderTone(selectedOrder.status)}`} aria-label={`Order status: ${selectedOrder.status}`}>
            <span className="order-status-icon"><Icon name={orderIcon(selectedOrder.status)} size={23} /></span>
            <div><small>Current status</small><h3>{selectedOrder.status}</h3>
              {selectedOrder.placed_at != null && <time dateTime={new Date(selectedOrder.placed_at * 1000).toISOString()}>
                Placed {new Date(selectedOrder.placed_at * 1000).toLocaleString()}
              </time>}
            </div>
          </section>
          <div className="order-detail-meta">
            <div className="order-reference"><span>Order #{selectedOrder.order_id.slice(0, 8).toUpperCase()}</span>
              <details><summary>Full order ID</summary><code>{selectedOrder.order_id}</code></details>
            </div>
            {selectedOrder.estimated_delivery_at != null && activeOrderStatuses.includes(selectedOrder.status) &&
              <p><Icon name="clock" size={16} /> Estimated delivery {new Date(selectedOrder.estimated_delivery_at * 1000).toLocaleString()}</p>}
          </div>
          {selectedOrder.cart && <section className="order-detail-section" aria-labelledby="order-items-title">
            <h3 id="order-items-title">Your order</h3>
            <ul className="order-detail-items">{selectedOrder.cart.items.map(item => <li key={item.dish_id}>
              <DishPhoto name={item.name} compact />
              <span className="order-item-copy"><strong>{item.name}</strong><small>Qty {item.quantity} · {rupees(item.unit_price_paise)} each</small></span>
              <strong className="order-item-total">{rupees(item.line_total_paise)}</strong>
            </li>)}</ul>
            <Totals cart={selectedOrder.cart} />
          </section>}
          {!!selectedOrder.history?.length && <section className="order-detail-section" aria-labelledby="order-timeline-title">
            <h3 id="order-timeline-title">Tracking history</h3>
            <ol className="order-timeline">{selectedOrder.history.map(event => <li key={event.status} data-tone={orderTone(event.status)}>
              <span className="timeline-icon"><Icon name={orderIcon(event.status)} size={16} /></span>
              <div><strong>{event.status}</strong><time dateTime={new Date(event.timestamp * 1000).toISOString()}>
                {new Date(event.timestamp * 1000).toLocaleString()}
              </time></div>
            </li>)}</ol>
          </section>}
          <div className="order-actions">
            {activeOrderStatuses.includes(selectedOrder.status) && <Button disabled={busy}
              onClick={() => orderAction(selectedOrder.order_id)}>Refresh tracking</Button>}
            {selectedOrder.status === "Confirmed" && <Button className="order-cancel" disabled={busy} onClick={() => {
              if (window.confirm("Cancel this simulated order?")) orderAction(selectedOrder.order_id, true);
            }}>Cancel order</Button>}
          </div>
        </article> : <>
          <div className="order-history-heading"><div><h3>Your orders</h3><p>Track recent orders and revisit past meals.</p></div>
            {!busy && <span>{orders.length} {orders.length === 1 ? "order" : "orders"}</span>}
          </div>
          {!busy && <div className="order-filters" role="group" aria-label="Filter orders">
            {(["all", "active", "past"] as const).map(filter => <Button key={filter}
              aria-pressed={orderFilter === filter} onClick={() => setOrderFilter(filter)}>
              {filter === "all" ? "All" : filter === "active" ? "Active" : "Past"}
            </Button>)}
          </div>}
          {!busy && !error && !orders.length && <EmptyState icon={<Icon name="orders" />} title="No orders yet"
            description="Your orders will appear here after you place one." />}
          {!busy && !!orders.length && !visibleOrders.length && <EmptyState icon={<Icon name="orders" />} title={`No ${orderFilter} orders`}
            description="Try another order filter to see more of your history." />}
          {visibleOrders.map(order => <article className="order-history-card" key={order.order_id}>
            <div className="history-card-top"><div className="order-reference"><strong>Order #{order.order_id.slice(0, 8).toUpperCase()}</strong>
                <small><time dateTime={new Date(order.placed_at * 1000).toISOString()}>{new Date(order.placed_at * 1000).toLocaleString()}</time></small>
              </div>
              <span className={`order-status-pill tone-${orderTone(order.status)}`}><Icon name={orderIcon(order.status)} size={15} />{order.status}</span>
            </div>
            <details className="history-full-id"><summary>Full order ID</summary><code>{order.order_id}</code></details>
            <ul className="history-item-preview">{order.items.slice(0, 3).map(item => <li key={item.dish_id}>
              <DishPhoto name={item.name} compact />
              <span><strong>{item.name}</strong><small>Qty {item.quantity}</small></span>
            </li>)}</ul>
            {order.items.length > 3 && <p className="history-more-items">+{order.items.length - 3} more items</p>}
            <div className="history-card-bottom"><strong className="history-total">{rupees(order.total_paise)}</strong>
              <Button disabled={busy} onClick={() => orderAction(order.order_id)}>
                {activeOrderStatuses.includes(order.status) ? "Track order" : "View details"}
              </Button>
            </div>
          </article>)}
        </>}
      </div>
    </Dialog>
    <DemoAccessDialog register={register} open={authDialogOpen} onClose={() => setAuthDialogOpen(false)} />
    {toast && <div className="cart-toast" role="status" aria-live="polite">{toast}</div>}
  </div>;
}
