import { Link } from "react-router-dom";
import { money } from "../api";

export default function ProductCard({ p, i = 0 }) {
  const prices = p.variants.filter((v) => v.is_active).map((v) => Number(v.price));
  const min = prices.length ? Math.min(...prices) : null;

  return (
    <Link to={`/product/${p.id}`} className="card pcard" style={{ "--i": Math.min(i, 12), padding: 20 }}>
      <div className="thumb">
        {p.images[0] ? <img src={p.images[0].url} alt={p.images[0].alt || p.name} loading="lazy" /> : "🔌"}
      </div>
      <h3>{p.name}</h3>
      <div className="price">{min !== null ? `From ${money(min)}` : "Unavailable"}</div>
    </Link>
  );
}