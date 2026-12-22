export type Restaurant = { id: string; name: string; city: string; cuisine: string };
export type Dish = {
  id: string; restaurant_id: string; name: string; price_paise: number;
  veg_type: "veg" | "egg" | "nonveg"; jain_friendly: boolean;
  allergens: string[] | null; eta_minutes: number | null;
};
export type Cart = {
  items: { dish_id: string; name: string; quantity: number; unit_price_paise: number; line_total_paise: number }[];
  subtotal_paise: number;
  delivery_fee_paise: number;
  tax_paise: number;
  platform_fee_paise: number;
  total_paise: number;
};
export type Preview = Cart & { preview_id: string; expires_at: number; eta_minutes: number };
export type Order = { order_id: string; status: string; eta_minutes?: number | null };
export type Profile = {
  city: string; diet: "any" | "vegetarian" | "jain"; allergens: string[];
  latitude: number | null; longitude: number | null; budget_paise: number | null;
};
export type Reply = {
  conversation_id: string; assistant_response: string; dishes: Dish[]; restaurants: Restaurant[];
  cart: Cart | null; order_preview: Preview | null; order: Order | null;
  confirmation_required: "confirm order" | "confirm high-value order" | null; error: string | null;
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function api<T>(path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(`/api/genie/${path}`, {
    method, cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (response.status === 204) return undefined as T;
  const value = await response.json();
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
