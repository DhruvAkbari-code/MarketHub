"""Read-only tools that let the support agent look up the logged-in customer's data.

SECURITY: every query is filtered by the authenticated user's id, which the server
passes in. The model can never choose whose orders to read.
"""

import json
import logging
import uuid
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from sqlmodel import col, select

from core_services.models.order import Order, OrderItem, Payment
from core_services.models.product import Product

log = logging.getLogger(__name__)

# Leave as None to auto-detect; set only to override detection.
OWNER_FIELD: str | None = None
ORDER_DATE_FIELD: str | None = None
PRODUCT_NAME_FIELD: str | None = None

OWNER_CANDIDATES = ("user_id", "customer_id", "buyer_id", "owner_id", "account_id")
DATE_CANDIDATES = ("created_at", "placed_at", "ordered_at", "order_date", "date")
PRODUCT_NAME_CANDIDATES = ("name", "title", "product_name")

# Order PK column on the model. Auto-detected: "order_id" for this project.
ORDER_ID_CANDIDATES = ("order_id", "id", "pk")

MAX_ORDERS = 10

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_my_orders",
            "description": (
                "List ALL of the logged-in customer's recent orders with their status. "
                "Use this when they ask where their order is or about their orders in general."
            ),
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_order_status",
            "description": (
                "Get the details of one of the logged-in customer's orders from the order "
                "number they give, e.g. '27f35913' or '#27f35913'."
            ),
            "parameters": {
                "type": "object",
                "properties": {
                    "order_ref": {
                        "type": "string",
                        "description": "Order number, or the first characters of the order id.",
                    }
                },
                "required": ["order_ref"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_products",
            "description": "Search MarketHub products by name to get price and availability.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Product name or keywords."}
                },
                "required": ["query"],
            },
        },
    },
]


# --------------------------------------------------------------- helpers
def _find_field(model: Any, override: str | None, candidates: tuple[str, ...], purpose: str) -> str:
    names = [override] if override else list(candidates)
    for name in names:
        if name and hasattr(model, name):
            return name
    fields = list(getattr(model, "model_fields", {}).keys())
    raise RuntimeError(
        f"{model.__name__} has no {purpose} column (tried {names}). "
        f"Its fields are: {fields}. Set the matching *_FIELD constant in order_tools.py."
    )


def _order_id_field() -> str:
    return _find_field(Order, None, ORDER_ID_CANDIDATES, "primary key")


@asynccontextmanager
async def _open_session(session_factory: Any) -> AsyncIterator[Any]:
    """Accept either an @asynccontextmanager factory OR a FastAPI yield-dependency."""
    produced = session_factory()

    if hasattr(produced, "__aenter__"):           # @asynccontextmanager style
        async with produced as session:
            yield session
        return

    # FastAPI dependency style: async def get_session(): ...; yield s
    try:
        session = await produced.__anext__()
    except StopAsyncIteration:
        raise RuntimeError("session_factory() did not yield a session")
    try:
        yield session
    finally:
        try:
            await produced.__anext__()
        except StopAsyncIteration:
            pass


async def _all(session: Any, stmt) -> list[Any]:
    """Run a select on either SQLModel's or SQLAlchemy's AsyncSession."""
    if hasattr(session, "exec"):
        return list((await session.exec(stmt)).all())
    return list((await session.execute(stmt)).scalars().all())


def _pick(obj: Any, *names: str) -> Any:
    """First non-empty attribute (or dict key) among several possible field names."""
    for name in names:
        value = obj.get(name) if isinstance(obj, dict) else getattr(obj, name, None)
        if value is not None:
            return getattr(value, "value", value)  # unwrap Enums
    return None


def _coerce_owner_value(owner_col: Any, user_id: Any) -> Any:
    """Cast user.id to whatever Python type the column expects."""
    if user_id is None:
        return None
    try:
        py_type = owner_col.property.columns[0].type.python_type
    except Exception:
        return user_id

    try:
        if py_type is str:
            return str(user_id)
        if py_type is int:
            return int(user_id)
        if py_type is uuid.UUID:
            return user_id if isinstance(user_id, uuid.UUID) else uuid.UUID(str(user_id))
    except (ValueError, TypeError):
        log.warning("Could not coerce user_id=%r to %s", user_id, py_type)
    return user_id


# --------------------------------------------------------------- order -> dict
def _order_to_dict(order: Any, date_field: str, items: list[Any], payment_status: Any) -> dict:
    id_field = _order_id_field()
    order_id = getattr(order, id_field, None)

    data = {
        "order_number": str(order_id)[:8] if order_id is not None else None,
        "status": _pick(order, "status", "order_status"),
        "payment_status": payment_status,  # from Payment (may be None)
        "total_inr": _pick(order, "total_amount", "total", "grand_total", "amount"),
        "placed_at": _pick(order, date_field),
        "tracking_number": _pick(order, "tracking_number", "tracking_id"),
    }
    if items:
        data["items"] = [
            {
                "name": _pick(i, "product_name", "name", "title"),
                "quantity": _pick(i, "quantity", "qty"),
                "unit_price_inr": _pick(i, "unit_price"),
            }
            for i in items
        ]
    return {k: v for k, v in data.items() if v is not None}


