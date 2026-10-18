import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { errMsg, money } from "../api";
import Alert from "../components/Alert";

const SHIPPING = [
  ["STANDARD", "Standard (₹49)"],
  ["EXPRESS", "Express (₹99)"],
  ["OVERNIGHT", "Overnight (₹199)"],
  ["PICKUP", "Pickup (free)"],
];

export default function Checkout() {
  const nav = useNavigate();
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState("");
  const [shipping, setShipping] = useState("STANDARD");
  const [coupon, setCoupon] = useState("");
  const [summary, setSummary] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const body = () => ({
    address_id: addressId,
    shipping_method: shipping,
    ...(coupon.trim() ? { coupon_code: coupon.trim() } : {}),
  });

  const preview = async () => {
    setErr("");
    try {
      const { data } = await api.post("/checkout/summary", body());
      setSummary(data);
    } catch (e) {
      setSummary(null);
      setErr(errMsg(e));
    }
  };

  useEffect(() => {
    api.get("/user/addresses")
      .then((r) => {
        setAddresses(r.data);
        const def = r.data.find((a) => a.is_default) || r.data[0];
        if (def) setAddressId(def.id);
      })
      .catch((e) => setErr(errMsg(e)))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => { if (addressId) preview(); }, [addressId, shipping]);

  const place = async () => {
    setBusy(true);
    setErr("");
    try {
      await api.post("/orders", body());
      nav("/orders");
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };

  if (ready && addresses.length === 0)
    return (
      <div className="card">
        <h2>Add a delivery address first</h2>
        <Link className="btn" to="/profile">Go to profile</Link>
      </div>
    );

  return (
    <div className="two">
      <div className="stack">
        <h1>Checkout</h1>
        <Alert error={err} />

        <div className="card">
          <h3>1. Delivery address</h3>
          {addresses.map((a) => (
            <label key={a.id} className="row" style={{ marginBottom: 8, cursor: "pointer" }}>
              <input type="radio" checked={addressId === a.id} onChange={() => setAddressId(a.id)} />
              <span>
                <strong>{a.label}</strong> · {a.full_name}, {a.line1}
                {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.postal_code}
              </span>
            </label>
          ))}
        </div>

        <div className="card">
          <h3>2. Shipping method</h3>
          <select value={shipping} onChange={(e) => setShipping(e.target.value)}>
            {SHIPPING.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </div>

        <div className="card">
          <h3>3. Coupon</h3>
          <div className="row">
            <input style={{ flex: 1 }} placeholder="Coupon code (optional)" value={coupon}
              onChange={(e) => setCoupon(e.target.value)} />
            <button className="btn outline" onClick={preview}>Apply</button>
          </div>
        </div>
      </div>

      <div className="card" style={{ alignSelf: "start", marginTop: 52 }}>
        <h3>4. Order summary</h3>
        {!summary ? (
          <p className="muted">Choose an address to see totals.</p>
        ) : (
          <>
            {summary.orders.map((g, i) => (
              <div key={g.vendor_id} style={{ marginBottom: 14 }}>
                {summary.orders.length > 1 && <div className="muted">Order {i + 1} (separate seller)</div>}
                {g.items.map((it) => (
                  <div className="between" key={it.variant_id}>
                    <span>{it.product_name} × {it.quantity}</span>
                    <span>{money(it.total_price)}</span>
                  </div>
                ))}
                <hr style={{ borderColor: "var(--border)" }} />
                <div className="between"><span>Subtotal</span><span>{money(g.subtotal)}</span></div>
                <div className="between"><span>GST (18%)</span><span>{money(g.tax_amount)}</span></div>
                <div className="between"><span>Shipping</span><span>{money(g.shipping_cost)}</span></div>
                <div className="between"><span>Discount</span><span>−{money(g.discount_amount)}</span></div>
                <div className="between"><strong>Total</strong><strong>{money(g.total_amount)}</strong></div>
              </div>
            ))}
            <div className="between total"><span>Grand total</span><span>{money(summary.grand_total)}</span></div>
            <button className="btn block" style={{ marginTop: 14 }} disabled={busy} onClick={place}>
              {busy ? "Placing order..." : "Place order"}
            </button>
            <p className="muted">You pay for each order from the Orders page.</p>
          </>
        )}
      </div>
    </div>
  );
}