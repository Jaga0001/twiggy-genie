import math
import os
import time
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select

from app.auth import matches
from app.guardrails import check_budget, check_dish
from app.models import Cart, CartItem, Dish, Order, OrderItem, Preference, Preview, Restaurant, Session, StatusEvent, User
from app.schemas import Profile, Search

STATES = ("Confirmed", "Preparing", "Out for delivery", "Delivered")
HIGH_VALUE = 200_000
DESSERT_NAMES = ("brownie", "fruit custard", "gulab jamun", "peanut chikki", "rasmalai")


def now():
    return int(time.time())


def interval(name, default):
    value = int(os.getenv(name, default))
    if value < 1:
        raise RuntimeError(f"{name} must be positive")
    return value


def owned(db, model, key, user_id, lock=False):
    row = db.scalar(select(model).where(model.id == key, model.user_id == user_id).with_for_update()) if lock else db.get(model, key)
    if row is None or row.user_id != user_id:
        raise HTTPException(404, "Resource not found")
    return row


def lock_cart(db, user_id):
    return db.scalar(select(Cart).where(Cart.user_id == user_id).with_for_update())


def preferences(db, user_id):
    return Profile.model_validate(db.get(Preference, user_id).profile)


def get_profile(user_id):
    with Session() as db:
        return preferences(db, user_id)


def update_profile(user_id, profile):
    if (profile.latitude is None) != (profile.longitude is None):
        raise HTTPException(422, "Provide both coordinates")
    with Session.begin() as db:
        cart = lock_cart(db, user_id)
        db.get(Preference, user_id).profile = profile.model_dump()
        cart.version += 1
    return profile


def eta(restaurant, profile, prep_minutes):
    if profile.latitude is None or profile.longitude is None:
        raise HTTPException(422, "Set delivery coordinates in your profile")
    lat1, lat2 = map(math.radians, (restaurant["lat"], profile.latitude))
    delta_lon = math.radians(profile.longitude - restaurant["lng"])
    arc = math.sin((lat2 - lat1) / 2)**2 + math.cos(lat1) * math.cos(lat2) * math.sin(delta_lon / 2)**2
    km = 12742 * math.asin(math.sqrt(min(1, arc)))
    return prep_minutes + math.ceil(km * 3)


def check_availability(dish):
    if dish.raw.get("is_available", True) is not True:
        raise HTTPException(422, "Dish is unavailable")


def check_criteria(dish, restaurant, profile, request, quantity):
    criteria = request.criteria
    check_availability(dish)
    check_dish(dish.raw, profile.diet, profile.allergens)
    check_dish(dish.raw, request.diet, criteria.allergens if criteria else [])
    for budget in (profile.budget_paise, request.budget_paise):
        check_budget(dish.price * quantity, budget)
    if criteria:
        name = dish.raw["name"].casefold()
        if criteria.dish.casefold() not in name:
            raise HTTPException(422, "Dish does not match the requested name")
        if criteria.category == "dessert" and not any(dessert in name for dessert in DESSERT_NAMES):
            raise HTTPException(422, "Dish does not match the requested category")
        if criteria.min_spice and dish.raw.get("spice_level", 0) < criteria.min_spice:
            raise HTTPException(422, "Dish does not match the requested spice level")
        if criteria.max_eta_minutes and eta(restaurant, profile, dish.raw["prep_minutes"]) > criteria.max_eta_minutes:
            raise HTTPException(422, "Dish exceeds the requested delivery time")


def matches_restaurant(row, profile, request):
    city = (request.city or profile.city).casefold()
    return (
        (not city or city == row["city"].casefold())
        and request.cuisine.casefold() in row["cuisine"].casefold()
        and (not request.open_only or row["is_open"] is True)
        and (not request.criteria or request.criteria.restaurant.casefold() in row["name"].casefold()
             or request.criteria.restaurant.casefold() == row["id"].casefold())
    )


