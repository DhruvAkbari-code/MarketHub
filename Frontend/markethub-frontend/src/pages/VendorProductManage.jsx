import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../AuthContext";
import api, { errMsg, money } from "../api";
import Alert from "../components/Alert";
import Field from "../components/Field";

const emptyOption = () => ({ key: "", value: "" });

const variantToRows = (v) => {
  const entries = Object.entries(v.options || {});
  return entries.length
    ? entries.map(([key, value]) => ({ key, value }))
    : [emptyOption()];
};

const rowsToOptions = (rows) => {
  const out = {};
  rows.forEach((r) => {
    const k = r.key.trim();
    const val = r.value.trim();
    if (k && val) out[k] = val;
  });
  return out;
};

/* ---------- shared option editor ---------- */
function OptionsEditor({ rows, onChange }) {
  const setRow = (i, patch) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = () => onChange([...rows, emptyOption()]);
  const remove = (i) => {
    if (rows.length === 1) return;
    onChange(rows.filter((_, j) => j !== i));
  };

  return (
    <div>
      {rows.map((r, i) => (
        <div
          key={i}
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr auto",
            gap: 8,
            marginBottom: 8,
          }}
        >
          <input
            placeholder="Name (Size, Color...)"
            value={r.key}
            onChange={(e) => setRow(i, { key: e.target.value })}
          />
          <input
            placeholder="Value (M, Red...)"
            value={r.value}
            onChange={(e) => setRow(i, { value: e.target.value })}
          />
          <button
            type="button"
            className="btn danger small"
            disabled={rows.length === 1}
            onClick={() => remove(i)}
            style={{ padding: "8px 10px", minWidth: 36 }}
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" className="btn outline small" onClick={add}>
        + Add option
      </button>
    </div>
  );
}

/* ---------- one editable variant card ---------- */
function VariantCard({ productId, variant, stockRow, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [rows, setRows] = useState(variantToRows(variant));
  const [price, setPrice] = useState(String(variant.price));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const startEdit = () => {
    setRows(variantToRows(variant));
    setPrice(String(variant.price));
    setErr("");
    setEditing(true);
  };
  const cancel = () => {
    setEditing(false);
    setErr("");
  };

  const save = async () => {
    setErr("");
    const keys = rows.map((r) => r.key.trim()).filter(Boolean);
    if (new Set(keys).size !== keys.length) {
      setErr("Duplicate option names.");
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/products/${productId}/variants/${variant.id}`, {
        options: rowsToOptions(rows),
        price,
      });
      setEditing(false);
      onSaved();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };

  const toggleActive = async () => {
    setErr("");
    setBusy(true);
    try {
      await api.patch(`/products/${productId}/variants/${variant.id}`, {
        is_active: !variant.is_active,
      });
      onSaved();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };

  const remove = async () => {
    if (!confirm("Delete this variant? This cannot be undone.")) return;
    setErr("");
    setBusy(true);
    try {
      await api.delete(`/products/${productId}/variants/${variant.id}`);
      onSaved();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };

  const inUse =
    (stockRow?.available_qty || 0) > 0 || (stockRow?.sold_qty || 0) > 0;
  const optEntries = Object.entries(variant.options || {});

  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: 10,
        padding: 14,
        marginBottom: 10,
        background: "rgba(2,6,23,0.4)",
      }}
    >
      {!editing ? (
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "start",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {optEntries.length ? (
                optEntries.map(([k, val]) => (
                  <span key={k} className="badge" style={{ fontSize: 11 }}>
                    <span style={{ color: "var(--muted)" }}>{k}:</span> {val}
                  </span>
                ))
              ) : (
                <span className="badge" style={{ fontSize: 11 }}>
                  Standard
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {!variant.is_active && (
                <span className="badge off" style={{ fontSize: 11 }}>
                  hidden
                </span>
              )}
              <span className="price" style={{ fontSize: 14 }}>
                {money(variant.price)}
              </span>
            </div>
          </div>
          {stockRow && (
            <div
              className="muted font-code"
              style={{ fontSize: 12, marginTop: 6 }}
            >
              {stockRow.available_qty} available · {stockRow.sold_qty} sold
            </div>
          )}
          <Alert error={err} />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn outline small" onClick={startEdit}>
              Edit
            </button>
            <button
              className="btn outline small"
              onClick={toggleActive}
              disabled={busy}
            >
              {variant.is_active ? "Hide" : "Show"}
            </button>
            <button
              className="btn danger small"
              onClick={remove}
              disabled={busy || inUse}
              title={
                inUse
                  ? "Cannot delete: this variant has stock or sales. Hide it instead."
                  : ""
              }
            >
              Delete
            </button>
          </div>
        </>
      ) : (
        <>
          <p
            className="font-code"
            style={{
              fontSize: 12,
              color: "var(--cyan)",
              margin: "0 0 10px",
            }}
          >
            // editing variant
          </p>
          <OptionsEditor rows={rows} onChange={setRows} />
          <div className="field" style={{ marginTop: 12 }}>
            <label>Price (₹)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>
          <Alert error={err} />
          <div className="row">
            <button className="btn small" onClick={save} disabled={busy}>
              {busy ? "Saving..." : "Save variant"}
            </button>
            <button
              className="btn outline small"
              onClick={cancel}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- add new variant ---------- */
function AddVariantForm({ productId, onAdded }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState([emptyOption()]);
  const [price, setPrice] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setRows([emptyOption()]);
    setPrice("");
    setErr("");
  };

  const submit = async () => {
    setErr("");
    const keys = rows.map((r) => r.key.trim()).filter(Boolean);
    if (new Set(keys).size !== keys.length) {
      setErr("Duplicate option names.");
      return;
    }
    if (!price) {
      setErr("Price is required.");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/products/${productId}/variants`, {
        options: rowsToOptions(rows),
        price,
      });
      reset();
      setOpen(false);
      onAdded();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };

  if (!open) {
    return (
      <button className="btn outline small" onClick={() => setOpen(true)}>
        + Add variant
      </button>
    );
  }

  return (
    <div
      style={{
        border: "1px dashed var(--border-2)",
        borderRadius: 10,
        padding: 14,
        background: "rgba(2,6,23,0.3)",
      }}
    >
      <p
        className="font-code"
        style={{
          fontSize: 12,
          color: "var(--emerald)",
          margin: "0 0 10px",
        }}
      >
        // new variant
      </p>
      <OptionsEditor rows={rows} onChange={setRows} />
      <div className="field" style={{ marginTop: 12 }}>
        <label>Price (₹)</label>
        <input
          type="number"
          step="0.01"
          min="0.01"
          required
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
      </div>
      <Alert error={err} />
      <div className="row">
        <button className="btn small" onClick={submit} disabled={busy}>
          {busy ? "Adding..." : "Add variant"}
        </button>
        <button
          className="btn outline small"
          onClick={() => {
            reset();
            setOpen(false);
          }}
          disabled={busy}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/* ---------- page ---------- */
export default function VendorProductManage() {
  const { id } = useParams();
  const {
    loading,
    vendorProfile,
    vendorProfileError,
    isApprovedVendor,
    reload,
  } = useAuth();

  const [p, setP] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loadCount, setLoadCount] = useState(0); // triggers re-fetch on Retry

  const [cats, setCats] = useState([]);
  const [inv, setInv] = useState([]);
  const [f, setF] = useState({ name: "", description: "", category_id: "" });
  const [file, setFile] = useState(null);
  const [alt, setAlt] = useState("");
  const [qtys, setQtys] = useState({});
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const load = async () => {
    setLoadError("");
    setErr("");
    try {
      const { data } = await api.get("/products/me", { params: { limit: 100 } });
      if (!Array.isArray(data)) {
        setLoadError("Unexpected response from server.");
        return;
      }
      const found = data.find((x) => String(x.id) === String(id));
      if (!found) {
        setLoadError(
          `Product #${id} isn't in your store. It may belong to another ` +
            `vendor, or the link may be outdated.`
        );
        return;
      }
      setP(found);
      setF({
        name: found.name,
        description: found.description || "",
        category_id: found.category_id,
      });

      try {
        const r = await api.get(`/inventory/product/${id}`);
        setInv(Array.isArray(r.data) ? r.data : []);
      } catch {
        setInv([]);
      }
    } catch (e) {
      setLoadError(errMsg(e));
    }
  };

  useEffect(() => {
    load();
    api.get("/categories").then((r) => setCats(r.data)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, loadCount]);

  const act = async (fn, msg) => {
    setErr("");
    setOk("");
    try {
      await fn();
      setOk(msg);
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const saveDetails = (e) => {
    e.preventDefault();
    act(() => api.patch(`/products/${id}`, f), "Product saved.");
  };

  const upload = (e) => {
    e.preventDefault();
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    if (alt) fd.append("alt", alt);
    act(async () => {
      await api.post(`/products/${id}/images`, fd);
      setFile(null);
      setAlt("");
      e.target.reset();
    }, "Image uploaded.");
  };

  const move = (i, dir) => {
    if (!p) return;
    const ids = p.images.map((im) => im.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act(
      () => api.patch(`/products/${id}/images/reorder`, { image_ids: ids }),
      "Order updated."
    );
  };

  const editAlt = (im) => {
    const v = prompt("Image description (alt text):", im.alt || "");
    if (v === null) return;
    act(
      () => api.patch(`/products/${id}/images/${im.id}`, { alt: v || null }),
      "Image updated."
    );
  };

  const removeImage = (im) => {
    if (!confirm("Delete this image?")) return;
    act(() => api.delete(`/products/${id}/images/${im.id}`), "Image deleted.");
  };

  const saveStock = (v) => {
    const quantity = Number(qtys[v.id]);
    if (!quantity && quantity !== 0) return;
    const row = inv.find((r) => r.variant_id === v.id);
    act(async () => {
      if (row)
        await api.patch(`/inventory/${row.inventory_id}/restock`, { quantity });
      else
        await api.post("/inventory", {
          product_id: id,
          variant_id: v.id,
          quantity,
        });
      setQtys({ ...qtys, [v.id]: "" });
    }, row ? "Stock added." : "Stock created.");
  };

  /* ---------- render gates ---------- */

  if (loading) {
    return (
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <p className="muted" style={{ margin: 0 }}>Loading account...</p>
      </div>
    );
  }

  const statusKnown = vendorProfile !== null;
  if (statusKnown && !isApprovedVendor) {
    return (
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <h2 style={{ marginTop: 0 }}>Editing locked</h2>
        <p className="muted">
          Your store is{" "}
          <strong style={{ textTransform: "capitalize" }}>
            {vendorProfile.status}
          </strong>
          . Product editing is disabled until an admin approves your store.
        </p>
        {vendorProfile.status === "rejected" &&
          vendorProfile.rejection_reason && (
            <p
              className="font-code"
              style={{ fontSize: 12, color: "var(--danger)", marginTop: 12 }}
            >
              reason: {vendorProfile.rejection_reason}
            </p>
          )}
        <Link className="btn outline" to="/vendor" style={{ marginTop: 16 }}>
          ← Back to dashboard
        </Link>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <h2 style={{ marginTop: 0 }}>Could not load product</h2>
        <p
          className="muted"
          style={{ marginBottom: 20, wordBreak: "break-word" }}
        >
          {loadError}
        </p>
        <div
          className="row"
          style={{ justifyContent: "center", gap: 8, flexWrap: "wrap" }}
        >
          <button
            className="btn outline"
            onClick={() => setLoadCount((n) => n + 1)}
          >
            Retry
          </button>
          <Link className="btn outline" to="/vendor">
            ← Back to dashboard
          </Link>
        </div>
        {!statusKnown && vendorProfileError && (
          <p
            className="font-code"
            style={{ fontSize: 12, marginTop: 16, color: "var(--warn)" }}
          >
            store status: {vendorProfileError}
            {" — "}
            <button className="link-like font-code" onClick={reload}>
              retry
            </button>
          </p>
        )}
      </div>
    );
  }

  if (!p) {
    return (
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <p className="muted" style={{ margin: 0 }}>Loading product...</p>
      </div>
    );
  }

  /* ---------- page ---------- */

  const variants = Array.isArray(p.variants) ? p.variants : [];
  const images = Array.isArray(p.images) ? p.images : [];

  return (
    <div className="stack">
      <div className="between">
        <h1>Manage: {p.name}</h1>
        <Link className="btn outline" to="/vendor">
          ← Back
        </Link>
      </div>

      {!statusKnown && vendorProfileError && (
        <div
          className="alert error"
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <strong>Could not verify your store status.</strong>
          <span className="muted" style={{ fontSize: 12 }}>
            {vendorProfileError}
          </span>
          <button className="btn outline small" onClick={reload}>
            Retry
          </button>
        </div>
      )}

      <Alert error={err} ok={ok} />

      {/* ---- Details ---- */}
      <form className="card" onSubmit={saveDetails}>
        <h3>Details</h3>
        <Field
          label="Name"
          required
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
        <div className="field">
          <label>Category</label>
          <select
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
        <button className="btn">Save details</button>
      </form>

      {/* ---- Variants ---- */}
      <div className="card">
        <h3>Variants</h3>
        <p className="muted">
          Edit options and price for each variant, or add a new one. A variant
          with stock or sales cannot be deleted — hide it instead.
        </p>
        {variants.map((v) => (
          <VariantCard
            key={v.id}
            productId={id}
            variant={v}
            stockRow={inv.find((r) => r.variant_id === v.id)}
            onSaved={load}
          />
        ))}
        <AddVariantForm productId={id} onAdded={load} />
      </div>

      {/* ---- Stock ---- */}
      <div className="card">
        <h3>Stock</h3>
        <p className="muted">
          Enter a number to create stock for a new variant, or to add to
          existing stock.
        </p>
        <table>
          <thead>
            <tr>
              <th>Variant</th>
              <th>Price</th>
              <th>Available</th>
              <th>Sold</th>
              <th>Add stock</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => {
              const row = inv.find((r) => r.variant_id === v.id);
              const opts = Object.entries(v.options || {});
              return (
                <tr key={v.id}>
                  <td>
                    {opts.length
                      ? opts.map(([k, x]) => `${k}: ${x}`).join(", ")
                      : "Standard"}
                  </td>
                  <td>{money(v.price)}</td>
                  <td>
                    {row ? (
                      row.available_qty
                    ) : (
                      <span className="badge off">No stock record</span>
                    )}
                  </td>
                  <td>{row ? row.sold_qty : "-"}</td>
                  <td>
                    <div className="row">
                      <input
                        type="number"
                        min="0"
                        style={{ width: 90 }}
                        value={qtys[v.id] ?? ""}
                        onChange={(e) =>
                          setQtys({ ...qtys, [v.id]: e.target.value })
                        }
                      />
                      <button
                        className="btn small"
                        onClick={() => saveStock(v)}
                      >
                        {row ? "Add" : "Create"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ---- Images ---- */}
      <div className="card">
        <h3>Images ({images.length}/10)</h3>
        <form className="row" onSubmit={upload} style={{ marginBottom: 14 }}>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ flex: 2 }}
            onChange={(e) => setFile(e.target.files[0] || null)}
          />
          <input
            style={{ flex: 1 }}
            placeholder="Description (optional)"
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
          />
          <button className="btn" disabled={!file}>
            Upload
          </button>
        </form>
        {images.length === 0 && (
          <p className="muted">
            No images yet. The first image is the product thumbnail.
          </p>
        )}
        {images.map((im, i) => (
          <div className="line" key={im.id}>
            <div className="thumb">
              <img src={im.url} alt="" />
            </div>
            <div style={{ flex: 1 }}>
              <div>
                {im.alt || <span className="muted">No description</span>}
              </div>
              {i === 0 && <span className="badge">Thumbnail</span>}
            </div>
            <button
              className="btn outline small"
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              ↑
            </button>
            <button
              className="btn outline small"
              disabled={i === images.length - 1}
              onClick={() => move(i, 1)}
            >
              ↓
            </button>
            <button
              className="btn outline small"
              onClick={() => editAlt(im)}
            >
              Edit
            </button>
            <button
              className="btn danger small"
              onClick={() => removeImage(im)}
            >
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}