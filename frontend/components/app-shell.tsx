"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Badge, Button, Dialog, Drawer, EmptyState, ErrorState, Input } from "./ui";
import { Icon } from "./icon";
import { AccountForm, ProfileForm } from "./account";
import { api, ApiError, rupees, type Cart, type Order, type Profile, type Reply } from "./genie-api";

const ideas = [
  { name: "Vegetarian favourites", note: "Pune", prompt: "Find vegetarian food in Pune", image: "thali" },
  { name: "Street food under ₹350", note: "Mumbai", prompt: "Find street food in Mumbai under ₹350", image: "street" },
  { name: "Something Jain", note: "Bengaluru", prompt: "Find Jain food in Bengaluru", image: "bowl" },
];

type Turn = { message: string; reply?: Reply };
type Panel = "account" | "orders" | "history";
type Thread = { title: string; turns: Turn[]; id: string | null };

function Brand() {
  return <span className="brand"><span className="brand-mark"><Icon name="spark" size={20} /></span><span>Twiggy <span className="brand-second">Genie</span></span></span>;
}

const dishPhotos: [RegExp, string][] = [
  [/\bdosa\b/i, "idea-dosa"], [/\bpav bhaji\b/i, "idea-street"], [/\b(?:veg|vegetable) thali\b/i, "idea-thali"],
  [/\bpaneer\b.*\bbowl\b/i, "genie-bowl"], [/\bveg manchurian\b/i, "dish-manchurian"],
  [/\baloo paratha\b/i, "dish-paratha"], [/\bpeanut chikki\b/i, "dish-chikki"],
  [/\brava upma\b/i, "dish-upma"], [/\bveg hakka noodles\b/i, "dish-noodles"], [/\bgulab jamun\b/i, "dish-jamun"],
];

function DishPhoto({ name, compact = false }: { name: string; compact?: boolean }) {
  const image = dishPhotos.find(([pattern]) => pattern.test(name))?.[1];
  return <span aria-hidden="true" className={`dish-photo ${compact ? "dish-thumb" : ""}`}
    style={image ? { backgroundImage: `url("/${image}.webp")` } : undefined}>
    {!image && <Icon name="orders" size={compact ? 21 : 32} />}
  </span>;
}

function Totals({ cart }: { cart: Cart }) {
  return <dl className="ticket-summary">
    <div><dt>Subtotal</dt><dd>{rupees(cart.subtotal_paise)}</dd></div>
    <div><dt>Fees and tax</dt><dd>{rupees(cart.delivery_fee_paise + cart.platform_fee_paise + cart.tax_paise)}</dd></div>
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
      </div>
    </li>)}</ul>
    <Totals cart={cart} />
    <Button className="action" disabled={busy} onClick={onPreview}>Preview order</Button>
    <Button className="clear" disabled={busy} onClick={onClear}>Clear cart</Button>
  </> : <EmptyState icon={<Icon name="cart" size={27} />} title="Your cart is empty"
    description="Add a dish from your conversation to start an order." />;
}

