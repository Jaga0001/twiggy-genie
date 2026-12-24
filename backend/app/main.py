from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import schemas, services
from app.auth import create_user, find_user, identity, matches, secret, tokens
from app.chat import router
from app.mcp_server import authenticated_transport, mcp_lifespan
from app.models import Session


@asynccontextmanager
async def lifespan(app):
    secret("JWT_SECRET")
    app.state.conversations = {}
    async with mcp_lifespan():
        yield


app = FastAPI(title="Twiggy Genie", lifespan=lifespan)
bearer = HTTPBearer(auto_error=False)


@app.exception_handler(RequestValidationError)
async def redact_validation_input(request, error):
    details = [{key: issue[key] for key in ("type", "loc", "msg")} for issue in error.errors()]
    return JSONResponse({"detail": details}, status_code=422)


def user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    authorization = f"{credentials.scheme} {credentials.credentials}" if credentials else ""
    return identity(authorization, "rest")


@app.get("/health")
def health():
    try:
        with Session() as db:
            db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable")
    return {"status": "ok"}


@app.post("/auth/register", status_code=201)
def register(body: schemas.Credentials):
    try:
        with Session.begin() as db:
            user_id = create_user(db, body)
    except IntegrityError:
        raise HTTPException(409, "Email already registered")
    return tokens(user_id)


@app.post("/auth/login")
def login(body: schemas.Credentials):
    with Session() as db:
        account = find_user(db, body.email)
        if account is None or not matches(body.password, account.password):
            raise HTTPException(401, "Invalid credentials")
        return tokens(account.id)


@app.get("/profile")
def get_profile(user_id: int = Depends(user)):
    return services.get_profile(user_id)


@app.put("/profile")
def set_profile(body: schemas.Profile, user_id: int = Depends(user)):
    return services.update_profile(user_id, body)


@app.post("/restaurants/search")
def search(body: schemas.Search, user_id: int = Depends(user)):
    return services.search_restaurants(user_id, body)


@app.get("/restaurants/{restaurant_id}/menu")
def menu(restaurant_id: schemas.RestaurantID, user_id: int = Depends(user)):
    return services.get_menu(user_id, schemas.Menu(restaurant_id=restaurant_id))


@app.post("/cart/items")
def add(body: schemas.Add, user_id: int = Depends(user)):
    return services.add_to_cart(user_id, body)


@app.put("/cart/items/{dish_id}")
def set_quantity(dish_id: schemas.DishID, body: schemas.CartQuantity, user_id: int = Depends(user)):
    return services.set_cart_quantity(user_id, dish_id, body.quantity)


@app.get("/cart")
def cart(user_id: int = Depends(user)):
    return services.view_cart(user_id)


@app.delete("/cart", status_code=204)
def clear(user_id: int = Depends(user)):
    services.clear_cart(user_id)


@app.post("/order-previews")
def preview(user_id: int = Depends(user)):
    return services.preview_order(user_id)


@app.post("/order-previews/{preview_id}/confirm")
def confirm(preview_id: schemas.OpaqueID, body: schemas.Confirm, user_id: int = Depends(user)):
    if preview_id != body.preview_id:
        raise HTTPException(422, "Preview IDs do not match")
    return services.confirm(user_id, body)


@app.post("/orders")
def place(body: schemas.PreviewID, user_id: int = Depends(user)):
    return services.place_order(user_id, body)


@app.get("/orders")
def orders(user_id: int = Depends(user)):
    return services.list_orders(user_id)


@app.get("/orders/{order_id}")
def track(order_id: schemas.OpaqueID, user_id: int = Depends(user)):
    return services.track_order(user_id, schemas.OrderID(order_id=order_id))


@app.post("/orders/{order_id}/cancel")
def cancel(order_id: schemas.OpaqueID, user_id: int = Depends(user)):
    return services.cancel_order(user_id, schemas.OrderID(order_id=order_id))


app.include_router(router(user))
app.mount("/", authenticated_transport)
