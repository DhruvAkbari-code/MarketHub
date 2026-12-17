import { Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import ProtectedRoute from "./components/ProtectedRoute";
import Shop from "./pages/Shop";
import Products from "./pages/Products";
import ProductDetail from "./pages/ProductDetail";
import Login from "./pages/Login";
import Register from "./pages/Register";
import VerifyEmail from "./pages/VerifyEmail";
import { ForgotPassword, ResetPassword } from "./pages/PasswordReset";
import Cart from "./pages/Cart";
import Checkout from "./pages/Checkout";
import Orders from "./pages/Orders";
import OrderDetail from "./pages/OrderDetail";
import Wishlist from "./pages/Wishlist";
import Profile from "./pages/Profile";
import VendorProducts from "./pages/VendorProducts";
import VendorProductForm from "./pages/VendorProductForm";
import VendorProductManage from "./pages/VendorProductManage";
import VendorOrders from "./pages/VendorOrders";
import VendorPolicies from "./pages/VendorPolicies";
import Admin from "./pages/Admin";
import SupportChat from "./pages/SupportChat";
import SupportPolicies from "./pages/SupportPolicies";

const AUTH_PATHS = ["/login", "/register", "/register-vendor"];

export default function App() {
  const location = useLocation();
  const isAuth = AUTH_PATHS.includes(location.pathname);

  return (
    <>
      <Navbar />
      <main className={isAuth ? "auth-shell" : "container"}>
        <div className={isAuth ? "auth-shell-inner" : "page"} key={location.pathname}>
          <Routes location={location}>
            <Route path="/" element={<Shop />} />
            <Route path="/products" element={<Products />} />
            <Route path="/product/:id" element={<ProductDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/register-vendor" element={<Register vendor />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* any logged-in user */}
            <Route element={<ProtectedRoute />}>
              <Route path="/cart" element={<Cart />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/orders/:id" element={<OrderDetail />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/support-chat" element={<SupportChat />} />
            </Route>

            {/* vendors only */}
            <Route element={<ProtectedRoute roles={["vendor"]} />}>
              <Route path="/vendor" element={<VendorProducts />} />
              <Route path="/vendor/products/new" element={<VendorProductForm />} />
              <Route path="/vendor/products/:id" element={<VendorProductManage />} />
              <Route path="/vendor/orders" element={<VendorOrders />} />
              <Route path="/vendor/policies" element={<VendorPolicies />} />
            </Route>

            {/* admins only */}
            <Route element={<ProtectedRoute roles={["admin"]} />}>
              <Route path="/admin" element={<Admin />} />
            </Route>

            {/* admin + support staff */}
            <Route element={<ProtectedRoute roles={["admin", "support"]} />}>
              <Route path="/support/policies" element={<SupportPolicies />} />
            </Route>

            <Route path="*" element={<p className="muted">Page not found.</p>} />
          </Routes>
        </div>
      </main>
      <Footer />
    </>
  );
}