# --------------------------------------------------------------- loaders
async def _recent_orders(session: Any, user_id: Any, limit: int) -> tuple[list[Any], str]:
    owner_name = _find_field(Order, OWNER_FIELD, OWNER_CANDIDATES, "customer/owner")
    date_name = _find_field(Order, ORDER_DATE_FIELD, DATE_CANDIDATES, "date")

    owner_col = getattr(Order, owner_name)
    owner_value = _coerce_owner_value(owner_col, user_id)

    stmt = (
        select(Order)
        .where(owner_col == owner_value)
        .order_by(col(getattr(Order, date_name)).desc())
        .limit(limit)
    )
    return await _all(session, stmt), date_name


async def _load_items(session: Any, order_ids: list[uuid.UUID]) -> dict[uuid.UUID, list[Any]]:
    if not order_ids:
        return {}
    stmt = select(OrderItem).where(col(OrderItem.order_id).in_(order_ids))
    rows = await _all(session, stmt)
    grouped: dict[uuid.UUID, list[Any]] = {}
    for row in rows:
        grouped.setdefault(row.order_id, []).append(row)
    return grouped


async def _load_payment_statuses(
    session: Any, order_ids: list[uuid.UUID]
) -> dict[uuid.UUID, Any]:
    if not order_ids:
        return {}
    stmt = select(Payment).where(col(Payment.order_id).in_(order_ids))
    rows = await _all(session, stmt)
    return {row.order_id: _pick(row, "status") for row in rows}


# --------------------------------------------------------------- tool bodies
async def _hydrate_orders(session: Any, orders: list[Any], date_name: str) -> list[dict]:
    if not orders:
        return []
    id_field = _order_id_field()
    order_ids = [getattr(o, id_field) for o in orders]
    items_by_order = await _load_items(session, order_ids)
    payments = await _load_payment_statuses(session, order_ids)
    return [
        _order_to_dict(
            o,
            date_name,
            items_by_order.get(getattr(o, id_field), []),
            payments.get(getattr(o, id_field)),
        )
        for o in orders
    ]


async def _get_my_orders(session: Any, user_id: Any) -> dict:
    orders, date_name = await _recent_orders(session, user_id, limit=MAX_ORDERS)
    hydrated = await _hydrate_orders(session, orders, date_name)
    return {"count": len(hydrated), "orders": hydrated}


async def _get_order_status(session: Any, user_id: Any, order_ref: str) -> dict:
    ref = (order_ref or "").strip().lstrip("#").lower()
    if len(ref) < 4:
        return {
            "found": False,
            "message": "Please give at least the first 4 characters of the order number.",
        }

    id_field = _order_id_field()
    orders, date_name = await _recent_orders(session, user_id, limit=100)
    matches = [o for o in orders if str(getattr(o, id_field)).lower().startswith(ref)]

    if not matches:
        return {"found": False, "message": "No order with that number was found on this account."}
    if len(matches) > 1:
        return {"found": False, "message": "That matches more than one order. Ask for more characters."}

    hydrated = await _hydrate_orders(session, matches, date_name)
    return {"found": True, "order": hydrated[0]}


async def _search_products(session: Any, query: str) -> dict:
    q = (query or "").strip()
    if len(q) < 2:
        return {"products": []}

    name_field = _find_field(Product, PRODUCT_NAME_FIELD, PRODUCT_NAME_CANDIDATES, "name")
    stmt = select(Product).where(col(getattr(Product, name_field)).ilike(f"%{q}%"))
    if hasattr(Product, "is_active"):
        stmt = stmt.where(Product.is_active == True)  # noqa: E712
    products = await _all(session, stmt.limit(5))

    return {
        "products": [
            {
                "name": _pick(p, name_field, "title"),
                "price_inr": _pick(p, "price"),
                "stock": _pick(p, "stock", "quantity", "inventory"),
                "status": _pick(p, "status"),
                "description": (str(_pick(p, "description") or ""))[:200] or None,
            }
            for p in products
        ]
    }


# --------------------------------------------------------------- public entry
async def run_tool(name: str, raw_arguments: str, session_factory: Any, user_id: Any) -> dict:
    """Execute a tool the model asked for. Never raises; failures become a safe message."""
    if name not in {"get_my_orders", "get_order_status", "search_products"}:
        return {"error": f"Unknown tool: {name}"}

    try:
        args = json.loads(raw_arguments or "{}")
    except json.JSONDecodeError:
        return {"error": "Invalid tool arguments."}

    if session_factory is None or user_id is None:
        log.error(
            "Tool %s called without session_factory/user_id (sf=%r uid=%r)",
            name, session_factory, user_id,
        )
        return {"error": "Order lookups are not available right now."}

    try:
        async with _open_session(session_factory) as session:
            if name == "get_my_orders":
                return await _get_my_orders(session, user_id)
            if name == "get_order_status":
                return await _get_order_status(session, user_id, str(args.get("order_ref", "")))
            return await _search_products(session, str(args.get("query", "")))
    except Exception:
        log.exception("Support tool %s failed", name)
        return {"error": "Could not look that up right now."}