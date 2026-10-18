import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../AuthContext";
import api, { errMsg, money } from "../api";
import Alert from "../components/Alert";

export default function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [p, setP] = useState(null);
  const [stock, setStock] = useState({});
  const [img, setImg] = useState(0);
  const [vid, setVid] = useState("");
  const [qty, setQty] = useState(1);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/products/${id}`);
        setP(data);
        setVid(data.variants.find((v) => v.is_active)?.id || "");
      } catch (e) {
        setErr(errMsg(e));
        return;
      }
      try {
        const inv = await api.get(`/inventory/product/${id}`);
        setStock(
          Object.fromEntries(
            inv.data.map((r) => [r.variant_id, r.available_qty])
          )
        );
      } catch {}
    })();
  }, [id]);

  if (err && !p) return <Alert error={err} />;
  if (!p) return <p className="muted">Loading...</p>;

  const activeVariants = p.variants.filter((v) => v.is_active);
  const variant = p.variants.find((v) => v.id === vid);
  const available = stock[vid] ?? 0;

  // every unique option name across all active variants (Size, Color, Material…)
  const optionKeys = Array.from(
    new Set(activeVariants.flatMap((v) => Object.keys(v.options || {})))
  );

  // for each option name, every distinct value present (M, L, XL / Red, Blue…)
  const optionValues = Object.fromEntries(
    optionKeys.map((k) => [
      k,
      Array.from(
        new Set(
          activeVariants.map((v) => v.options?.[k]).filter(Boolean)
        )
      ),
    ])
  );

  const needLogin = () => {
    if (user) return false;
    nav("/login", { state: { from: `/product/${id}` } });
    return true;
  };

  const addToCart = async () => {
    if (needLogin()) return;
    setErr("");
    setOk("");
    try {
      await api.post("/cart/items", {
        product_id: p.id,
        variant_id: vid,
        quantity: qty,
      });
      setOk("Added to your cart.");
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const addToWishlist = async () => {
    if (needLogin()) return;
    setErr("");
    setOk("");
    try {
      await api.post("/wishlist", { product_id: p.id, variant_id: vid });
      setOk("Saved to your wishlist.");
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  return (
    <div className="two">
      {/* Images */}
      <div>
        <div className="thumb" style={{ aspectRatio: "1/1" }}>
          {p.images[img] ? (
            <img
              src={p.images[img].url}
              alt={p.images[img].alt || p.name}
            />
          ) : (
            "🌿"
          )}
        </div>
        <div className="thumbs">
          {p.images.map((im, i) => (
            <img
              key={im.id}
              src={im.url}
              alt=""
              className={i === img ? "on" : ""}
              onClick={() => setImg(i)}
            />
          ))}
        </div>
      </div>

      {/* Info */}
      <div className="stack">
        <h1>{p.name}</h1>
        <div className="total">
          {variant ? money(variant.price) : "Unavailable"}
        </div>
        <p className="muted">{p.description}</p>

        {/* Summary: every option name and its possible values */}
        {optionKeys.length > 0 && (
          <div>
            <strong>Available options</strong>
            <div className="chips" style={{ marginTop: 10, marginBottom: 0 }}>
              {optionKeys.map((k) => (
                <span
                  key={k}
                  className="badge"
                  style={{ fontSize: 12, padding: "5px 12px" }}
                >
                  <span style={{ color: "var(--muted)" }}>{k}:</span>{" "}
                  {optionValues[k].join(" · ")}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Variant picker: one card per variant, full option tags inside */}
        <div>
          <strong>Choose variant</strong>
          <div
            style={{
              display: "grid",
              gap: 8,
              marginTop: 10,
            }}
          >
            {activeVariants.map((v) => {
              const opts = Object.entries(v.options || {});
              const isSelected = v.id === vid;
              const inStock = (stock[v.id] ?? 0) > 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    if (!inStock) return;
                    setVid(v.id);
                    setQty(1);
                  }}
                  disabled={!inStock}
                  style={{
                    textAlign: "left",
                    padding: "12px 14px",
                    border: `1px solid ${
                      isSelected ? "var(--cyan)" : "var(--border-2)"
                    }`,
                    borderRadius: 10,
                    background: isSelected
                      ? "rgba(34,211,238,0.08)"
                      : "rgba(2,6,23,0.4)",
                    cursor: inStock ? "pointer" : "not-allowed",
                    opacity: inStock ? 1 : 0.5,
                    width: "100%",
                    font: "inherit",
                    color: "inherit",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      {opts.length > 0 ? (
                        opts.map(([k, val]) => (
                          <span
                            key={k}
                            className="badge"
                            style={{ fontSize: 11 }}
                          >
                            <span style={{ color: "var(--muted)" }}>
                              {k}:
                            </span>{" "}
                            {val}
                          </span>
                        ))
                      ) : (
                        <span
                          className="badge"
                          style={{ fontSize: 11 }}
                        >
                          Standard
                        </span>
                      )}
                    </div>
                    <span
                      className="font-code"
                      style={{
                        fontSize: 14,
                        color: "var(--cyan)",
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {money(v.price)}
                    </span>
                  </div>
                  <div
                    className="muted"
                    style={{ fontSize: 12, marginTop: 6 }}
                  >
                    {inStock
                      ? `${stock[v.id]} in stock`
                      : "Out of stock"}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Current selection tags */}
        {variant && (
          <div>
            <strong>Selected</strong>
            <div
              style={{
                display: "flex",
                gap: 6,
                flexWrap: "wrap",
                marginTop: 10,
              }}
            >
              {Object.entries(variant.options || {}).length > 0 ? (
                Object.entries(variant.options).map(([k, val]) => (
                  <span
                    key={k}
                    className="badge"
                    style={{
                      fontSize: 12,
                      padding: "5px 12px",
                      background: "rgba(34,211,238,0.15)",
                      color: "var(--cyan-2)",
                      borderColor: "rgba(34,211,238,0.6)",
                    }}
                  >
                    <span style={{ opacity: 0.7 }}>{k}:</span>{" "}
                    <strong>{val}</strong>
                  </span>
                ))
              ) : (
                <span className="badge">Standard</span>
              )}
            </div>
          </div>
        )}

        {/* Stock badge */}
        <div>
          {available > 0 ? (
            <span className="badge">{available} in stock</span>
          ) : (
            <span className="badge off">Out of stock</span>
          )}
        </div>

        {/* Qty */}
        <div className="qty">
          <button onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
          <strong>{qty}</strong>
          <button
            onClick={() =>
              setQty(Math.min(20, available || 1, qty + 1))
            }
          >
            +
          </button>
        </div>

        <Alert error={err} ok={ok} />

        <div className="row">
          <button
            className="btn"
            disabled={!vid || available < 1}
            onClick={addToCart}
          >
            Add to cart
          </button>
          <button
            className="btn outline"
            disabled={!vid}
            onClick={addToWishlist}
          >
            ♡ Wishlist
          </button>
        </div>
      </div>
    </div>
  );
}