import { createContext, useContext, useEffect, useState } from "react";
import api, { errMsg } from "./api";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [vendorProfile, setVendorProfile] = useState(null);
  const [vendorProfileError, setVendorProfileError] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!localStorage.getItem("token")) {
      setUser(null);
      setVendorProfile(null);
      setVendorProfileError(null);
      setLoading(false);
      return null;
    }

    let me = null;
    try {
      const { data } = await api.get("/user/me");
      setUser(data);
      me = data;

      if (data.role === "vendor") {
        try {
          const { data: vp } = await api.get("/vendor/profile");
          setVendorProfile(vp);
          setVendorProfileError(null);
        } catch (e) {
          setVendorProfile(null);
          setVendorProfileError(errMsg(e));
        }
      } else {
        setVendorProfile(null);
        setVendorProfileError(null);
      }
    } catch {
      localStorage.removeItem("token");
      setUser(null);
      setVendorProfile(null);
      setVendorProfileError(null);
    }
    setLoading(false);
    return me;
  };

  useEffect(() => {
    load();
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("token", data.access_token);
    await load();
    return data.role;
  };

  const googleLogin = async (idToken) => {
    const { data } = await api.post("/auth/google", { id_token: idToken });
    localStorage.setItem("token", data.access_token);
    const me = await load();
    return { role: me?.role, isNew: data.is_new_user };
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
    setVendorProfile(null);
    setVendorProfileError(null);
  };

  const isApprovedVendor = vendorProfile?.status === "approved";

  return (
    <Ctx.Provider
      value={{
        user,
        vendorProfile,
        vendorProfileError,
        isApprovedVendor,
        loading,
        login,
        googleLogin,
        logout,
        reload: load,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}