from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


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


class Search(Input):
    city: str = Field(default="", max_length=80)
    cuisine: str = Field(default="", max_length=80)
    diet: Literal["any", "vegetarian", "jain"] = "any"
    budget_paise: int | None = Field(default=None, strict=True, gt=0)
    open_only: bool = True


class Menu(Input):
    restaurant_id: RestaurantID


class Add(Input):
    dish_id: DishID
    quantity: int = Field(strict=True, ge=1, le=99)


class PreviewID(Input):
    preview_id: OpaqueID


class Confirm(PreviewID):
    password: str = Field(min_length=12, max_length=128)
    accept: Literal[True]
    accept_high_value: bool = False


class OrderID(Input):
    order_id: OpaqueID

