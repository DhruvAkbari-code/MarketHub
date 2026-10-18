import { Fragment, useEffect, useMemo, useState } from "react";
import api, { errMsg, money, when } from "../api";
import Alert from "../components/Alert";

const NEXT = {
  PAID: "CONFIRMED",
  CONFIRMED: "PROCESSING",
  PROCESSING: "SHIPPED",
  SHIPPED: "OUT_FOR_DELIVERY",
  OUT_FOR_DELIVERY: "DELIVERED",
};

const STATUS_LABELS = {
  PENDING_PAYMENT: "Pending Payment",
  PAID: "Paid",
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for Delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
};

const TAB_ORDER = [
  "PENDING_PAYMENT",
  "PAID",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

const PAGE_SIZE = 20;
const FETCH_PAGE = 100; // backend caps limit at 100
const MAX_PAGES = 20;   // hard cap → 2000 orders max

function Stat({ label, value, color }) {
  return (
    <div
      style={{
        border: "1px solid var(--border)",
        borderRadius: 10,
        padding: "10px 14px",
        background: "var(--panel)",
      }}
    >
      <div
        className="font-code muted"
        style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" }}
      >
        {label}
      </div>
      <div
        className="font-code"
        style={{ fontSize: 22, fontWeight: 700, color: color || "var(--white)", marginTop: 2 }}
      >
        {value}
      </div>
    </div>
  );
}

export default function VendorOrders() {
  const [orders, setOrders] = useState(null);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(() => new Set());
  const [expanded, setExpanded] = useState(() => new Set());
  const [busy, setBusy] = useState(false);

  // Fetch every page of orders (backend caps each page at 100).
  // On failure of the *first* page → show error. On failure of a later
  // page → keep what we have and stop. Always ends with `orders` set to
  // an array so the "Loading..." gate is never stuck.
  const load = async () => {
    setErr("");
    try {
      let all = [];
      let skip = 0;
      for (let i = 0; i < MAX_PAGES; i++) {
        let data;
        try {
          const res = await api.get("/vendor/orders", {
            params: { limit: FETCH_PAGE, skip },
          });
          data = res.data;
        } catch (inner) {
          if (all.length > 0) break; // keep what we have, stop gracefully
          throw inner;
        }
        all = all.concat(data);
        if (data.length < FETCH_PAGE) break;
        skip += FETCH_PAGE;
      }
      setOrders(all);
    } catch (e) {
      setErr(errMsg(e));
      setOrders([]); // exit loading, show empty + error + retry
    }
  };
  useEffect(() => { load(); }, []);

  /* ---------- status counts ---------- */
  const counts = useMemo(() => {
    const c = { all: orders?.length || 0 };
    (orders || []).forEach((o) => { c[o.status] = (c[o.status] || 0) + 1; });
    return c;
  }, [orders]);

  /* ---------- filtered + sorted list ---------- */
  const shown = useMemo(() => {
    let list = orders || [];
    if (status) list = list.filter((o) => o.status === status);
    if (q.trim()) {
      const n = q.trim().toLowerCase();
      list = list.filter(
        (o) =>
          o.order_id.toLowerCase().includes(n) ||
          o.items.some((i) => i.product_name.toLowerCase().includes(n))
      );
    }
    list = [...list];
    if (sort === "newest") list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (sort === "oldest") list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    if (sort === "high") list.sort((a, b) => Number(b.total_amount) - Number(a.total_amount));
    if (sort === "low") list.sort((a, b) => Number(a.total_amount) - Number(b.total_amount));
    return list;
  }, [orders, status, q, sort]);

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = shown.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [status, q, sort]);
  useEffect(() => { setSelected(new Set()); }, [status, q, sort]);

  /* ---------- selection helpers ---------- */
  const toggleSelect = (id) => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  const toggleExpand = (id) => {
    setExpanded((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  const allOnPageSelected =
    pageItems.length > 0 && pageItems.every((o) => selected.has(o.order_id));
  const selectAllOnPage = () => {
    setSelected((prev) => {
      const n = new Set(prev);
      if (allOnPageSelected) pageItems.forEach((o) => n.delete(o.order_id));
      else pageItems.forEach((o) => n.add(o.order_id));
      return n;
    });
  };

  /* ---------- advance ---------- */
  const advanceOne = async (o) => {
    const to = NEXT[o.status];
    if (!to) return;
    const body = { status: to };
    if ((to === "SHIPPED" || to === "OUT_FOR_DELIVERY") && !o.tracking_number) {
      const t = prompt(`Tracking number for order #${o.order_id.slice(0, 8)}:`);
      if (!t) return;
      body.tracking_number = t;
    }
    setErr(""); setOk("");
    try {
      await api.patch(`/vendor/orders/${o.order_id}/status`, body);
      setOk(`Order #${o.order_id.slice(0, 8)} → ${STATUS_LABELS[to]}`);
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const advanceableIds = useMemo(() => {
    return [...selected].filter((id) => {
      const o = (orders || []).find((x) => x.order_id === id);
      if (!o || !NEXT[o.status]) return false;
      const to = NEXT[o.status];
      if ((to === "SHIPPED" || to === "OUT_FOR_DELIVERY") && !o.tracking_number) return false;
      return true;
    });
  }, [selected, orders]);

  const advanceMany = async () => {
    if (advanceableIds.length === 0) return;
    if (!confirm(`Advance ${advanceableIds.length} order(s)?`)) return;
    setBusy(true); setErr(""); setOk("");
    let done = 0, failed = 0;
    for (const id of advanceableIds) {
      const o = orders.find((x) => x.order_id === id);
      try {
        await api.patch(`/vendor/orders/${o.order_id}/status`, { status: NEXT[o.status] });
        done++;
      } catch { failed++; }
    }
    setOk(`Advanced ${done} order(s)${failed ? ` · ${failed} failed` : ""}.`);
    setSelected(new Set());
    await load();
    setBusy(false);
  };

  /* ---------- loading / error gate ---------- */
  if (orders === null) {
    return (
      <>
        <div>
          <h1 style={{ margin: 0 }}>Orders</h1>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
            Manage and fulfil orders from your store.
          </p>
        </div>
        {err ? (
          <>
            <Alert error={err} />
            <button className="btn outline" onClick={load}>Retry</button>
          </>
        ) : (
          <p className="muted" style={{ marginTop: 20 }}>Loading...</p>
        )}
      </>
    );
  }

  return (
    <>
      <div className="between">
        <div>
          <h1 style={{ margin: 0 }}>Orders</h1>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
            Manage and fulfil orders from your store.
          </p>
        </div>
        <button className="btn outline small" onClick={load} disabled={busy}>
          ↻ Refresh
        </button>
      </div>

      {/* Stats */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: 12,
          marginTop: 20,
        }}
      >
        <Stat label="Total" value={counts.all} />
        <Stat label="Paid" value={counts.PAID || 0} color="var(--cyan)" />
        <Stat
          label="Shipping"
          value={(counts.SHIPPED || 0) + (counts.OUT_FOR_DELIVERY || 0)}
          color="var(--warn)"
        />
        <Stat label="Delivered" value={counts.DELIVERED || 0} color="var(--emerald)" />
      </div>

      <Alert error={err} ok={ok} />

      {/* Status tabs with counts */}
      <div className="chips" style={{ marginTop: 20, marginBottom: 12 }}>
        <button className={`chip ${status === "" ? "on" : ""}`} onClick={() => setStatus("")}>
          All ({counts.all})
        </button>
        {TAB_ORDER.map((s) => {
          const n = counts[s] || 0;
          if (n === 0 && status !== s) return null;
          return (
            <button
              key={s}
              className={`chip ${status === s ? "on" : ""}`}
              onClick={() => setStatus(s)}
            >
              {STATUS_LABELS[s]} ({n})
            </button>
          );
        })}
      </div>

      {/* Search + sort */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <input
          placeholder="search by order id or product..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ flex: 1, minWidth: 240 }}
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          style={{ padding: "8px 12px", fontSize: 13, maxWidth: 200 }}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="high">Total: high → low</option>
          <option value="low">Total: low → high</option>
        </select>
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div
          className="card"
          style={{
            marginBottom: 12,
            padding: 12,
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
            borderColor: "rgba(34,211,238,.5)",
            background: "rgba(34,211,238,.06)",
          }}
        >
          <span className="font-code" style={{ fontSize: 13 }}>
            {selected.size} selected
            {advanceableIds.length < selected.size && (
              <span className="muted">
                {" "}· {selected.size - advanceableIds.length} need tracking
              </span>
            )}
          </span>
          <button
            className="btn small"
            onClick={advanceMany}
            disabled={busy || advanceableIds.length === 0}
          >
            {busy ? "Advancing..." : `Advance ${advanceableIds.length} order(s)`}
          </button>
          <button className="btn outline small" onClick={() => setSelected(new Set())}>
            Clear
          </button>
        </div>
      )}

      {/* Empty state */}
      {shown.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: "center", marginTop: 16 }}>
          <p className="muted" style={{ margin: "0 0 16px" }}>
            {orders.length === 0
              ? "No orders yet. Once a customer buys from your store, it will appear here."
              : "No orders match your filters."}
          </p>
          {(status || q) && (
            <button
              className="btn outline small"
              onClick={() => { setStatus(""); setQ(""); }}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Compact table */}
          <div
            style={{
              border: "1px solid var(--border)",
              borderRadius: 12,
              overflow: "hidden",
              background: "var(--panel)",
            }}
          >
            <table>
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={selectAllOnPage}
                      aria-label="Select all on page"
                    />
                  </th>
                  <th>Order</th>
                  <th>Date</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th style={{ textAlign: "right" }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((o) => {
                  const isExpanded = expanded.has(o.order_id);
                  const isSelected = selected.has(o.order_id);
                  const nextStatus = NEXT[o.status];
                  const needsTracking =
                    nextStatus === "SHIPPED" || nextStatus === "OUT_FOR_DELIVERY";
                  const itemsPreview = o.items
                    .map((i) => `${i.product_name} × ${i.quantity}`)
                    .join(", ");
                  return (
                    <Fragment key={o.order_id}>
                      <tr
                        style={{
                          cursor: "pointer",
                          background: isSelected ? "rgba(34,211,238,.05)" : undefined,
                        }}
                        onClick={() => toggleExpand(o.order_id)}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(o.order_id)}
                            aria-label="Select order"
                          />
                        </td>
                        <td>
                          <span className="font-code" style={{ fontSize: 13 }}>
                            #{o.order_id.slice(0, 8)}
                          </span>
                        </td>
                        <td className="muted" style={{ fontSize: 12 }}>
                          {when(o.created_at)}
                        </td>
                        <td style={{ fontSize: 13, maxWidth: 260 }}>
                          <div
                            style={{
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {itemsPreview}
                          </div>
                          <div className="muted" style={{ fontSize: 11 }}>
                            {o.items.length} line{o.items.length === 1 ? "" : "s"}
                          </div>
                        </td>
                        <td>
                          <span className="price" style={{ fontSize: 14 }}>
                            {money(o.total_amount)}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${o.status}`}>
                            {STATUS_LABELS[o.status]}
                          </span>
                        </td>
                        <td
                          style={{ textAlign: "right" }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {nextStatus ? (
                            <button
                              className="btn small"
                              onClick={() => advanceOne(o)}
                            >
                              → {STATUS_LABELS[nextStatus]}
                            </button>
                          ) : (
                            <span className="muted" style={{ fontSize: 12 }}>—</span>
                          )}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr style={{ background: "rgba(2,6,23,.4)" }}>
                          <td colSpan={7} style={{ padding: 16 }}>
                            <div className="between" style={{ marginBottom: 10 }}>
                              <span
                                className="font-code"
                                style={{ fontSize: 12, color: "var(--muted)" }}
                              >
                                // order {o.order_id}
                              </span>
                              <button
                                className="link-like font-code"
                                style={{ fontSize: 12 }}
                                onClick={() => toggleExpand(o.order_id)}
                              >
                                collapse
                              </button>
                            </div>
                            <div style={{ display: "grid", gap: 6 }}>
                              {o.items.map((it, idx) => (
                                <div key={idx} className="between" style={{ fontSize: 13 }}>
                                  <span>{it.product_name} × {it.quantity}</span>
                                  <span className="price">{money(it.total_price)}</span>
                                </div>
                              ))}
                            </div>
                            <div
                              className="between"
                              style={{
                                marginTop: 12,
                                paddingTop: 12,
                                borderTop: "1px solid var(--border)",
                                fontSize: 13,
                              }}
                            >
                              <span className="muted">
                                Shipping: {o.shipping_method}
                                {o.tracking_number && ` · Tracking: ${o.tracking_number}`}
                              </span>
                              <strong>{money(o.total_amount)}</strong>
                            </div>
                            {needsTracking && !o.tracking_number && (
                              <p
                                className="muted"
                                style={{ fontSize: 12, margin: "8px 0 0" }}
                              >
                                ⚠️ A tracking number is required before advancing to{" "}
                                {STATUS_LABELS[nextStatus]}.
                              </p>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pageCount > 1 && (
            <div className="between" style={{ marginTop: 16 }}>
              <span className="muted font-code" style={{ fontSize: 13 }}>
                page {safePage} of {pageCount} · showing {pageItems.length} of {shown.length}
              </span>
              <div className="row">
                <button
                  className="btn outline small"
                  disabled={safePage === 1}
                  onClick={() => setPage(safePage - 1)}
                >
                  ← Prev
                </button>
                <button
                  className="btn outline small"
                  disabled={safePage === pageCount}
                  onClick={() => setPage(safePage + 1)}
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}