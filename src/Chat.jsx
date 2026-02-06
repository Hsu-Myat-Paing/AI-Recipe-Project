import React, { useEffect, useMemo, useRef, useState } from "react";
import "./styles/decor.css";
import axios from "axios";

// must be inside src/assets/
import botAvatar from "./assets/chat_bot.png";

export default function Chat({
  lang,
  dietMode,
  analyticsMode,
  onToggleSidebar,
  conversation,
  onAddLocalUserMessage,
  onCreateEmptyBotMessage,
  onSetBotMessageText,
  onUpdateConversationId,
  onUpdateConversationTitle,
}) {
  const messages = conversation?.messages || [];
  const conversationId = conversation?.id;

  const [input, setInput] = useState("");
  const bottomRef = useRef(null);

  // files (multiple)
  const fileInputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);

  // attach menu
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const attachMenuRef = useRef(null);

  // camera modal
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState("environment");
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [liveAnnotations, setLiveAnnotations] = useState([]);
  const scanInFlightRef = useRef(false);
  const scanTimerRef = useRef(null);

  // ===== API base =====
  const API_BASE =
    import.meta.env.VITE_API_BASE?.trim() || "http://127.0.0.1:5000";

  // ===== TOKEN helper =====
  const getToken = () => {
    const keys = ["token", "access_token", "accessToken"];
    for (const k of keys) {
      const t = localStorage.getItem(k);
      if (t && t.trim()) return t.trim();
    }
    return null;
  };

  const isTempConversationId = (id) => String(id || "").startsWith("tmp_");

  // English comment: server id can be UUID string, so just check "not temp"
  const isServerConversationId = (id) => !!id && !isTempConversationId(id);


  // ===== Before-send preview URLs (composer only) =====
  const previewUrls = useMemo(() => {
    return selectedFiles.map((f) => ({
      name: f.name,
      url: URL.createObjectURL(f),
      type: f.type,
    }));
  }, [selectedFiles]);

  // Cleanup composer previews (safe)
  useEffect(() => {
    return () => {
      previewUrls.forEach((p) => URL.revokeObjectURL(p.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewUrls.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ===== Attach menu actions =====
  const openFilePicker = () => {
    setShowAttachMenu(false);
    fileInputRef.current?.click();
  };

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setSelectedFiles((prev) => [...prev, ...files]);
  };

  const removeSelectedFileByIndex = (idx) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
    setTimeout(() => {
      if (fileInputRef.current && selectedFiles.length <= 1) {
        fileInputRef.current.value = "";
      }
    }, 0);
  };

  // ===== Camera =====
  const stopCamera = () => {
    const s = streamRef.current;
    if (s) {
      s.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async (facingMode) => {
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      console.error(err);
      alert(
        "Camera could not be opened.\n\nTip: On mobile, camera usually requires HTTPS (not http)."
      );
      setCameraOpen(false);
    }
  };

  const openCamera = () => {
    setShowAttachMenu(false);
    setCameraOpen(true);
  };

  const closeCamera = () => {
    setCameraOpen(false);
    stopCamera();
  };

  const switchCamera = () => {
    setCameraFacing((prev) => (prev === "environment" ? "user" : "environment"));
  };

  const takePhoto = () => {
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera_${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        setSelectedFiles((prev) => [...prev, file]);
        closeCamera();
      },
      "image/jpeg",
      0.92
    );
  };

  const captureFrameBase64 = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return null;

    const vw = video.videoWidth || 0;
    const vh = video.videoHeight || 0;
    if (!vw || !vh) return null;

    const maxW = 640;
    const scale = Math.min(1, maxW / vw);
    const cw = Math.max(1, Math.round(vw * scale));
    const ch = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;

    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, cw, ch);

    return canvas.toDataURL("image/jpeg", 0.7);
  };

  const runLiveDetection = async () => {
    if (!cameraOpen) return;
    if (scanInFlightRef.current) return;

    const token = getToken();
    if (!token) return;

    const dataUrl = captureFrameBase64();
    if (!dataUrl) return;

    scanInFlightRef.current = true;
    try {
      const res = await fetch(`${API_BASE}/vision/detect`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ image: dataUrl }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "detect failed");

      const detections = (data?.detections || []).map((d, idx) => ({
        id: d.id || `${d.label || "det"}_${idx}`,
        x: d.bbox?.x ?? 0,
        y: d.bbox?.y ?? 0,
        w: d.bbox?.w ?? 0,
        h: d.bbox?.h ?? 0,
        label: d.label || (d.is_unknown ? "Unknown" : ""),
        score: typeof d.score === "number" ? d.score : null,
        color: d.is_unknown ? "#fbbf24" : "#67ff7a",
      }));

      setLiveAnnotations(detections);
    } catch (err) {
      console.error(err);
      setLiveAnnotations([]);
    } finally {
      scanInFlightRef.current = false;
    }
  };

  useEffect(() => {
    if (!cameraOpen) return;
    startCamera(cameraFacing);
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOpen, cameraFacing]);

  useEffect(() => {
    if (!cameraOpen) {
      setLiveAnnotations([]);
      scanInFlightRef.current = false;
      if (scanTimerRef.current) {
        clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      return;
    }

    scanTimerRef.current = setInterval(runLiveDetection, 900);

    return () => {
      if (scanTimerRef.current) {
        clearInterval(scanTimerRef.current);
        scanTimerRef.current = null;
      }
      scanInFlightRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOpen, cameraFacing]);

  // close attach menu on outside click
  useEffect(() => {
    const onDown = (e) => {
      if (!showAttachMenu) return;
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target)) {
        setShowAttachMenu(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [showAttachMenu]);

  // ===== Typing effect (stream into a specific bot message id) =====
  const typeOut = async (botId, fullText, speedMs = 14) => {
    if (!botId) return;
    onSetBotMessageText?.(botId, "", false);

    let i = 0;
    return new Promise((resolve) => {
      const timer = setInterval(() => {
        i += 1;
        onSetBotMessageText?.(botId, fullText.slice(0, i), false);
        if (i >= fullText.length) {
          clearInterval(timer);
          onSetBotMessageText?.(botId, fullText, true);
          resolve();
        }
      }, speedMs);
    });
  };

  const fileToDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const sendMessage = async () => {
    if (!input.trim() && selectedFiles.length === 0) return;

    const token = getToken();
    const userText = input.trim();
    const filesSnapshot = [...selectedFiles];

    // Build attachments for UI (use DataURL so it never breaks later)
    let attachments = [];
    let firstImageBase64 = null;

    if (filesSnapshot.length > 0) {
      try {
        const dataUrls = await Promise.all(filesSnapshot.map(fileToDataUrl));
        attachments = dataUrls.map((url, i) => ({
          name: filesSnapshot[i].name,
          type: filesSnapshot[i].type,
          previewUrl: url,
        }));

        // Send ONLY the base64 part to backend (no "data:image/...;base64,")
        const firstUrl = dataUrls[0] || "";
        firstImageBase64 = firstUrl.includes(",")
          ? firstUrl.split(",", 2)[1]
          : firstUrl;
      } catch (e) {
        console.error("fileToDataUrl failed", e);
        attachments = [];
        firstImageBase64 = null;
      }
    }

    // 1) Add user message locally
    onAddLocalUserMessage?.({ userText, attachments });

    // 2) Create empty bot message (for streaming)
    const botId = onCreateEmptyBotMessage?.();

    // reset UI
    setInput("");
    setSelectedFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setShowAttachMenu(false);

    if (!token) {
      const msg =
        lang === "ja"
          ? "ログインしてください（トークンが見つかりません）。"
          : "Please log in (token not found).";
      await typeOut(botId, msg, 12);
      return;
    }

    // Prepare payload
    const payload = {
      message: userText,
      lang,
      image: firstImageBase64, // can be null
      offset: 0,
      diet_mode: dietMode,
      analytics_mode: analyticsMode,
    };

    // IMPORTANT: continue same conversation if it is a real server id
    if (isServerConversationId(conversationId)) {
      payload.conversation_id = String(conversationId);
    }

    try {
      const res = await axios.post(`${API_BASE}/chat`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const serverConvId = res?.data?.conversation_id;

      // If we were in a temp conversation, swap it to server conversation id
      if (serverConvId && isTempConversationId(conversationId)) {
        onUpdateConversationId?.(conversationId, String(serverConvId));

        // Optionally sync title on first message
        if (userText) {
          onUpdateConversationTitle?.(String(serverConvId), userText);
        }
      }

      const botReply =
        res?.data?.reply || (lang === "ja" ? "返答なし" : "No reply");

      await typeOut(botId, botReply, 14);
    } catch (error) {
      const status = error?.response?.status;

      if (status === 401) {
        // Token expired -> force re-login
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        const msg =
          lang === "ja"
            ? "ログインが切れました。もう一度ログインしてください。"
            : "Your session expired. Please log in again.";
        await typeOut(botId, msg, 12);
        return;
      }

      console.error(error);
      const msg =
        lang === "ja"
          ? "サーバーに接続できませんでした。"
          : "Error: Could not connect to server.";
      await typeOut(botId, msg, 12);
    }
  };

  return (
    <div className="chat-wrapper">
      <div className="chat-header">
        <button
          type="button"
          className="chat-menu-btn"
          aria-label="Toggle sidebar"
          onClick={onToggleSidebar}
        >
          ☰
        </button>
        <div className="chat-title">Cooknology</div>
      </div>

      <div className="chat-body">
        {messages.map((msg, idx) => {
          const prev = messages[idx - 1];
          const sameAsPrev = prev && prev.sender === msg.sender;
          const isBot = msg.sender !== "user";
          const attachments =
            msg.sender === "user" && Array.isArray(msg.attachments)
              ? msg.attachments.filter((a) => a.previewUrl)
              : [];
          const hasText =
            typeof msg.text === "string" && msg.text.trim().length > 0;
          const attachmentsOnly = attachments.length > 0 && !hasText;

          return (
            <div
              key={msg.id}
              className={`message-row ${
                msg.sender === "user" ? "user-row" : "bot-row"
              } ${sameAsPrev ? "grouped" : ""}`}
            >
              {/* Bot avatar */}
              {isBot && !sameAsPrev && (
                <img
                  className="bot-avatar"
                  src={botAvatar}
                  alt="Bot"
                  draggable="false"
                />
              )}

              <div
                className={`message ${
                  msg.sender === "user" ? "user-message" : "bot-message"
                } ${attachmentsOnly ? "attachments-only" : ""}`}
              >
                {msg.text}

                {attachments.length > 0 && (
                  <div
                    className={`bubble-attachments ${
                      attachments.length === 1 ? "single" : ""
                    }`}
                  >
                    {attachments.map((a) => (
                      <div className="bubble-attachment" key={a.previewUrl}>
                        <img src={a.previewUrl} alt={a.name} />
                      </div>
                    ))}
                  </div>
                )}

                {!!msg.isStreaming && (
                  <span className="typing-dots" aria-label="typing">
                    <span className="dot" />
                    <span className="dot" />
                    <span className="dot" />
                  </span>
                )}
              </div>
            </div>
          );
        })}

        <div ref={bottomRef} />
      </div>

      <div className="chat-composer">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: "none" }}
          onChange={handleFileChange}
        />

        {previewUrls.length > 0 && (
          <div className="preview-grid">
            {previewUrls.map((p, idx) => (
              <div className="preview-item" key={p.url}>
                <img src={p.url} alt={p.name} />
                <button
                  type="button"
                  className="preview-x"
                  onClick={() => removeSelectedFileByIndex(idx)}
                  aria-label="Remove"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="composer-box">
          <div className="composer-attach-wrap" ref={attachMenuRef}>
            <button
              type="button"
              className={`composer-attach ${showAttachMenu ? "open" : ""}`}
              onClick={() => setShowAttachMenu((v) => !v)}
              aria-label="Open attachments"
              title="Attach"
            >
              +
            </button>

            {showAttachMenu && (
              <div className="attach-menu">
                <button
                  type="button"
                  className="attach-item"
                  onClick={openFilePicker}
                >
                  <span>Add photos</span>
                </button>

                <button type="button" className="attach-item" onClick={openCamera}>
                  <span>Use camera</span>
                </button>
              </div>
            )}
          </div>

          <input
            className="composer-input composer-input-big"
            placeholder={lang === "ja" ? "メッセージを入力…" : "Type your message..."}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
          />

          <button type="button" className="composer-send" onClick={sendMessage}>
            Send
          </button>
        </div>
      </div>

      {cameraOpen && (
        <div className="camera-modal">
          <div className="camera-top">
            <button className="camera-top-btn" onClick={closeCamera} type="button">
              ✕
            </button>
          </div>

          <div className="camera-stage">
            <video ref={videoRef} className="camera-video" playsInline />
            <div className="camera-annotations" aria-hidden="true">
              {liveAnnotations.map((a) => (
                <div
                  key={a.id}
                  className="camera-annotation"
                  style={{
                    left: `${a.x * 100}%`,
                    top: `${a.y * 100}%`,
                    width: `${a.w * 100}%`,
                    height: `${a.h * 100}%`,
                    borderColor: a.color || "#67ff7a",
                  }}
                >
                  {a.label ? (
                    <div className="camera-annotation-label">
                      {a.label}
                      {typeof a.score === "number"
                        ? ` ${Math.round(a.score * 100)}%`
                        : ""}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="camera-bottom">
            <button type="button" className="camera-btn" onClick={switchCamera}>
              Switch
            </button>

            <button
              type="button"
              className="camera-shutter"
              onClick={takePhoto}
              aria-label="Take photo"
            />

            <button type="button" className="camera-btn" onClick={openFilePicker}>
              Gallery
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