def public_dish(dish, restaurant, profile):
    return {
        "id": dish.id, "restaurant_id": dish.restaurant_id, "name": dish.raw["name"],
        "price_paise": dish.price, "veg_type": dish.raw["veg_type"],
        "jain_friendly": dish.raw["jain_friendly"], "allergens": dish.raw.get("allergens"),
        "eta_minutes": eta(restaurant, profile, dish.raw["prep_minutes"])
        if profile.latitude is not None and restaurant["city"].casefold() == profile.city.casefold() else None,
    }


def eligible_dishes(db, profile, request, restaurants):
    if (request.criteria and request.criteria.max_eta_minutes and
            (profile.latitude is None or not profile.city or (request.city and request.city.casefold() != profile.city.casefold()))):
        raise HTTPException(422, "Set delivery coordinates in your profile")
    for dish in db.scalars(select(Dish).where(Dish.restaurant_id.in_(restaurants)).order_by(Dish.id)):
        if request.criteria and dish.id in request.criteria.exclude_dish_ids:
            continue
        try:
            check_criteria(dish, restaurants[dish.restaurant_id], profile, request,
                           request.criteria.quantity if request.criteria else 1)
        except HTTPException:
            continue
        yield dish


def search_restaurants(user_id, request):
    with Session() as db:
        profile = preferences(db, user_id)
        restaurants = {row.id: row.raw for row in db.scalars(select(Restaurant).order_by(Restaurant.id))
                       if matches_restaurant(row.raw, profile, request)}
        dishes = list(eligible_dishes(db, profile, request, restaurants))
        candidates = {dish.restaurant_id for dish in dishes}
        matches = [row for key, row in restaurants.items() if key in candidates]
        if request.criteria is None:
            return {"restaurants": matches}
        # Give each matching restaurant a chance to contribute to the first page.
        first = {}
        for dish in dishes:
            first.setdefault(dish.restaurant_id, dish)
        return {"restaurants": [{key: row[key] for key in ("id", "name", "city", "cuisine")}
                                for row in matches[:10]],
                "dishes": [public_dish(dish, restaurants[dish.restaurant_id], profile)
                           for dish in list(first.values())[:10]]}


def get_menu(user_id, request):
    with Session() as db:
        row = db.get(Restaurant, request.restaurant_id)
        if row is None:
            raise HTTPException(404, "Restaurant not found")
        if request.filters is not None:
            profile = preferences(db, user_id)
            restaurants = {row.id: row.raw} if matches_restaurant(row.raw, profile, request.filters) else {}
            return {"dishes": [public_dish(dish, row.raw, profile)
                               for dish in eligible_dishes(db, profile, request.filters, restaurants)]}
        return {"dishes": [row.raw for row in db.scalars(select(Dish).where(
            Dish.restaurant_id == request.restaurant_id).order_by(Dish.id))]}


def items(db, user_id):
    return db.execute(select(CartItem, Dish).join(Dish).where(
        CartItem.user_id == user_id).order_by(Dish.id)).all()


