import React, { useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import "./styles/decor.css";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const API_BASE =
    import.meta.env.VITE_API_BASE?.trim() || "http://127.0.0.1:5000";
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      const res = await axios.post(`${API_BASE}/auth/forgot-password`, {
        email: email.trim().toLowerCase(),
      });

      const apiMessage =
        res?.data?.message ||
        "If the email exists, a reset link has been sent.";
      setMessage(apiMessage);
    } catch (err) {
      setError(err?.response?.data?.error || "Something went wrong.");
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-title">Forgot Password</div>

      {message && <p style={{ color: "green" }}>{message}</p>}
      {error && <p style={{ color: "red" }}>{error}</p>}

      <form onSubmit={handleSubmit}>
        <input
          className="auth-input"
          type="email"
          placeholder="Enter your email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <button className="auth-btn">Continue</button>
      </form>

      <div className="auth-link">
        <Link to="/login">Back to Login</Link>
      </div>
    </div>
  );
}
