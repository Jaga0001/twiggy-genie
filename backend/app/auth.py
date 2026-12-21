import hashlib
import hmac
import os
import secrets
import time

import jwt
from fastapi import HTTPException
from sqlalchemy import select

from app.models import Cart, Preference, Session, User
from app.schemas import Profile


def password_hash(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=32768,
                            r=8, p=1, maxmem=64 * 1024 * 1024)
    return f"{salt}:{digest.hex()}"


def matches(password, stored):
    return hmac.compare_digest(password_hash(password, stored.split(":")[0]), stored)


def secret(name):
    value = os.environ[name]
    if len(value.encode()) < 32:
        raise RuntimeError(f"{name} must contain at least 32 bytes")
    return value


def issue(user_id, audience):
    now = int(time.time())
    return jwt.encode({"sub": str(user_id), "iss": "twiggy-genie", "aud": audience,
                       "iat": now, "exp": now + 3600},
                      secret("JWT_SECRET"), algorithm="HS256")


def identity(header, audience):
    try:
        scheme, token = header.split()
        if scheme.lower() != "bearer":
            raise ValueError
        claims = jwt.decode(token, secret("JWT_SECRET"), algorithms=["HS256"],
                            issuer="twiggy-genie", audience=audience,
                            options={"require": ["sub", "iat", "exp"]})
        user_id = int(claims["sub"])
        with Session() as db:
            if db.get(User, user_id):
                return user_id
    except (ValueError, jwt.InvalidTokenError):
        pass
    raise HTTPException(401, "Invalid credentials", headers={"WWW-Authenticate": "Bearer"})


def tokens(user_id):
    return {"access_token": issue(user_id, "rest"), "mcp_token": issue(user_id, "mcp"),
            "token_type": "bearer"}


def find_user(db, email):
    return db.scalar(select(User).where(User.email == email.casefold()))


def create_user(db, credentials):
    user = User(email=credentials.email.casefold(), password=password_hash(credentials.password))
    db.add(user)
    db.flush()
    db.add_all([Cart(user_id=user.id), Preference(user_id=user.id, profile=Profile().model_dump())])
    return user.id

