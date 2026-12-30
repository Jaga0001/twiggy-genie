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
    method, cache: "no-store", signal: AbortSignal.timeout(path === "chat" ? 210_000 : path.startsWith("auth/") ? 100_000 : 20_000),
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

const CATALOG_CITY_CENTERS: ReadonlyArray<{ city: string; lat: number; lng: number }> = [
  { city: "Bengaluru", lat: 12.9716, lng: 77.5946 },
  { city: "Chennai", lat: 13.0827, lng: 80.2707 },
  { city: "Delhi", lat: 28.6139, lng: 77.2090 },
  { city: "Hyderabad", lat: 17.3850, lng: 78.4867 },
  { city: "Mumbai", lat: 19.0760, lng: 72.8777 },
  { city: "Pune", lat: 18.5204, lng: 73.8567 },
];

const CITY_ALIASES: Record<string, string> = {
  bangalore: "Bengaluru",
  bengaluru: "Bengaluru",
  "bengaluru urban": "Bengaluru",
  chennai: "Chennai",
  "greater chennai": "Chennai",
  madras: "Chennai",
  delhi: "Delhi",
  "new delhi": "Delhi",
  "nct of delhi": "Delhi",
  hyderabad: "Hyderabad",
  secunderabad: "Hyderabad",
  mumbai: "Mumbai",
  bombay: "Mumbai",
  "greater mumbai": "Mumbai",
  "mumbai suburban": "Mumbai",
  pune: "Pune",
  poona: "Pune",
  "pimpri-chinchwad": "Pune",
  "pimpri chinchwad": "Pune",
};

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const arc =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, arc)));
}

function normalizeCity(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";
  return CITY_ALIASES[trimmed.toLowerCase()] ?? trimmed.slice(0, 80);
}

async function resolveCityFromCoords(latitude: number, longitude: number): Promise<string> {
  let nearest: { city: string; km: number } | null = null;
  for (const entry of CATALOG_CITY_CENTERS) {
    const km = distanceKm(latitude, longitude, entry.lat, entry.lng);
    if (!nearest || km < nearest.km) nearest = { city: entry.city, km };
  }
  if (nearest && nearest.km <= 55) return nearest.city;

  const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&localityLanguage=en`;
  const response = await fetch(url, { signal: AbortSignal.timeout(6000) }).catch(() => null);
  if (response?.ok) {
    const data = (await response.json().catch(() => null)) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
    } | null;
    if (data) {
      const candidates = [data.city, data.locality, data.principalSubdivision]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
      for (const candidate of candidates) {
        const mapped = CITY_ALIASES[candidate.trim().toLowerCase()];
        if (mapped) return mapped;
      }
      if (candidates[0]) return normalizeCity(candidates[0]);
    }
  }
  throw new Error("Could not find your city from your current location. Check your connection and try again.");
}

export function deliveryLocation(): Promise<Pick<Profile, "city" | "latitude" | "longitude">> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location sharing is unavailable. Open Genie in a browser that supports location access."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const { latitude, longitude } = coords;
        void resolveCityFromCoords(latitude, longitude)
          .then(city => resolve({ city, latitude, longitude }))
          .catch(reject);
      },
      cause => reject(new Error(cause.code === 1
        ? "Location access was blocked. Allow it in your browser settings and try again."
        : "Could not get your location. Check your device location settings and try again.")),
      { timeout: 10000 },
    );
  });
}
