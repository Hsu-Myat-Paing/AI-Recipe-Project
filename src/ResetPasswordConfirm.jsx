import React, { useState } from "react";
import axios from "axios";
import { useSearchParams, useNavigate } from "react-router-dom";
import "./styles/decor.css";

export default function ResetPasswordConfirm() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const API_BASE =
    import.meta.env.VITE_API_BASE?.trim() || "http://127.0.0.1:5000";

  if (!token) {
    return <p style={{ textAlign: "center" }}>Invalid request</p>;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      await axios.post(`${API_BASE}/auth/reset-password`, {
        token,
        password,
      });
      navigate("/login");
    } catch {
      setError("Reset failed");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-title">Set New Password</div>

      {error && <p style={{ color: "red" }}>{error}</p>}

      <form onSubmit={handleSubmit}>
        <input
          className="auth-input"
          type="password"
          placeholder="New password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button className="auth-btn">Reset Password</button>
      </form>
    </div>
  );
}
