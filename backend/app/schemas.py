from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Credentials(Input):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    password: str = Field(min_length=12, max_length=128)


class Profile(Input):
    diet: Literal["any", "vegetarian", "jain"] = "any"
    allergens: list[Annotated[str, Field(min_length=1, max_length=64)]] = Field(default_factory=list, max_length=32)
    city: str = Field(default="", max_length=80)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    budget_paise: int | None = Field(default=None, strict=True, gt=0)


RestaurantID = Annotated[str, Field(pattern=r"^R[0-9]{3}$")]
DishID = Annotated[str, Field(pattern=r"^D[0-9]{4}$")]
OpaqueID = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]


class Criteria(Input):
    cheapest_first: bool = Field(default=False, strict=True)
    dish: str = Field(default="", max_length=100)
    restaurant: str = Field(default="", max_length=100)
    allergens: list[Annotated[str, Field(min_length=1, max_length=64)]] = Field(default_factory=list, max_length=32)
    max_eta_minutes: int | None = Field(default=None, strict=True, ge=1, le=240)
    min_spice: int | None = Field(default=None, strict=True, ge=1, le=5)
    quantity: int = Field(default=1, strict=True, ge=1, le=99)
    category: Literal["dessert"] | None = None
    exclude_dish_ids: list[DishID] = Field(default_factory=list, max_length=50)


class Search(Input):
    city: str = Field(default="", max_length=80)
    cuisine: str = Field(default="", max_length=80)
    diet: Literal["any", "vegetarian", "jain", "nonvegetarian", "egg"] = "any"
    budget_paise: int | None = Field(default=None, strict=True, gt=0)
    open_only: bool = True
    criteria: Criteria | None = None


class Menu(Input):
    restaurant_id: RestaurantID
    filters: Search | None = None


class Add(Input):
    dish_id: DishID
    quantity: int = Field(strict=True, ge=1, le=99)
    mode: Literal["add", "set"] = "add"
    filters: Search | None = None


class CartQuantity(Input):
    quantity: int = Field(strict=True, ge=0, le=99)


class QuoteInput(Input):
    filters: Search | None = None


class PreviewID(Input):
    preview_id: OpaqueID


class Confirm(PreviewID):
    password: str = Field(min_length=12, max_length=128)
    accept: Literal[True]
    accept_high_value: bool = Field(default=False, strict=True)

    @field_validator("accept", mode="before")
    @classmethod
    def require_explicit_consent(cls, value):
        if value is not True:
            raise ValueError("Explicit confirmation requires JSON true")
        return value


class OrderID(Input):
    order_id: OpaqueID


class Route(Input):
    kind: Literal["greeting", "identity", "casual", "ack", "food", "restaurants", "menu", "more", "refine",
                  "compare", "detail", "cart", "checkout", "confirm", "track", "cancel",
                  "clarify", "unrelated", "reset", "profile", "unknown"]


class Intent(Search):
    action: Literal["search", "menu", "clarify"]
    location: str = Field(default="", max_length=100)
    follow_up: bool = Field(default=False, strict=True)
    clarify: Literal["meal", "location", "constraints", "selection"] = "meal"


class SemanticTurn(Intent):
    relative: Literal["cheaper", "faster"] | None = None
    position: int | None = Field(default=None, strict=True, ge=1, le=10)
    kind: Literal["greeting", "identity", "casual", "ack", "food", "restaurants", "menu", "more",
                  "refine", "compare", "detail", "clarify", "unrelated", "unknown"]


class AssistantReply(Input):
    message: str = Field(min_length=1, max_length=500)


class ChatInput(Input):
    conversation_id: OpaqueID | None = None
    message: str = Field(min_length=1, max_length=1000)
    preview_id: OpaqueID | None = None


Money = Annotated[int, Field(ge=0)]
OrderStatus = Literal["Confirmed", "Preparing", "Out for delivery", "Delivered", "Cancelled"]


class Wire(BaseModel):
    model_config = ConfigDict(strict=True)


class RestaurantCard(Wire):
    id: RestaurantID
    name: str
    city: str
    cuisine: str
    is_open: bool


class DishCard(Wire):
    id: DishID
    restaurant_id: RestaurantID
    name: str
    price_paise: Money
    veg_type: Literal["veg", "egg", "nonveg"]
    jain_friendly: bool
    allergens: list[str] | None
    eta_minutes: int | None
    is_available: bool


class DishResults(Wire):
    dishes: list[DishCard]


class SearchResults(DishResults):
    restaurants: list[RestaurantCard]
    empty_reason: Literal["not_in_catalog", "unavailable", "budget", "dietary", "requested_diet", "allergens", "venue", "city", "no_match"] | None = None


class CartLine(Wire):
    dish_id: DishID
    name: str
    quantity: int = Field(ge=1, le=99)
    unit_price_paise: Money
    line_total_paise: Money


class CartView(Wire):
    items: list[CartLine]
    restaurant_id: RestaurantID | None
    subtotal_paise: Money
    delivery_fee_paise: Money
    tax_paise: Money
    platform_fee_paise: Money
    total_paise: Money
    currency: Literal["INR"]


class PreviewView(CartView):
    preview_id: OpaqueID
    expires_at: int
    requires_high_value_confirmation: bool
    eta_minutes: int


class StatusView(Wire):
    status: OrderStatus
    timestamp: int


class OrderView(Wire):
    order_id: OpaqueID
    status: OrderStatus
    eta_minutes: int | None = None
    estimated_delivery_at: int | None = None
    history: list[StatusView] | None = None
    placed_at: int | None = None
    cart: CartView | None = None


class MealPlan(Wire):
    people: int
    budget_paise: Money
    subtotal_paise: Money
    remaining_paise: Money
    items: list[CartLine]
    restaurant: RestaurantCard


class ChatResponse(Input):
    comparison: list[DishCard] = Field(default_factory=list)
    meal_plan: MealPlan | None = None
    suggestions: list[str] = Field(default_factory=list, max_length=3)
    conversation_id: OpaqueID
    assistant_response: str
    profile: Profile | None = None
    restaurants: list[RestaurantCard] = Field(default_factory=list)
    dishes: list[DishCard] = Field(default_factory=list)
    cart: CartView | None = None
    order_preview: PreviewView | None = None
    confirmation_required: Literal["confirm order", "confirm high-value order"] | None = None
    order: OrderView | None = None
    error: str | None = None
    tools_executed: list[str] = Field(default_factory=list)
    metrics: dict[str, int | None] | None = None