def quote(db, user_id, validate=False, delivery=False, filters=None):
    rows = items(db, user_id)
    profile = preferences(db, user_id)
    subtotal = sum(item.quantity * dish.price for item, dish in rows)
    # The Day 1 simulator charges no delivery fee, tax, or platform fee.
    result = {
        "items": [{"dish_id": dish.id, "name": dish.raw["name"], "quantity": item.quantity,
                   "unit_price_paise": dish.price, "line_total_paise": dish.price * item.quantity}
                  for item, dish in rows],
        "restaurant_id": rows[0][1].restaurant_id if rows else None,
        "subtotal_paise": subtotal, "delivery_fee_paise": 0, "tax_paise": 0,
        "platform_fee_paise": 0, "total_paise": subtotal, "currency": "INR",
    }
    if validate:
        if not rows:
            raise HTTPException(422, "Cart is empty")
        restaurant = db.get(Restaurant, result["restaurant_id"]).raw
        if restaurant["is_open"] is not True:
            raise HTTPException(422, "Restaurant is closed")
        if profile.city and profile.city.casefold() != restaurant["city"].casefold():
            raise HTTPException(422, "Restaurant is outside the delivery city")
        for _, dish in rows:
            if dish.restaurant_id != result["restaurant_id"]:
                raise HTTPException(422, "A cart can contain dishes from one restaurant")
            check_availability(dish)
            check_dish(dish.raw, profile.diet, profile.allergens)
        check_budget(subtotal, profile.budget_paise)
        if filters:
            if not matches_restaurant(restaurant, profile, filters):
                raise HTTPException(422, "Cart restaurant does not match the request")
            check_budget(subtotal, filters.budget_paise)
            # Name and spice are discovery filters; safety constraints apply to the whole cart.
            criteria = filters.criteria
            if criteria:
                filters = filters.model_copy(update={"criteria": criteria.model_copy(update={
                    "dish": "", "min_spice": None, "category": None,
                })})
            for item, dish in rows:
                check_criteria(dish, restaurant, profile, filters, item.quantity)
        if delivery:
            result["eta_minutes"] = eta(restaurant, profile, max(dish.raw["prep_minutes"] for _, dish in rows))
            result["delivery_location"] = [profile.latitude, profile.longitude]
    return result


def add_to_cart(user_id, request):
    with Session.begin() as db:
        cart = lock_cart(db, user_id)
        if db.get(Dish, request.dish_id) is None:
            raise HTTPException(404, "Dish not found")
        item = db.get(CartItem, (user_id, request.dish_id))
        if item is None:
            item = CartItem(user_id=user_id, dish_id=request.dish_id, quantity=0)
            db.add(item)
        quantity = request.quantity if request.mode == "set" else item.quantity + request.quantity
        if not 1 <= quantity <= 99:
            raise HTTPException(422, "Invalid cart quantity")
        item.quantity = quantity
        cart.version += 1
        db.flush()
        return quote(db, user_id, validate=True, filters=request.filters)


def view_cart(user_id, request=None):
    with Session() as db:
        return quote(db, user_id)


def clear_cart(user_id):
    with Session.begin() as db:
        cart = lock_cart(db, user_id)
        for item, _ in items(db, user_id):
            db.delete(item)
        cart.version += 1


def preview_order(user_id, request=None):
    with Session.begin() as db:
        cart = lock_cart(db, user_id)
        filters = request.filters if request else None
        snapshot = quote(db, user_id, validate=True, delivery=True, filters=filters)
        preview = Preview(id=uuid4().hex, user_id=user_id, version=cart.version,
                          expires=now() + interval("PREVIEW_TTL_SECONDS", 600),
                          quote={**snapshot, "constraints": filters.model_dump()} if filters else snapshot)
        db.add(preview)
        return {"preview_id": preview.id, "expires_at": preview.expires,
                "requires_high_value_confirmation": snapshot["total_paise"] > HIGH_VALUE, **snapshot}


def check_preview(db, user_id, cart, preview):
    if preview.expires <= now():
        raise HTTPException(409, "Preview expired")
    if preview.version != cart.version:
        raise HTTPException(409, "Preview is stale")
    expected = dict(preview.quote)
    constraints = expected.pop("constraints", None)
    filters = Search.model_validate(constraints) if constraints else None
    if expected != quote(db, user_id, validate=True, delivery=True, filters=filters):
        raise HTTPException(409, "Preview is stale")


def confirm(user_id, request):
    with Session.begin() as db:
        cart = lock_cart(db, user_id)
        preview = owned(db, Preview, request.preview_id, user_id)
        check_preview(db, user_id, cart, preview)
        if not matches(request.password, db.get(User, user_id).password):
            raise HTTPException(401, "Invalid credentials")
        if request.accept is not True or (preview.quote["total_paise"] > HIGH_VALUE and request.accept_high_value is not True):
            raise HTTPException(422, "Explicit confirmation required")
        preview.confirmed = True
    return {"confirmed": True}


