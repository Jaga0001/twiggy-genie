export type Restaurant = { id: string; name: string; city: string; cuisine: string; is_open?: boolean };
export type Dish = {
  id: string; restaurant_id: string; name: string; price_paise: number;
  veg_type: "veg" | "egg" | "nonveg"; jain_friendly: boolean;
  allergens: string[] | null; eta_minutes: number | null; is_available?: boolean;
};
export type Cart = {
  items: { dish_id: string; name: string; quantity: number; unit_price_paise: number; line_total_paise: number }[];
  subtotal_paise: number;
  delivery_fee_paise: number;
  tax_paise: number;
  platform_fee_paise: number;
  total_paise: number;
};
export type Preview = Cart & { preview_id: string; expires_at: number; eta_minutes: number; requires_high_value_confirmation: boolean };
export type OrderStatus = "Confirmed" | "Preparing" | "Out for delivery" | "Delivered" | "Cancelled";
export type OrderSummary = {
  order_id: string; placed_at: number; total_paise: number; status: OrderStatus; items: Cart["items"];
};
export type Order = {
  order_id: string; status: OrderStatus; eta_minutes?: number | null; estimated_delivery_at?: number | null;
  placed_at?: number | null; cart?: Cart | null; history?: { status: OrderStatus; timestamp: number }[] | null;
};
export type Profile = {
  city: string; diet: "any" | "vegetarian" | "jain"; allergens: string[];
  latitude: number | null; longitude: number | null; budget_paise: number | null;
};
export type MealPlan = {
  restaurant: Restaurant; people: number; items: Cart["items"];
  budget_paise: number; subtotal_paise: number; remaining_paise: number;
};
export type Reply = {
  comparison?: Dish[];
  meal_plan?: MealPlan | null;
  suggestions?: string[];
  tools_executed?: string[];
  conversation_id: string; assistant_response: string; profile?: Profile | null; dishes: Dish[]; restaurants: Restaurant[];
  cart: Cart | null; order_preview: Preview | null; order: Order | null;
  confirmation_required: "confirm order" | "confirm high-value order" | null; error: string | null;
};

export function clearAccountStorage() {
  try {
    sessionStorage.removeItem("twiggy-chat");
    sessionStorage.removeItem("twiggy-login-draft");
  } catch { /* Storage may be disabled. */ }
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T>(path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(`/api/genie/${path}`, {
    method, cache: "no-store", signal: AbortSignal.timeout(path === "chat" ? 210_000 : 20_000),
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  }).catch(cause => {
    if (cause instanceof Error && cause.name === "TimeoutError") {
      throw new Error("Genie timed out. Check your cart or order status before repeating an action.");
    }
    throw new Error("Could not reach Genie. Check your connection.");
  });
  if (response.status === 204) return undefined as T;
  const value = await response.json().catch(() => ({ detail: "Genie returned an unreadable response." }));
  if (!response.ok) {
    const detail = value.detail;
    const message = typeof detail === "string" ? detail :
      Array.isArray(detail) ? detail.map(issue => issue.msg).join(". ") : "Request failed. Try again.";
    throw new ApiError(message, response.status);
  }
  return value as T;
}

export const rupees = (paise: number) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2,
}).format(paise / 100);

export function deliveryLocation(): Promise<Pick<Profile, "latitude" | "longitude">> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location sharing is unavailable. Open Genie in a browser that supports location access."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ latitude: coords.latitude, longitude: coords.longitude }),
      cause => reject(new Error(cause.code === 1
        ? "Location access was blocked. Allow it in your browser settings and try again."
        : "Could not get your location. Check your device location settings and try again.")),
      { timeout: 10000 },
    );
  });
}
