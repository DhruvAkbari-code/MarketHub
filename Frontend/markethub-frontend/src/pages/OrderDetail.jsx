import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { errMsg, money, when } from "../api";
import Alert from "../components/Alert";

const loadRazorpay = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Could not load Razorpay checkout."));
    document.body.appendChild(s);
  });

export default function OrderDetail() {
  const { id } = useParams();
  const [o, setO] = useState(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const load = async () => {
    try {
      const { data } = await api.get(`/orders/${id}`);
      setO(data);
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  useEffect(() => { load(); }, [id]);

  const pay = async () => {
    setErr("");
    setOk("");
    try {
      const { data: p } = await api.post("/payments/create", { order_id: id });
      await loadRazorpay();
      new window.Razorpay({
        key: p.key_id,
        amount: p.amount,
        currency: p.currency,
        order_id: p.razorpay_order_id,
        name: "MarketHub",
        description: `Order #${id.slice(0, 8)}`,
        theme: { color: "#3a9a58" },
        handler: async (r) => {
          try {
            await api.post("/payments/verify", {
              razorpay_order_id: r.razorpay_order_id,
              razorpay_payment_id: r.razorpay_payment_id,
              razorpay_signature: r.razorpay_signature,
            });
            setOk("Payment successful!");
            load();
          } catch (e) {
            setErr(errMsg(e));
          }
        },
      }).open();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const cancel = async () => {
    if (!confirm("Cancel this order?")) return;
    setErr("");
    try {
      const { data } = await api.post(`/orders/${id}/cancel`);
      setO(data);
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  if (!o) return <><Alert error={err} /><p className="muted">Loading...</p></>;

  return (
    <div className="card">
      <div className="between">
        <h2>Order #{o.order_id.slice(0, 8)}</h2>
        <span className={`badge ${o.status}`}>{o.status.replaceAll("_", " ")}</span>
      </div>
      <p className="muted">
        Placed {when(o.created_at)}
        {o.paid_at && <> · Paid {when(o.paid_at)}</>}
        {o.tracking_number && <> · Tracking {o.tracking_number}</>}
      </p>
      <Alert error={err} ok={ok} />

      <table>
        <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead>
        <tbody>
          {o.items.map((i) => (
            <tr key={i.order_item_id}>
              <td><Link to={`/product/${i.product_id}`}>{i.product_name}</Link></td>
              <td>{i.quantity}</td>
              <td>{money(i.unit_price)}</td>
              <td>{money(i.total_price)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="stack" style={{ maxWidth: 300, marginLeft: "auto", marginTop: 16, gap: 6 }}>
        <div className="between"><span>Subtotal</span><span>{money(o.subtotal)}</span></div>
        <div className="between"><span>GST</span><span>{money(o.tax_amount)}</span></div>
        <div className="between"><span>Shipping ({o.shipping_method})</span><span>{money(o.shipping_cost)}</span></div>
        <div className="between"><span>Discount</span><span>−{money(o.discount_amount)}</span></div>
        <div className="between total"><span>Total</span><span>{money(o.total_amount)}</span></div>
      </div>

      <div className="row" style={{ marginTop: 18 }}>
        {o.status === "PENDING_PAYMENT" && (
          <>
            <button className="btn" onClick={pay}>Pay now</button>
            <button className="btn danger" onClick={cancel}>Cancel order</button>
          </>
        )}
        <button className="btn outline" onClick={load}>Refresh status</button>
        <Link to="/orders" className="btn outline">All orders</Link>
      </div>
      {o.status === "PENDING_PAYMENT" && (
        <p className="muted">Razorpay test mode: use UPI id <code>success@razorpay</code>.</p>
      )}
    </div>
  );
}