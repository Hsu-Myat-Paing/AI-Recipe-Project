import React, { useState } from "react";
import axios from "axios";
import "./styles/decor.css";
import { useNavigate, Link } from "react-router-dom";
import appIcon from "./assets/chat_bot.png";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const navigate = useNavigate();
  const API_BASE =
    import.meta.env.VITE_API_BASE?.trim() || "http://127.0.0.1:5000";

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg("");

    try {
      const res = await axios.post(`${API_BASE}/auth/login`, {
        email,
        password,
      });

      // ✅ FIX: accept token field names (access_token / token / accessToken)
      const token =
        res.data?.access_token || res.data?.token || res.data?.accessToken;

      if (!token) {
        console.log("Login response data:", res.data);
        throw new Error("Token missing in response");
      }

      localStorage.setItem("token", token);
      if (res?.data?.user) {
        localStorage.setItem("user", JSON.stringify(res.data.user));
      } else {
        localStorage.setItem("user", JSON.stringify({ email }));
      }
      localStorage.setItem("last_login_email", email);

      navigate("/chat");
    } catch (error) {
      console.error("Login error:", error);
      setErrorMsg("Invalid email or password");
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-container auth-container--login">
        <div className="auth-app">
          <img className="auth-app-icon" src={appIcon} alt="Cooknology icon" />
          <div className="auth-app-name">Cooknology</div>
        </div>

        <div className="auth-title">Login</div>

        <form onSubmit={handleLogin}>
          <input
            className="auth-input"
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <input
            className="auth-input"
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button className="auth-btn" type="submit">
            Login
          </button>

          {errorMsg && <p style={{ color: "red" }}>{errorMsg}</p>}
        </form>

        <div className="auth-link">
          <Link to="/forgot-password">Forgot password?</Link>
        </div>

        <div className="auth-link">
          <Link to="/signup">Don’t have an account? Sign up</Link>
        </div>
      </div>
    </div>
  );
}
