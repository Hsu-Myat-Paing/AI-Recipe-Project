import React, { useState } from "react";
import axios from "axios";
import "./styles/decor.css";
import { useNavigate, Link } from "react-router-dom";

const ALLERGENS_MANDATORY = [
  { code: "egg", label: "卵 (Egg)" },
  { code: "milk", label: "乳 (Milk)" },
  { code: "wheat", label: "小麦 (Wheat)" },
  { code: "buckwheat", label: "そば (Buckwheat)" },
  { code: "peanut", label: "落花生 (Peanut)" },
  { code: "shrimp", label: "えび (Shrimp)" },
  { code: "crab", label: "かに (Crab)" },
  { code: "walnut", label: "くるみ (Walnut)" },
];

const ALLERGENS_RECOMMENDED = [
  { code: "abalone", label: "あわび (Abalone)" },
  { code: "squid", label: "いか (Squid)" },
  { code: "salmon_roe", label: "いくら (Salmon roe)" },
  { code: "orange", label: "オレンジ (Orange)" },
  { code: "cashew_nut", label: "カシューナッツ (Cashew nut)" },
  { code: "kiwifruit", label: "キウイフルーツ (Kiwifruit)" },
  { code: "beef", label: "牛肉 (Beef)" },
  { code: "sesame", label: "ごま (Sesame)" },
  { code: "salmon", label: "さけ (Salmon)" },
  { code: "mackerel", label: "さば (Mackerel)" },
  { code: "soybean", label: "大豆 (Soybean)" },
  { code: "chicken", label: "鶏肉 (Chicken)" },
  { code: "banana", label: "バナナ (Banana)" },
  { code: "pork", label: "豚肉 (Pork)" },
  { code: "peach", label: "もも (Peach)" },
  { code: "yam", label: "やまいも (Yam)" },
  { code: "apple", label: "りんご (Apple)" },
  { code: "gelatin", label: "ゼラチン (Gelatin)" },
  { code: "almond", label: "アーモンド (Almond)" },
  { code: "macadamia_nut", label: "マカダミアナッツ (Macadamia nut)" },
];

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(""); // error text
  const [selectedAllergens, setSelectedAllergens] = useState([]);
  const [noneSelected, setNoneSelected] = useState(false);
  const navigate = useNavigate();
  const API_BASE =
    import.meta.env.VITE_API_BASE?.trim() || "http://127.0.0.1:5000";

  const toggleAllergen = (code) => {
    if (code === "none") {
      setNoneSelected((prev) => {
        const next = !prev;
        if (next) setSelectedAllergens([]);
        return next;
      });
      return;
    }

    setNoneSelected(false);
    setSelectedAllergens((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setMessage("");

    if (!noneSelected && selectedAllergens.length === 0) {
      setMessage("アレルゲンを選択してください（該当なしの場合は「なし」を選択）。");
      return;
    }

    try {
      const res = await axios.post(`${API_BASE}/auth/signup`, {
        email,
        password,
        allergens: noneSelected ? ["none"] : selectedAllergens,
      });

      console.log("Signup Response:", res.data);

      // If your backend returns token on signup, keep this.
      // If it doesn't, remove this line and redirect to /login instead.
      if (res?.data?.token) {
        localStorage.setItem("token", res.data.token);
      }
      if (res?.data?.user) {
        localStorage.setItem("user", JSON.stringify(res.data.user));
      }

      // go chat (or change to /login if you want)
      navigate("/chat");
    } catch (error) {
      console.log("Signup Failed:", error);
      setMessage(
        error?.response?.data?.error ||
          "Signup failed — email may already exist."
      );
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-title">Signup</div>

      <form onSubmit={handleSignup}>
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

        <div className="allergen-box">
          <div className="allergen-title">Allergen Check (required)</div>
          <div className="allergen-note">
            該当がなければ「なし」を選択してください。
          </div>

          <label className="allergen-item">
            <input
              type="checkbox"
              checked={noneSelected}
              onChange={() => toggleAllergen("none")}
            />
            <span>特になし / None</span>
          </label>

          <div className="allergen-group-title">必須 8品目</div>
          <div className="allergen-list">
            {ALLERGENS_MANDATORY.map((a) => (
              <label key={a.code} className="allergen-item">
                <input
                  type="checkbox"
                  checked={selectedAllergens.includes(a.code)}
                  onChange={() => toggleAllergen(a.code)}
                  disabled={noneSelected}
                />
                <span>{a.label}</span>
              </label>
            ))}
          </div>

          <details className="allergen-details">
            <summary>推奨 20品目（開く）</summary>
            <div className="allergen-list">
              {ALLERGENS_RECOMMENDED.map((a) => (
                <label key={a.code} className="allergen-item">
                  <input
                    type="checkbox"
                    checked={selectedAllergens.includes(a.code)}
                    onChange={() => toggleAllergen(a.code)}
                    disabled={noneSelected}
                  />
                  <span>{a.label}</span>
                </label>
              ))}
            </div>
          </details>
        </div>

        <button className="auth-btn" type="submit">
          Signup
        </button>

        {message && <p className="auth-error">{message}</p>}
      </form>

      <div className="auth-link">
        <Link to="/login">Already have an account? Login</Link>
      </div>
    </div>
  );
}
