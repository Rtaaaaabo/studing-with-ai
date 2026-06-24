"use client";

import { useEffect, useRef, useState } from "react";

type Message = {
  role: "user" | "assistant";
  text: string;
  images?: string[]; // data URLs
};

const STORAGE_KEY = "study-with-ai-history";

// 画像を縮小して data URL 化（通信量とトークン削減）
async function fileToCompressedDataUrl(file: File, maxSize = 1568): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });

  let { width, height } = img;
  if (width > maxSize || height > maxSize) {
    const scale = maxSize / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const messagesRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 履歴の読み込み
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setMessages(JSON.parse(saved));
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  // 履歴の保存
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      /* ignore（容量超過など） */
    }
  }, [messages, hydrated]);

  // 自動スクロール
  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading]);

  async function handleFiles(files: FileList | null) {
    if (!files) return;
    const urls: string[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      try {
        urls.push(await fileToCompressedDataUrl(file));
      } catch {
        /* skip */
      }
    }
    setPendingImages((prev) => [...prev, ...urls]);
  }

  function removePending(idx: number) {
    setPendingImages((prev) => prev.filter((_, i) => i !== idx));
  }

  function autoGrow() {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 140) + "px";
  }

  async function send() {
    const text = input.trim();
    if ((!text && pendingImages.length === 0) || loading) return;

    const userMessage: Message = {
      role: "user",
      text,
      images: pendingImages.length ? pendingImages : undefined,
    };

    const history = [...messages, userMessage];
    setMessages([...history, { role: "assistant", text: "" }]);
    setInput("");
    setPendingImages([]);
    setLoading(true);
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map((m) => ({
            role: m.role,
            text: m.text,
            images: m.images,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "通信に失敗しました。");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: "assistant", text: acc };
          return next;
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "エラーが発生しました。";
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = { role: "assistant", text: `[エラー] ${msg}` };
        return next;
      });
    } finally {
      setLoading(false);
    }
  }

  function clearHistory() {
    if (messages.length === 0) return;
    if (confirm("会話履歴を消去しますか？")) {
      setMessages([]);
    }
  }

  const lastIsEmptyAssistant =
    loading &&
    messages.length > 0 &&
    messages[messages.length - 1].role === "assistant" &&
    messages[messages.length - 1].text === "";

  return (
    <div className="app">
      <header className="header">
        <h1>📚 Study with AI</h1>
        <button className="clear" onClick={clearHistory}>
          履歴を消去
        </button>
      </header>

      <div className="messages" ref={messagesRef}>
        {messages.length === 0 && (
          <div className="empty">
            <div className="big">📷</div>
            <p>
              教科書や問題集を撮影して質問しよう。
              <br />
              続けて質問もできます。
            </p>
          </div>
        )}

        {messages.map((m, i) => {
          const isLast = i === messages.length - 1;
          if (lastIsEmptyAssistant && isLast && m.role === "assistant") {
            return (
              <div key={i} className="bubble ai">
                <span className="typing">
                  <span />
                  <span />
                  <span />
                </span>
              </div>
            );
          }
          return (
            <div key={i} className={`bubble ${m.role === "user" ? "user" : "ai"}`}>
              {m.images?.map((src, j) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={j} src={src} alt="添付画像" />
              ))}
              {m.text}
            </div>
          );
        })}
      </div>

      <div className="composer">
        {pendingImages.length > 0 && (
          <div className="previews">
            {pendingImages.map((src, i) => (
              <div className="preview" key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="プレビュー" />
                <button onClick={() => removePending(i)}>×</button>
              </div>
            ))}
          </div>
        )}

        <div className="input-row">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = "";
            }}
          />

          <button
            className="icon-btn"
            aria-label="カメラで撮影"
            onClick={() => cameraInputRef.current?.click()}
          >
            📷
          </button>
          <button
            className="icon-btn"
            aria-label="画像を選択"
            onClick={() => galleryInputRef.current?.click()}
          >
            🖼️
          </button>

          <textarea
            ref={textareaRef}
            value={input}
            placeholder="質問を入力..."
            rows={1}
            onChange={(e) => {
              setInput(e.target.value);
              autoGrow();
            }}
          />

          <button
            className="send-btn"
            disabled={loading || (!input.trim() && pendingImages.length === 0)}
            onClick={send}
          >
            送信
          </button>
        </div>
      </div>
    </div>
  );
}
