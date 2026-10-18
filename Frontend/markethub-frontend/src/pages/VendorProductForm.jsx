import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";
import Field from "../components/Field";

const emptyOption = () => ({ key: "", value: "" });
const emptyVariant = () => ({
  options: [emptyOption(), emptyOption()],
  price: "",
});

export default function VendorProductForm() {
  const nav = useNavigate();
  const { vendorProfile, isApprovedVendor } = useAuth();
  const [cats, setCats] = useState([]);
  const [f, setF] = useState({ category_id: "", name: "", description: "" });
  const [variants, setVariants] = useState([emptyVariant()]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get("/categories").then((r) => {
      setCats(r.data);
      if (r.data[0]) setF((x) => ({ ...x, category_id: r.data[0].id }));
    });
  }, []);

  const setVar = (i, patch) =>
    setVariants(variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));

  const addVariant = () => setVariants([...variants, emptyVariant()]);

  const removeVariant = (i) =>
    setVariants(variants.filter((_, j) => j !== i));

  const setOption = (vi, oi, patch) => {
    setVariants(
      variants.map((v, j) => {
        if (j !== vi) return v;
        return {
          ...v,
          options: v.options.map((o, k) =>
            k === oi ? { ...o, ...patch } : o
          ),
        };
      })
    );
  };

  const addOption = (vi) =>
    setVariants(
      variants.map((v, j) =>
        j === vi ? { ...v, options: [...v.options, emptyOption()] } : v
      )
    );

  const removeOption = (vi, oi) =>
    setVariants(
      variants.map((v, j) => {
        if (j !== vi) return v;
        if (v.options.length === 1) return v;
        return { ...v, options: v.options.filter((_, k) => k !== oi) };
      })
    );

  const submit = async (e) => {
    e.preventDefault();
    setErr("");

    for (let i = 0; i < variants.length; i++) {
      const keys = variants[i].options
        .map((o) => o.key.trim())
        .filter(Boolean);
      if (new Set(keys).size !== keys.length) {
        setErr(`Variant ${i + 1}: duplicate option names.`);
        return;
      }
    }

    setBusy(true);
    try {
      const payload = {
        category_id: f.category_id,
        name: f.name,
        description: f.description || null,
        variants: variants.map((v) => {
          const opts = {};
          v.options.forEach((o) => {
            const k = o.key.trim();
            const val = o.value.trim();
            if (k && val) opts[k] = val;
          });
          return { options: opts, price: v.price };
        }),
      };
      const { data } = await api.post("/products", payload);
      nav(`/vendor/products/${data.id}`);
    } catch (ex) {
      setErr(errMsg(ex));
    }
    setBusy(false);
  };

  /* ---------- gates ---------- */

  if (vendorProfile === null) {
    // still loading vendor profile — avoids a flash of the form for pending vendors
    return <p className="muted">Loading...</p>;
  }

  if (!isApprovedVendor) {
    return (
      <div
        className="card form"
        style={{ maxWidth: 560, textAlign: "center", padding: 48 }}
      >
        <h2 style={{ marginTop: 0 }}>Product creation locked</h2>
        <p className="muted" style={{ marginBottom: 20 }}>
          Your store status is{" "}
          <strong style={{ textTransform: "capitalize" }}>
            {vendorProfile.status}
          </strong>
          . You can add products once an admin approves your store.
        </p>
        {vendorProfile.status === "rejected" &&
          vendorProfile.rejection_reason && (
            <p
              className="font-code"
              style={{
                fontSize: 12,
                color: "var(--danger)",
                marginBottom: 20,
              }}
            >
              reason: {vendorProfile.rejection_reason}
            </p>
          )}
        <Link to="/vendor" className="btn outline">
          ← Back to dashboard
        </Link>
      </div>
    );
  }

  /* ---------- form ---------- */

  return (
    <form className="card form" style={{ maxWidth: 720 }} onSubmit={submit}>
      <h2>New product</h2>
      <Alert error={err} />

      {cats.length === 0 && (
        <p className="muted">
          No categories exist yet. Ask an admin to create one.
        </p>
      )}

      <div className="field">
        <label>Category</label>
        <select
          required
          value={f.category_id}
          onChange={(e) => setF({ ...f, category_id: e.target.value })}
        >
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <Field
        label="Name"
        required
        maxLength={200}
        value={f.name}
        onChange={(e) => setF({ ...f, name: e.target.value })}
      />

      <div className="field">
        <label>Description</label>
        <textarea
          rows={3}
          value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })}
        />
      </div>

      <h3 style={{ marginTop: 20 }}>Variants</h3>
      <p className="muted" style={{ marginTop: -4 }}>
        Add one row per option (e.g. Size = M, Color = Red, Material = Cotton).
        A variant with no options is treated as <code>Standard</code>.
      </p>

      {variants.map((v, vi) => (
        <div
          key={vi}
          style={{
            border: "1px solid var(--border)",
            borderRadius: 10,
            padding: 14,
            marginBottom: 12,
            background: "rgba(2, 6, 23, 0.4)",
          }}
        >
          <div className="between" style={{ marginBottom: 10 }}>
            <strong className="font-code" style={{ fontSize: 13 }}>
              Variant {vi + 1}
            </strong>
            {variants.length > 1 && (
              <button
                type="button"
                className="btn danger small"
                onClick={() => removeVariant(vi)}
              >
                Remove variant
              </button>
            )}
          </div>

          <p
            style={{
              fontFamily: "var(--code)",
              fontSize: 11,
              color: "var(--muted)",
              margin: "4px 0 8px",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
            }}
          >
            Options
          </p>

          {v.options.map((o, oi) => (
            <div
              key={oi}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr auto",
                gap: 8,
                marginBottom: 8,
              }}
            >
              <input
                placeholder="Name (Size, Color...)"
                value={o.key}
                onChange={(e) => setOption(vi, oi, { key: e.target.value })}
              />
              <input
                placeholder="Value (M, Red...)"
                value={o.value}
                onChange={(e) => setOption(vi, oi, { value: e.target.value })}
              />
              <button
                type="button"
                className="btn danger small"
                disabled={v.options.length === 1}
                onClick={() => removeOption(vi, oi)}
                aria-label="Remove option"
                style={{ padding: "8px 10px", minWidth: 36 }}
              >
                ×
              </button>
            </div>
          ))}

          <button
            type="button"
            className="btn outline small"
            onClick={() => addOption(vi)}
            style={{ marginTop: 4 }}
          >
            + Add option
          </button>

          <div className="field" style={{ marginTop: 14, marginBottom: 0 }}>
            <label>Price (₹)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={v.price}
              onChange={(e) => setVar(vi, { price: e.target.value })}
            />
          </div>
        </div>
      ))}

      <button
        type="button"
        className="btn outline small"
        onClick={addVariant}
        style={{ marginBottom: 20 }}
      >
        + Add another variant
      </button>

      <button className="btn block" disabled={busy || !f.category_id}>
        {busy ? "Creating..." : "Create product"}
      </button>

      <p className="muted">
        After creating it, you'll add images and stock on the next page.
      </p>
    </form>
  );
}