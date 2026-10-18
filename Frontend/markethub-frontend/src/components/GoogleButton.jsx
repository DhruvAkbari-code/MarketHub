import { GoogleLogin } from "@react-oauth/google";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { errMsg } from "../api";

export default function GoogleButton({ onError, text = "continue_with" }) {
  const { googleLogin } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();

  if (!import.meta.env.VITE_GOOGLE_CLIENT_ID) return null;

  return (
    <div className="google-wrap">
      <GoogleLogin
        text={text}
        shape="rectangular"
        theme="filled_black"
        size="large"
        width="360"
        onSuccess={async (res) => {
          // Guards against the case where Google returns onSuccess but with no
          // credential, which would send `{}` -> FastAPI 422 "id_token missing".
          if (!res?.credential) {
            onError("Google returned no credential. Check your VITE_GOOGLE_CLIENT_ID / authorized origins.");
            return;
          }
          try {
            const { role } = await googleLogin(res.credential);
            const home = role === "vendor" ? "/vendor" : role === "admin" ? "/admin" : "/";
            nav(loc.state?.from || home, { replace: true });
          } catch (e) {
            onError(errMsg(e));
          }
        }}
        onError={() => onError("Google sign-in was cancelled or failed.")}
      />
    </div>
  );
}