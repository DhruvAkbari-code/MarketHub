import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg, money, when } from "../api";
import Alert from "../components/Alert";

export default function Orders() {
  const [orders, setOrders] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.get("/orders", { params: { limit: 100 } })
      .then((r) => setOrders(r.data))
      .catch((e) => setErr(errMsg(e)));
  }, []);

  return (
    <>
      <h1>My orders</h1>
      <Alert error={err} />
      {orders === null ? (
        <p className="muted">Loading...</p>
      ) : orders.length === 0 ? (
        <p className="muted">You haven't placed any orders yet.</p>
      ) : (
        <div className="stack">
          {orders.map((o) => (
            <Link to={`/orders/${o.order_id}`} key={o.order_id} className="card" style={{ color: "inherit" }}>
              <div className="between">
                <strong>Order #{o.order_id.slice(0, 8)}</strong>
                <span className={`badge ${o.status}`}>{o.status.replaceAll("_", " ")}</span>
              </div>
              <div className="muted">{when(o.created_at)}</div>
              <div className="between" style={{ marginTop: 8 }}>
                <span>{o.items.map((i) => `${i.product_name} × ${i.quantity}`).join(", ")}</span>
                <span className="price">{money(o.total_amount)}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}