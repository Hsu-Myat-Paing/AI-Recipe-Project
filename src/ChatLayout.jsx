import React, { useEffect, useMemo, useRef, useState } from "react";
import Chat from "./Chat";
import "./styles/decor.css";

const LS_KEY = "recipe_chat_conversations_v3";

const API_BASE =
  import.meta.env.VITE_API_BASE?.trim() || "http://127.0.0.1:5000";

function getToken() {
  const keys = ["token", "access_token", "accessToken"];
  for (const k of keys) {
    const t = localStorage.getItem(k);
    if (t && t.trim()) return t.trim();
  }
  return null;
}

function uid() {
  return `${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function titleFromUserText(text) {
  const t = (text || "").trim().replace(/\s+/g, " ");
  if (!t) return "New chat";
  return t.length > 28 ? t.slice(0, 28) + "…" : t;
}

function isTempConversationId(id) {
  return String(id || "").startsWith("tmp_");
}

// English comment: server id can be UUID string
function isServerConversationId(id) {
  return !!id && !isTempConversationId(id);
}


function makeTempConversation() {
  return {
    id: `tmp_${uid()}`,
    title: "New chat",
    is_favourite: false,
    messages: [],
  };
}

function lsLoadByUser(userKey) {
  try {
    const raw = localStorage.getItem(`${LS_KEY}:${userKey}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function lsSaveByUser(userKey, data) {
  try {
    localStorage.setItem(`${LS_KEY}:${userKey}`, JSON.stringify(data));
  } catch { }
}

export default function ChatLayout() {
  const [lang] = useState(() => {
    const saved = localStorage.getItem("ui_lang");
    if (saved) return saved;
    return navigator.language?.toLowerCase().startsWith("ja") ? "ja" : "en";
  });
  const [dietMode, setDietMode] = useState(
    () => localStorage.getItem("diet_mode") || "any"
  );
  const [analyticsMode, setAnalyticsMode] = useState(
    () => localStorage.getItem("analytics_mode") === "true"
  );

  // Email only (no name)
  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  }, []);

  const userEmail = user?.email || "Not logged in";
  const userKey = user?.email || "guest";

  // Sidebar collapse
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Sidebar resizing
  const [sidebarW, setSidebarW] = useState(360);
  const dragRef = useRef({ dragging: false, startX: 0, startW: 360 });

  // Conversations (local cache + server load)
  const [conversations, setConversations] = useState(() => {
    const local = lsLoadByUser(userKey);
    if (local?.conversations?.length) return local.conversations;
    return [makeTempConversation()];
  });

  const [activeId, setActiveId] = useState(() => {
    const local = lsLoadByUser(userKey);
    return local?.activeId || null;
  });

  // Inline rename
  const [editingId, setEditingId] = useState(null);
  const [editingValue, setEditingValue] = useState("");

  // Logout modal
  const [showLogout, setShowLogout] = useState(false);

  const activeConversation =
    conversations.find((c) => String(c.id) === String(activeId)) ||
    conversations[0];

  // Ensure we always have a valid active conversation
  useEffect(() => {
    if (conversations.length === 0) {
      const fresh = makeTempConversation();
      setConversations([fresh]);
      setActiveId(fresh.id);
      return;
    }

    const exists = conversations.some((c) => String(c.id) === String(activeId));
    if (!activeId || !exists) {
      setActiveId(conversations[0].id);
    }
  }, [conversations, activeId]);

  // Persist locally per user
  useEffect(() => {
    lsSaveByUser(userKey, { conversations, activeId });
  }, [conversations, activeId, userKey]);

  useEffect(() => {
    localStorage.setItem("diet_mode", dietMode);
  }, [dietMode]);

  useEffect(() => {
    localStorage.setItem("analytics_mode", String(analyticsMode));
  }, [analyticsMode]);

  // Load conversation list from backend on mount
  useEffect(() => {
    const load = async () => {
      const token = getToken();
      if (!token) return;

      try {
        const res = await fetch(`${API_BASE}/chat/conversations`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (res.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          return;
        }

        if (!res.ok) throw new Error("list failed");

        const data = await res.json();
        const list = (data.conversations || []).map((c) => ({
          id: String(c.id),
          title: c.title || "New chat",
          is_favourite: false, // local only (backend not implemented)
          messages: [],
        }));

        if (list.length === 0) return;

        setConversations(list);
        setActiveId((prev) => prev || list[0].id);
      } catch {
        // Keep local fallback
      }
    };

    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load messages when opening a server conversation
  const loadMessagesIfNeeded = async (convId) => {
    const token = getToken();
    if (!token) return;
    if (!isServerConversationId(convId)) return;

    const found = conversations.find((c) => String(c.id) === String(convId));
    if (found?.messages?.length) return;

    try {
      const mr = await fetch(`${API_BASE}/chat/conversations/${convId}/messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (mr.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        return;
      }

      if (!mr.ok) return;

      const md = await mr.json();
      const msgs = (md.messages || []).map((m) => ({
        id: String(m.id),
        sender: m.sender, // "user" or "assistant"
        text: m.text || "",
        ts: Date.now(),
        attachments: [],
        isStreaming: false,
      }));

      setConversations((prev) =>
        prev.map((c) =>
          String(c.id) === String(convId) ? { ...c, messages: msgs } : c
        )
      );
    } catch { }
  };

  // Ensure activeId exists
  useEffect(() => {
    if (!activeId && conversations.length) {
      setActiveId(conversations[0].id);
    }
  }, [activeId, conversations]);

  // Sidebar drag handlers
  const onMouseDownResize = (e) => {
    if (isCollapsed) return;
    dragRef.current = { dragging: true, startX: e.clientX, startW: sidebarW };
    document.body.style.userSelect = "none";
  };

  useEffect(() => {
    const onMove = (e) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.startX;
      const next = Math.min(520, Math.max(320, dragRef.current.startW + dx));
      setSidebarW(next);
    };
    const onUp = () => {
      if (!dragRef.current.dragging) return;
      dragRef.current.dragging = false;
      document.body.style.userSelect = "auto";
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [sidebarW]);

  // Actions
  const createNewChat = () => {
    const fresh = makeTempConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setEditingId(null);
  };

  const openConversation = async (id) => {
    setActiveId(id);
    setEditingId(null);
    await loadMessagesIfNeeded(String(id));
  };

  const deleteConversation = async (id) => {
    const token = getToken();

    // remove from UI first
    setConversations((prev) => prev.filter((c) => String(c.id) !== String(id)));
    setEditingId((cur) => (cur === id ? null : cur));
    if (String(activeId) === String(id)) setActiveId(null);

    if (!token) {
      console.warn("No token, server delete skipped");
      return;
    }
    if (String(id).startsWith("tmp_")) {
      console.log("Temp conversation, server delete skipped:", id);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/chat/conversations/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });

      const text = await res.text().catch(() => "");
      console.log("DELETE status:", res.status, "body:", text);

      if (!res.ok) {
        console.error("Server delete failed. It will come back after login.");
      }
    } catch (e) {
      console.error("deleteConversation failed:", e);
    }
  };

  const renameConversation = async (id, title) => {
    const t = (title || "").trim();
    if (!t) return;

    // 1) Update UI immediately
    setConversations((prev) =>
      prev.map((c) => (String(c.id) === String(id) ? { ...c, title: t } : c))
    );

    const token = getToken();
    if (!token) return;
    if (String(id).startsWith("tmp_")) return; // not in DB yet

    // 2) Update DB
    try {
      const res = await fetch(`${API_BASE}/chat/conversations/${id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: t }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        console.error("Rename failed:", res.status, body);
      }
    } catch (e) {
      console.error("Rename request failed:", e);
    }
  };


  const toggleFavourite = (id) => {
    setConversations((prev) =>
      prev.map((c) =>
        String(c.id) === String(id)
          ? { ...c, is_favourite: !c.is_favourite }
          : c
      )
    );
  };

  // Called by Chat.jsx
  const handleAddUserMessage = ({ userText = "", attachments = [] }) => {
    const convId = activeConversation?.id;
    if (!convId) return;

    setConversations((prev) =>
      prev.map((c) => {
        if (String(c.id) !== String(convId)) return c;
        const shouldAutoTitle = (c.title || "New chat") === "New chat" && userText.trim();

        return {
          ...c,
          title: shouldAutoTitle ? titleFromUserText(userText) : c.title,
          messages: [
            ...c.messages,
            {
              id: `u_${uid()}`,
              sender: "user",
              text: userText,
              ts: Date.now(),
              attachments,
              isStreaming: false,
            },
          ],
        };
      })
    );
  };

  const handleAddBotMessageEmpty = () => {
    const convId = activeConversation?.id;
    if (!convId) return null;
    const botId = `b_${uid()}`;

    setConversations((prev) =>
      prev.map((c) =>
        String(c.id) === String(convId)
          ? {
            ...c,
            messages: [
              ...c.messages,
              {
                id: botId,
                sender: "assistant",
                text: "",
                ts: Date.now(),
                attachments: [],
                isStreaming: true,
              },
            ],
          }
          : c
      )
    );

    return botId;
  };

  const handleSetBotMessageText = (botId, text, done = false) => {
    const convId = activeConversation?.id;
    if (!convId) return;

    setConversations((prev) =>
      prev.map((c) => {
        if (String(c.id) !== String(convId)) return c;
        return {
          ...c,
          messages: c.messages.map((m) =>
            String(m.id) === String(botId)
              ? { ...m, text: text || "", isStreaming: !done }
              : m
          ),
        };
      })
    );
  };

  // When backend returns the real conversation_id, swap temp id -> server id
  const handleUpdateConversationId = (oldId, newId) => {
    setConversations((prev) =>
      prev.map((c) => (String(c.id) === String(oldId) ? { ...c, id: String(newId) } : c))
    );
    if (String(activeId) === String(oldId)) setActiveId(String(newId));
  };

  const handleUpdateConversationTitle = (convId, firstUserText) => {
    // Let backend set it too, but we keep UI consistent immediately
    const t = titleFromUserText(firstUserText);
    setConversations((prev) =>
      prev.map((c) => (String(c.id) === String(convId) ? { ...c, title: t } : c))
    );
  };

  const doLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/";
  };

  const sidebarWidth = isCollapsed ? 72 : sidebarW;

  const favourites = conversations.filter((c) => c.is_favourite);
  const history = conversations.filter((c) => !c.is_favourite);

  return (
    <div className="chatgpt-layout">
      <aside
        className={`sidebar ${isCollapsed ? "collapsed" : ""}`}
        style={{
          width: sidebarWidth,
          minWidth: sidebarWidth,
          flexBasis: sidebarWidth,
          flexGrow: 0,
          flexShrink: 0,
        }}
      >
        <div className="sidebar-top">
          <button
            className="sidebar-collapse-btn"
            type="button"
            onClick={() => setIsCollapsed((v) => !v)}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label="Toggle sidebar"
          >
            <span className="collapse-icon">«</span>
          </button>
        </div>

        {!isCollapsed && (
          <div className="sidebar-modes">
            <div className="mode-title">Mode</div>
            <div className="mode-buttons">
              <button
                type="button"
                className={`mode-btn ${dietMode === "diet" ? "active" : ""}`}
                onClick={() => setDietMode("diet")}
              >
                Diet (低カロリー)
              </button>
              <button
                type="button"
                className={`mode-btn ${dietMode === "any" ? "active" : ""}`}
                onClick={() => setDietMode("any")}
              >
                Any (なんでも)
              </button>
            </div>
            <button
              type="button"
              className={`mode-toggle-btn ${analyticsMode ? "on" : "off"}`}
              onClick={() => setAnalyticsMode((v) => !v)}
              aria-pressed={analyticsMode}
            >
              <span className="mode-toggle-text">Analytics (アレルゲン)</span>
              <span className="mode-toggle-pill">
                {analyticsMode ? "ON" : "OFF"}
              </span>
            </button>
            <div className="mode-hint">レシピ詳細にアレルゲン表示</div>
          </div>
        )}

        {!isCollapsed && (
          <button className="new-chat-btn" onClick={createNewChat} type="button">
            New Chat
          </button>
        )}

        {!isCollapsed && (
          <>
            <div className="sidebar-section">
              <h4>History</h4>
              <ul className="sidebar-list">
                {history.map((c) => (
                  <HistoryItem
                    key={c.id}
                    title={c.title}
                    active={String(c.id) === String(activeId)}
                    onOpen={() => openConversation(c.id)}
                    onToggleFav={() => toggleFavourite(c.id)}
                    onDelete={() => deleteConversation(c.id)}
                    onRename={() => {
                      setEditingId(c.id);
                      setEditingValue(c.title || "");
                    }}
                    isEditing={String(editingId) === String(c.id)}
                    editingValue={editingValue}
                    setEditingValue={setEditingValue}
                    onCommit={() => {
                      const t = (editingValue || "").trim();
                      setEditingId(null);
                      if (t) renameConversation(c.id, t);
                    }}
                    onCancel={() => setEditingId(null)}
                  />
                ))}
              </ul>
            </div>

            <div className="sidebar-section">
              <h4>Favourites</h4>
              <ul className="sidebar-list">
                {favourites.map((c) => (
                  <HistoryItem
                    key={c.id}
                    title={c.title}
                    active={String(c.id) === String(activeId)}
                    onOpen={() => openConversation(c.id)}
                    onToggleFav={() => toggleFavourite(c.id)}
                    onDelete={() => deleteConversation(c.id)}
                    onRename={() => {
                      setEditingId(c.id);
                      setEditingValue(c.title || "");
                    }}
                    isEditing={String(editingId) === String(c.id)}
                    editingValue={editingValue}
                    setEditingValue={setEditingValue}
                    onCommit={() => {
                      const t = (editingValue || "").trim();
                      setEditingId(null);
                      if (t) renameConversation(c.id, t);
                    }}
                    onCancel={() => setEditingId(null)}
                    isFav
                  />
                ))}
              </ul>
            </div>
          </>
        )}

        <div className="sidebar-bottom">
          <button
            className="user-card"
            type="button"
            onClick={() => setShowLogout(true)}
            title="Log out"
          >
            <div className="user-avatar">
              {(userEmail || "U").slice(0, 2).toUpperCase()}
            </div>

            {!isCollapsed && (
              <div className="user-meta">
                <div className="user-name">{userEmail}</div>
                <div className="user-sub">
                  {getToken() ? "Logged in" : "Not logged in"}
                </div>
              </div>
            )}

            {!isCollapsed && <div className="user-logout">Log out</div>}
          </button>
        </div>

        {!isCollapsed && (
          <div className="sidebar-resizer" onMouseDown={onMouseDownResize} />
        )}
      </aside>

      {!isCollapsed && (
        <div
          className="sidebar-backdrop"
          onClick={() => setIsCollapsed(true)}
          aria-hidden="true"
        />
      )}

      <main className="chat-main">
        <Chat
          lang={lang}
          dietMode={dietMode}
          analyticsMode={analyticsMode}
          onToggleSidebar={() => setIsCollapsed((v) => !v)}
          conversation={activeConversation}
          onAddLocalUserMessage={handleAddUserMessage}
          onCreateEmptyBotMessage={handleAddBotMessageEmpty}
          onSetBotMessageText={handleSetBotMessageText}
          onUpdateConversationId={handleUpdateConversationId}
          onUpdateConversationTitle={handleUpdateConversationTitle}
        />
      </main>

      {showLogout && (
        <div className="modal-overlay" onMouseDown={() => setShowLogout(false)}>
          <div className="modal-card" onMouseDown={(e) => e.stopPropagation()}>
            <div className="modal-title">Log out?</div>
            <div className="modal-desc">You will be signed out from this device.</div>

            <div className="modal-actions">
              <button className="modal-btn ghost" onClick={() => setShowLogout(false)}>
                Cancel
              </button>
              <button className="modal-btn danger" onClick={doLogout}>
                Log out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HistoryItem({
  title,
  active,
  onOpen,
  onRename,
  onDelete,
  onToggleFav,
  isEditing,
  editingValue,
  setEditingValue,
  onCommit,
  onCancel,
  isFav,
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (!open) return;
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (isEditing) setTimeout(() => inputRef.current?.focus(), 0);
  }, [isEditing]);

  return (
    <li className={`sidebar-item-row ${active ? "active" : ""}`}>
      {!isEditing ? (
        <button type="button" className="sidebar-item-btn" onClick={onOpen}>
          <span className="sidebar-item-title">{title}</span>
        </button>
      ) : (
        <input
          ref={inputRef}
          className="sidebar-rename-input"
          value={editingValue}
          onChange={(e) => setEditingValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onCommit();
            if (e.key === "Escape") onCancel();
          }}
          onBlur={onCommit}
        />
      )}

      <div className="sidebar-item-menu" ref={menuRef}>
        <button
          type="button"
          className="dots-btn"
          onClick={() => setOpen((v) => !v)}
          aria-label="Menu"
          title="Menu"
        >
          ⋯
        </button>

        {open && (
          <div className="dots-menu">
            <button
              type="button"
              className="dots-menu-item"
              onClick={() => {
                setOpen(false);
                onToggleFav();
              }}
            >
              {isFav ? "Remove from favourites" : "Add to favourites"}
            </button>

            <button
              type="button"
              className="dots-menu-item"
              onClick={() => {
                setOpen(false);
                onRename();
              }}
            >
              Rename
            </button>

            <button
              type="button"
              className="dots-menu-item danger"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
