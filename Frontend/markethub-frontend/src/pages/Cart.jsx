import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg, money } from "../api";
import Alert from "../components/Alert";

export default function Cart() {
  const [cart, setCart] = useState(null);
  const [err, setErr] = useState("");

  const load = async () => {
    try {
      const { data } = await api.get("/cart");
      setCart(data);
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  useEffect(() => { load(); }, []);

  const run = async (fn) => {
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const changeQty = (l, q) =>
    q >= 1 && q <= 20 &&
    run(async () => {
      const { data } = await api.patch(`/cart/items/${l.variant_id}`, { quantity: q });
      setCart(data);
    });

  const remove = (l) =>
    run(async () => {
      const { data } = await api.delete(`/cart/items/${l.variant_id}`);
      setCart(data);
    });

  const clear = () =>
    run(async () => {
      await api.delete("/cart");
      await load();
    });

  if (!cart) return <><Alert error={err} /><p className="muted">Loading...</p></>;
  const blocked = cart.items.some((l) => !l.in_stock);

  return (
    <>
      <div className="between">
        <h1>Your cart</h1>
        {cart.items.length > 0 && <button className="btn danger small" onClick={clear}>Clear cart</button>}
      </div>
      <Alert error={err} />
      {cart.items.length === 0 ? (
        <div className="card">
          <p className="muted">Your cart is empty.</p>
          <Link className="btn" to="/">Start shopping</Link>
        </div>
      ) : (
        <div className="card">
          {cart.items.map((l) => (
            <div className="line" key={l.variant_id}>
              <div className="thumb">{l.image_url ? <img src={l.image_url} alt="" /> : "🌿"}</div>
              <div style={{ flex: 1 }}>
                <Link to={`/product/${l.product_id}`}><strong>{l.name}</strong></Link>
                <div className="muted">{Object.values(l.options).join(" / ")}</div>
                {!l.in_stock && <span className="badge off">Not enough stock</span>}
              </div>
              <div className="qty">
                <button onClick={() => changeQty(l, l.quantity - 1)}>−</button>
                <strong>{l.quantity}</strong>
                <button onClick={() => changeQty(l, l.quantity + 1)}>+</button>
              </div>
              <div style={{ width: 100, textAlign: "right" }}>
                <div className="price">{money(l.line_total)}</div>
                <div className="muted">{money(l.unit_price)} each</div>
              </div>
              <button className="btn danger small" onClick={() => remove(l)}>Remove</button>
            </div>
          ))}
          <div className="between" style={{ marginTop: 16 }}>
            <div>
              <div className="muted">{cart.total_items} item(s)</div>
              <div className="total">Subtotal {money(cart.subtotal)}</div>
              <div className="muted">Tax, shipping and coupon are added at checkout.</div>
            </div>
            <Link className="btn" to="/checkout" style={blocked ? { pointerEvents: "none", opacity: 0.5 } : {}}>
              Checkout
            </Link>
          </div>
        </div>
      )}
    </>
  );
}