def confirm_chat(user_id, preview_id, high_value):
    with Session.begin() as db:
        cart = lock_cart(db, user_id)
        preview = owned(db, Preview, preview_id, user_id)
        requires_extra = preview.quote["total_paise"] > HIGH_VALUE
        if high_value and not (requires_extra and preview.chat_accepted):
            raise HTTPException(409, "Confirm the preview before confirming the high-value order")
        if db.scalar(select(Order.id).where(Order.preview_id == preview.id)):
            return not requires_extra or high_value
        check_preview(db, user_id, cart, preview)
        preview.chat_accepted = True
        if requires_extra and not high_value:
            return False
        preview.confirmed = True
        return True


def transition(db, order, target, timestamp):
    allowed = {"Confirmed": {"Preparing", "Cancelled"}, "Preparing": {"Out for delivery"},
               "Out for delivery": {"Delivered"}}
    if target not in allowed.get(order.status, set()):
        raise HTTPException(409, "Invalid order state transition")
    order.status = target
    db.add(StatusEvent(order_id=order.id, status=target, timestamp=timestamp))


def place_order(user_id, request):
    with Session.begin() as db:
        cart = lock_cart(db, user_id)
        preview = owned(db, Preview, request.preview_id, user_id)
        existing = db.scalar(select(Order).where(Order.preview_id == preview.id))
        if existing:
            return {"order_id": existing.id, "status": existing.status}
        check_preview(db, user_id, cart, preview)
        if not preview.confirmed:
            raise HTTPException(409, "Explicit confirmation required")
        order = Order(id=uuid4().hex, user_id=user_id, preview_id=preview.id, quote=preview.quote,
                      created=now(), status=STATES[0])
        db.add(order)
        db.flush()
        db.add(StatusEvent(order_id=order.id, status=order.status, timestamp=order.created))
        for item, dish in items(db, user_id):
            db.add(OrderItem(order_id=order.id, dish_id=dish.id, quantity=item.quantity, unit_price=dish.price))
            db.delete(item)
        cart.version += 1
        return {"order_id": order.id, "status": order.status}


def advance(db, order):
    if order.status not in STATES:
        return
    elapsed = now() - order.created
    thresholds = (
        interval("PREPARING_SECONDS", 60),
        interval("OUT_FOR_DELIVERY_SECONDS", 300),
        interval("DELIVERED_SECONDS", 600),
    )
    if not thresholds[0] < thresholds[1] < thresholds[2]:
        raise RuntimeError("Lifecycle thresholds must increase")
    for index in range(STATES.index(order.status), len(thresholds)):
        if elapsed < thresholds[index]:
            break
        transition(db, order, STATES[index + 1], order.created + thresholds[index])


def track_order(user_id, request):
    with Session.begin() as db:
        order = owned(db, Order, request.order_id, user_id, lock=True)
        advance(db, order)
        history = db.scalars(select(StatusEvent).where(StatusEvent.order_id == order.id)
                             .order_by(StatusEvent.timestamp, StatusEvent.id))
        return {"order_id": order.id, "status": order.status,
                "eta_minutes": order.quote["eta_minutes"],
                "estimated_delivery_at": order.created + order.quote["eta_minutes"] * 60,
                "history": [{"status": event.status, "timestamp": event.timestamp} for event in history]}


def cancel_order(user_id, request):
    with Session.begin() as db:
        order = owned(db, Order, request.order_id, user_id, lock=True)
        advance(db, order)
        cancelled = order.status in {"Confirmed", "Cancelled"}
        if order.status == "Confirmed":
            transition(db, order, "Cancelled", now())
    if not cancelled:
        raise HTTPException(409, "Order can only be cancelled before preparation")
    return {"order_id": request.order_id, "status": "Cancelled"}
