import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errMsg, money } from "../api";
import Alert from "../components/Alert";

export default function Wishlist() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const load = () =>
    api.get("/wishlist").then((r) => setItems(r.data)).catch((e) => setErr(errMsg(e)));
  useEffect(() => { load(); }, []);

  const remove = async (w) => {
    setErr("");
    try {
      await api.delete(`/wishlist/${w.wishlist_id}`);
      load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const addToCart = async (w) => {
    setErr("");
    setOk("");
    try {
      await api.post("/cart/items", { product_id: w.product_id, variant_id: w.variant.id, quantity: 1 });
      setOk("Added to cart.");
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  return (
    <>
      <h1>My wishlist</h1>
      <Alert error={err} ok={ok} />
      {items === null ? (
        <p className="muted">Loading...</p>
      ) : items.length === 0 ? (
        <p className="muted">Nothing saved yet.</p>
      ) : (
        <div className="card">
          {items.map((w) => (
            <div className="line" key={w.wishlist_id}>
              <div className="thumb">{w.image_url ? <img src={w.image_url} alt="" /> : "🌿"}</div>
              <div style={{ flex: 1 }}>
                <Link to={`/product/${w.product_id}`}><strong>{w.product_name}</strong></Link>
                <div className="muted">{Object.values(w.variant.options).join(" / ")}</div>
                <div className="price">{money(w.variant.price)}</div>
              </div>
              <button className="btn small" onClick={() => addToCart(w)}>Add to cart</button>
              <button className="btn danger small" onClick={() => remove(w)}>Remove</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}