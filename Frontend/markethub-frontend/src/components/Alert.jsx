export default function Alert({ error, ok }) {
  if (!error && !ok) return null;
  return <div className={`alert ${error ? "error" : "ok"}`}>{error || ok}</div>;
}