export function AppShell() {
  const [draft, setDraft] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [onboarding, setOnboarding] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [cart, setCart] = useState<Cart | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [lookup, setLookup] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [drawer, setDrawer] = useState<"nav" | "cart" | "review" | null>(null);
  const [cartVisible, setCartVisible] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const latestTurn = useRef<HTMLElement>(null);
  const working = useRef(false);
  const cartButton = useRef<HTMLButtonElement>(null);

  async function loadAccount() {
    const [preferences, currentCart] = await Promise.all([api<Profile>("profile"), api<Cart>("cart")]);
    setProfile(preferences);
    setCart(currentCart);
  }

  useEffect(() => {
    api<{ has_session: boolean }>("session").then(({ has_session }) => {
      if (has_session) return loadAccount();
    }).catch(cause => {
      if (cause instanceof ApiError && cause.status === 401) {
        setError("Your session has expired. Sign in again.");
      } else setError("Could not load your account. Try signing in again.");
    }).finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (turns.length) latestTurn.current?.scrollIntoView({ block: "nearest" });
  }, [turns, busy]);

  function remember(order: Order) {
    setOrders(previous => [order, ...previous.filter(item => item.order_id !== order.order_id)]);
  }

  function clearAccount() {
    setProfile(null); setOnboarding(false); setCart(null); setOrders([]); setThreads([]); setTurns([]);
    setConversationId(null); setDraft(""); setLookup(""); setDrawer(null);
  }

  function expireSession() {
    clearAccount();
    setError("Your session has expired. Sign in again.");
    setPanel("account");
  }

  function fail(cause: unknown) {
    if (cause instanceof ApiError && cause.status === 401) {
      expireSession();
      return;
    }
    setError(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
    if (cause instanceof ApiError && cause.status === 404) setConversationId(null);
  }

  async function send(message: string, previewId?: string, keepCart = false) {
    const text = message.trim();
    if (!text || working.current || !loaded) return;
    if (!profile) { setDraft(text); setDrawer(null); setPanel("account"); return; }
    working.current = true;
    setBusy(true);
    setError("");
    if (!keepCart && !previewId) setDrawer(null);
    setTurns(previous => [...previous, { message: text }]);
    setDraft("");
    try {
      const reply = await api<Reply>("chat", "POST", {
        message: text, ...(conversationId ? { conversation_id: conversationId } : {}), ...(previewId ? { preview_id: previewId } : {}),
      });
      setConversationId(reply.conversation_id);
      setTurns(previous => [...previous.slice(0, -1), { message: text, reply }]);
      if (reply.cart) setCart(reply.cart);
      if (keepCart && !reply.cart) setError(reply.error ?? reply.assistant_response);
      if (reply.order_preview && reply.confirmation_required) setDrawer("review");
      else if (previewId) {
        setDrawer(null);
        if (reply.error) setError(reply.error);
      }
      if (reply.order) {
        remember(reply.order);
        if (previewId && !reply.confirmation_required) setCart(await api<Cart>("cart"));
      }
    } catch (cause) {
      fail(cause);
      if (previewId) setDrawer(null);
      if (!(cause instanceof ApiError && cause.status === 401) &&
        !previewId && !/^(add|cancel|place|confirm|make|set|change)\b/i.test(text)) setDraft(text);
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function orderAction(id: string, cancel = false) {
    if (working.current || !/^[a-f0-9]{32}$/.test(id)) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      remember(await api<Order>(`orders/${id}${cancel ? "/cancel" : ""}`, cancel ? "POST" : "GET"));
    } catch (cause) { fail(cause); } finally {
      working.current = false;
      setBusy(false);
    }
  }

  async function clearCart() {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      await api("cart", "DELETE");
      setCart(null);
      setTurns(previous => previous.map(turn => turn.reply?.order_preview
        ? { ...turn, reply: { ...turn.reply, order_preview: null, confirmation_required: null } } : turn));
    } catch (cause) { fail(cause); } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function rememberThread() {
    if (!turns.length || !conversationId) return;
    setThreads(previous => [{ title: turns[0].message, turns, id: conversationId },
      ...previous.filter(item => item.id !== conversationId)].slice(0, 8));
  }

  function newChat() {
    if (working.current) return;
    rememberThread();
    setDrawer(null); setPanel(null); setConversationId(null); setTurns([]); setDraft(""); setError("");
    requestAnimationFrame(() => input.current?.focus());
  }

  function openPanel(section: Panel) {
    setError("");
    setDrawer(null);
    setPanel(section);
  }

  const lastReply = turns.at(-1)?.reply ?? (busy && drawer === "review" ? turns.at(-2)?.reply : undefined);
  const currentQuote = lastReply?.order_preview;
  const confirmation = lastReply?.confirmation_required;
  const showError = error && <ErrorState message={error} />;
  const count = cart?.items.reduce((total, item) => total + item.quantity, 0) ?? 0;
  const latestDishes = turns.findLastIndex(turn => !!turn.reply?.dishes.length);
  const cartContent = <Ticket cart={cart} busy={busy} onPreview={() => void send("preview order")} onClear={() => void clearCart()}
    onQuantity={(id, quantity) => void send(`set ${id} to ${quantity}`, undefined, true)} />;
  const navigation = <nav aria-label="Workspace" className="nav">
    <Button className="new-chat" onClick={newChat} disabled={busy}><Icon name="plus" />New chat</Button>
    <Button className="nav-item" onClick={() => openPanel("history")}><Icon name="chat" />Conversations</Button>
    <Button className="nav-item" onClick={() => openPanel("orders")}><Icon name="orders" />Orders</Button>
    <Button className="nav-item" onClick={() => openPanel("account")}><Icon name="user" />Profile</Button>
  </nav>;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft);
  }

  return <div className="workspace">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar"><Brand />{navigation}
      {threads.length > 0 && <section className="recent"><h2>Recent conversations</h2>
        {threads.slice(0, 4).map(thread => <Button key={thread.id} disabled={busy} onClick={() => {
          rememberThread(); setTurns(thread.turns); setConversationId(thread.id); setError(""); setDraft("");
        }}>{thread.title}</Button>)}
      </section>}
    </aside>
    <div className="workspace-body">
      <header className="app-header">
        <div className="header-start">
          <Button className="icon-button mobile-only" aria-label="Open navigation" aria-haspopup="dialog" onClick={() => setDrawer("nav")}><Icon name="menu" /></Button>
          <div className="mobile-only"><Brand /></div>
          <span className="desktop-only header-label"><Icon name="spark" size={23} />Genie</span>
          {profile?.city && <span className="desktop-only city-label">{profile.city}</span>}
        </div>
        <div className="header-actions">
          <Button ref={cartButton} className="icon-button desktop-only" aria-label={cartVisible ? "Hide cart" : "Show cart"}
            aria-expanded={cartVisible} onClick={() => setCartVisible(!cartVisible)}><Icon name="cart" /></Button>
          <Button className="icon-button mobile-only" aria-label={`Open cart, ${count} items`} aria-haspopup="dialog"
            onClick={() => setDrawer("cart")}><Icon name="cart" />{count > 0 && <Badge>{count}</Badge>}</Button>
          <Button className="account-button" aria-haspopup="dialog" onClick={() => openPanel("account")}><Icon name="user" size={17} />
            {profile ? "Profile" : "Sign in"}</Button>
        </div>
      </header>
      <div className={`workspace-columns ${cartVisible ? "with-cart" : ""}`}>
        <main id="main-content" tabIndex={-1} className="chat">
          {!turns.length ? <section className="welcome" aria-labelledby="welcome-title">
            <div className="hero">
              <div className="hero-copy">
                <h1 id="welcome-title">Good food starts with a craving.</h1>
                <p>Tell Genie what you feel like eating, where you are, and what you want to spend.</p>
              </div>
              <div className="hero-image" aria-hidden="true" />
            </div>
            <h2 className="suggestion-title">Something to get you started</h2>
            <div className="suggestions">
              {ideas.map(idea => <Button key={idea.name} className={`idea idea-${idea.image}`} onClick={() => {
                setDraft(idea.prompt);
                input.current?.focus();
              }}>
                <span className="idea-image" aria-hidden="true" />
                <span className="idea-label"><span><strong>{idea.name}</strong><small>{idea.note}</small></span><Icon name="arrow" size={17} /></span>
              </Button>)}
            </div>
          </section> : <section className="thread" aria-label="Conversation">
            <h1 className="thread-heading">Your conversation</h1>
            <div role="log" aria-label="Messages">
              {turns.map((turn, index) => <article key={index} className="turn" ref={index === turns.length - 1 ? latestTurn : undefined}>
                <p className="user-message">{turn.message}</p>
                {turn.reply && <div className="assistant-message">
                  <span className="brand-mark"><Icon name="spark" size={17} /></span>
                  <div><strong className="assistant-name">Genie</strong><p>{turn.reply.assistant_response}</p>
                    {!!turn.reply.dishes.length && <div className="results" aria-label="Recommended dishes">
                      {turn.reply.dishes.map(dish => {
                        const restaurant = turns.slice(0, index + 1).flatMap(item => item.reply?.restaurants ?? [])
                          .find(item => item.id === dish.restaurant_id);
                        return <article className="dish-card" key={dish.id}>
                          <DishPhoto name={dish.name} />
                          <div className="dish-body">
                          <h3>{dish.name}</h3>
                          {restaurant && <p>{restaurant.name}<small>{restaurant.cuisine}, {restaurant.city}</small></p>}
                          <strong className="dish-price">{rupees(dish.price_paise)}</strong>
                          {dish.eta_minutes !== null && <p className="dish-eta"><Icon name="clock" size={16} />{dish.eta_minutes} min</p>}
                          <div className="dish-meta"><Badge>{dish.veg_type === "veg" ? "Vegetarian" : dish.veg_type === "egg" ? "Contains egg" : "Non-vegetarian"}</Badge></div>
                          <p className="dish-allergens">{dish.allergens === null ? "Allergen information unavailable" :
                            dish.allergens.length ? `Contains ${dish.allergens.join(", ")}` : "No allergens listed"}</p>
                            <Button aria-label={`Add ${dish.name}`} className="action dish-add" disabled={busy || index !== latestDishes}
                              onClick={() => void send(`add one ${dish.id}`)}>Add to cart</Button>
                          </div>
                        </article>;
                      })}
                    </div>}
                    {!!turn.reply.restaurants.length && index === turns.length - 1 && <div className="restaurant-list"
                      aria-label="Restaurant menus">{turn.reply.restaurants.map(restaurant =>
                        <Button className="restaurant-link" key={restaurant.id} disabled={busy}
                          onClick={() => void send(`show the menu for ${restaurant.id}`)}>
                          <span>{restaurant.name}<small>{restaurant.cuisine}</small></span><Icon name="arrow" size={16} />
                        </Button>)}</div>}
                    {turn.reply.order && <p className="order-note">Order {turn.reply.order.status.toLowerCase()} · <button
                      type="button" onClick={() => openPanel("orders")}>View orders</button></p>}
                  </div>
                </div>}
              </article>)}
            </div>
          </section>}
          <div className="composer-area">
            {panel === null && showError}
            {busy && <p className="working" role="status"><span />Genie is working on it…</p>}
            <form className="composer" onSubmit={submit}>
              <Input ref={input} aria-label="Message Genie" maxLength={1000} value={draft}
                placeholder="Try “vegetarian in Pune under ₹350”" onChange={event => setDraft(event.target.value)} />
              <Button className="send" type="submit" aria-label="Send message" disabled={busy || !draft.trim() || !loaded}><Icon name="send" size={20} /></Button>
            </form>
            <p id="composer-help">{profile ? "Orders are simulated." : "Sign in to send your first request."}</p>
          </div>
        </main>
        {cartVisible && <aside className="cart-panel" aria-labelledby="cart-title">
          <div className="cart-stack">
            <div className="cart-heading"><h2 id="cart-title"><Icon name="cart" size={22} />Your cart <Badge>{count}</Badge></h2>
              <Button className="icon-button" aria-label="Collapse cart" onClick={() => {
                setCartVisible(false); cartButton.current?.focus();
              }}><Icon name="panel" size={18} /></Button>
            </div>
            <div className="cart-content">{cartContent}</div>
          </div>
        </aside>}
      </div>
    </div>
    <Drawer title="Navigation" side="left" open={drawer === "nav"} onClose={() => setDrawer(null)}>{navigation}</Drawer>
    <nav className="bottom-nav" aria-label="Quick navigation">
      <Button onClick={() => input.current?.focus()}><Icon name="chat" />Chat</Button>
      <Button onClick={() => setDrawer("cart")}><Icon name="cart" />Cart{count > 0 ? ` (${count})` : ""}</Button>
      <Button onClick={() => openPanel("orders")}><Icon name="orders" />Orders</Button>
      <Button onClick={() => openPanel("account")}><Icon name="user" />Profile</Button>
    </nav>
    <Drawer title="Your cart" open={drawer === "cart"} onClose={() => setDrawer(null)}>{showError}{cartContent}</Drawer>
    <Dialog title="Review your order" className="order-review" open={drawer === "review"} onClose={() => setDrawer(null)}>
      {currentQuote && confirmation && <section className="review-details" aria-label="Order confirmation">
        <ul className="ticket-lines">{currentQuote.items.map(item => <li key={item.dish_id}>
          <DishPhoto name={item.name} compact />
          <span>{item.name}<small>Qty {item.quantity}</small></span><strong>{rupees(item.line_total_paise)}</strong>
        </li>)}</ul>
        <Totals cart={currentQuote} />
        <div className="delivery"><Icon name="clock" /><span>Estimated delivery <strong>{currentQuote.eta_minutes} min</strong></span></div>
        <p>Confirm to place this simulated order.</p>
        <small>Quote expires {new Date(currentQuote.expires_at * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small>
        <Button className="action" disabled={busy} onClick={() => void send(confirmation, currentQuote.preview_id)}>
          {confirmation === "confirm high-value order" ? "Confirm high-value order" : "Confirm order"}
        </Button>
        <Button className="back-to-cart" disabled={busy} onClick={() => setDrawer("cart")}>Back to cart</Button>
      </section>}
    </Dialog>
    <Dialog title={profile ? (onboarding ? "Set up your food preferences" : "Your profile") : "Sign in to Twiggy Genie"}
      open={panel === "account"} onClose={() => { setPanel(null); setOnboarding(false); }}>
      {panel === "account" && (profile ? <ProfileForm profile={profile} disabled={busy}
        onSave={updated => { setProfile(updated); setOnboarding(false); newChat(); }}
        onSessionEnded={expireSession}
        onSignOut={async () => {
          await api("auth/logout", "POST"); clearAccount(); setPanel(null); setError("");
        }} /> : <>
          {showError}
          <AccountForm onSuccess={async registered => {
            await loadAccount();
            setError("");
            setOnboarding(registered);
            if (!registered) { setPanel(null); requestAnimationFrame(() => input.current?.focus()); }
          }} />
        </>)}
    </Dialog>
    <Dialog title="Conversations" open={panel === "history"} onClose={() => setPanel(null)}>
      <div className="history-list">
        {threads.length ? threads.map(thread => <Button key={thread.id} disabled={busy} onClick={() => {
          rememberThread(); setTurns(thread.turns); setConversationId(thread.id); setPanel(null); setError(""); setDraft("");
        }}>{thread.title}</Button>) : <EmptyState icon={<Icon name="chat" />} title="No earlier conversations"
          description="Start a new chat to keep your current conversation available while this page is open." />}
      </div>
    </Dialog>
    <Dialog title="Orders" open={panel === "orders"} onClose={() => setPanel(null)}>
      {!profile ? <EmptyState icon={<Icon name="orders" />} title="Sign in to view orders" description="Open your profile to sign in." /> : <>
        {showError}
        <form className="lookup" onSubmit={event => { event.preventDefault(); void orderAction(lookup.trim()); }}>
          <label htmlFor="order-lookup">Look up an order</label>
          <div><Input id="order-lookup" value={lookup} onChange={event => setLookup(event.target.value)} maxLength={32}
            pattern="[a-f0-9]{32}" placeholder="Paste your order ID" required />
            <Button type="submit" disabled={busy}>Track</Button></div>
        </form>
        {orders.map(order => <article className="order-card" key={order.order_id}>
          <strong>{order.status}</strong><small>{order.order_id}</small>
          <div><Button disabled={busy} onClick={() => void orderAction(order.order_id)}>Refresh status</Button>
            {order.status === "Confirmed" && <Button disabled={busy} onClick={() => {
              if (window.confirm("Cancel this order?")) void orderAction(order.order_id, true);
            }}>Cancel order</Button>}</div>
        </article>)}
      </>}
    </Dialog>
  </div>;
}
