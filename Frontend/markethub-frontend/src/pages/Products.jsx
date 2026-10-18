import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api, { errMsg } from "../api";
import Alert from "../components/Alert";
import ProductCard from "../components/ProductCard";

const SORTS = [
  ["featured", "Featured"],
  ["low", "Price: Low to High"],
  ["high", "Price: High to Low"],
  ["name", "Name: A to Z"],
];

const priceOf = (p) => {
  const active = p.variants.filter((v) => v.is_active);
  return active.length ? Math.min(...active.map((v) => Number(v.price))) : 0;
};

export default function Products() {
  const [params, setParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [cats, setCats] = useState([]);
  const [q, setQ] = useState(params.get("q") || "");
  const [cat, setCat] = useState(params.get("cat") || "");
  const [sort, setSort] = useState(params.get("sort") || "featured");
  const [minPrice, setMinPrice] = useState(params.get("min") || "");
  const [maxPrice, setMaxPrice] = useState(params.get("max") || "");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get("/categories").then((r) => setCats(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setErr("");
      try {
        const { data } = await api.get("/products", { params: { limit: 100 } });
        setProducts(data);
      } catch (e) {
        setErr(errMsg(e));
      }
      setLoading(false);
    })();
  }, []);

  // keep URL in sync — every filter is bookmarkable
  useEffect(() => {
    const next = {};
    if (q.trim()) next.q = q.trim();
    if (cat) next.cat = cat;
    if (sort !== "featured") next.sort = sort;
    if (minPrice !== "") next.min = minPrice;
    if (maxPrice !== "") next.max = maxPrice;
    setParams(next, { replace: true });
  }, [q, cat, sort, minPrice, maxPrice, setParams]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = products.filter((p) => {
      if (cat && p.category_id !== cat) return false;
      if (needle && !p.name.toLowerCase().includes(needle)) return false;
      const price = priceOf(p);
      if (minPrice !== "" && price < Number(minPrice)) return false;
      if (maxPrice !== "" && price > Number(maxPrice)) return false;
      return true;
    });
    if (sort === "low") list = [...list].sort((a, b) => priceOf(a) - priceOf(b));
    if (sort === "high") list = [...list].sort((a, b) => priceOf(b) - priceOf(a));
    if (sort === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [products, q, cat, sort, minPrice, maxPrice]);

  const activeCat = cats.find((c) => c.id === cat)?.name;
  const hasFilters =
    q.trim() || cat || sort !== "featured" || minPrice !== "" || maxPrice !== "";

  const reset = () => {
    setQ("");
    setCat("");
    setSort("featured");
    setMinPrice("");
    setMaxPrice("");
  };

  return (
    <>
      {/* Page header */}
      <section
        className="bg-grid"
        style={{
          borderBottom: "1px solid var(--border)",
          padding: "56px var(--pad-x)",
        }}
      >
        <p className="tag">// shop</p>
        <h1 style={{ margin: "8px 0 12px" }}>All gear</h1>
        <p className="muted" style={{ margin: 0, maxWidth: 560 }}>
          Search, filter and sort everything on the marketplace.
        </p>
      </section>

      {/* Sidebar + results */}
      <section className="products-layout">
        {/* LEFT: filters */}
        <aside className="filter-panel">
          <div className="between" style={{ marginBottom: 18 }}>
            <p className="tag" style={{ margin: 0 }}>// filters</p>
            {hasFilters && (
              <button
                type="button"
                className="link-like font-code"
                onClick={reset}
                style={{ fontSize: 12 }}
              >
                reset
              </button>
            )}
          </div>

          {/* Search */}
          <div className="filter-group">
            <label className="filter-label">Search</label>
            <div className="search-box" style={{ padding: 4 }}>
              <span className="prompt" style={{ paddingLeft: 8 }}>&gt;</span>
              <input
                placeholder="search products..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                style={{ flex: 1, fontSize: 13, padding: 6 }}
              />
            </div>
          </div>

          {/* Category */}
          <div className="filter-group">
            <label className="filter-label">Category</label>
            <div className="filter-list">
              <button
                type="button"
                className={`filter-item ${cat === "" ? "on" : ""}`}
                onClick={() => setCat("")}
              >
                All categories
              </button>
              {cats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`filter-item ${cat === c.id ? "on" : ""}`}
                  onClick={() => setCat(c.id)}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Price range */}
          <div className="filter-group">
            <label className="filter-label">Price (₹)</label>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <input
                type="number"
                placeholder="Min"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                style={{ padding: "8px 10px", fontSize: 13 }}
              />
              <input
                type="number"
                placeholder="Max"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                style={{ padding: "8px 10px", fontSize: 13 }}
              />
            </div>
          </div>

          {/* Sort */}
          <div className="filter-group">
            <label className="filter-label">Sort by</label>
            <div className="filter-list">
              {SORTS.map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  className={`filter-item ${sort === v ? "on" : ""}`}
                  onClick={() => setSort(v)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* RIGHT: results */}
        <div style={{ minWidth: 0 }}>
          <div className="between" style={{ marginBottom: 20 }}>
            <p className="font-code muted" style={{ margin: 0, fontSize: 13 }}>
              {loading
                ? "loading..."
                : `${shown.length} result${shown.length === 1 ? "" : "s"}`}
              {activeCat && ` in ${activeCat}`}
              {q.trim() && ` for "${q.trim()}"`}
            </p>
            {hasFilters && (
              <button className="btn outline small" onClick={reset}>
                Clear filters
              </button>
            )}
          </div>

          <Alert error={err} />

          {loading ? (
            <div className="grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton" style={{ "--i": i }} />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <div className="card" style={{ textAlign: "center", padding: 48 }}>
              <p className="muted" style={{ margin: "0 0 16px" }}>
                No products match your filters.
              </p>
              <button className="btn outline" onClick={reset}>
                Clear filters
              </button>
            </div>
          ) : (
            <div className="grid">
              {shown.map((p, i) => (
                <ProductCard key={p.id} p={p} i={i} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}