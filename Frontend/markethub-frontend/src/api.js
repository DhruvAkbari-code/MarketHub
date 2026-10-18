import axios from "axios";

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL });

api.interceptors.request.use((cfg) => {
  const token = localStorage.getItem("token");
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => {
    const method = (r.config.method || "get").toLowerCase();
    if (method !== "get" && /^\/(cart|orders)/.test(r.config.url || "")) {
      window.dispatchEvent(new Event("cart-changed"));
    }
    return r;
  },
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem("token")) {
      localStorage.removeItem("token");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  },
);

export const errMsg = (e) => {
  const d = e.response?.data?.detail;
  if (Array.isArray(d))
    return d.map((x) => `${x.loc?.slice(-1)[0]}: ${x.msg}`).join(", ");
  return d || e.message || "Something went wrong";
};

export const money = (n) => "₹" + Number(n || 0).toFixed(2);
export const when = (d) => (d ? new Date(d).toLocaleString() : "-");

export default api;
