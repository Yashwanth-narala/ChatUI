import axios from "axios";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";

function App() {
  const [input, setInput] = useState("");
  const [chats, setChats] = useState([]); // [{id, title, messages:[{id,sender,text}]}]
  const [activeChatId, setActiveChatId] = useState(null);
  const [isSending, setIsSending] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [editingChatId, setEditingChatId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const endRef = useRef(null);

  // Load from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("chatui.chats");
    if (saved) {
      const parsed = JSON.parse(saved);
      setChats(parsed);
      if (parsed.length > 0) setActiveChatId(parsed[0].id);
    } else {
      const first = { id: Date.now(), title: "New chat", messages: [] };
      setChats([first]);
      setActiveChatId(first.id);
    }
    const savedCollapsed = localStorage.getItem("chatui.sidebarCollapsed");
    if (savedCollapsed) setSidebarCollapsed(savedCollapsed === "1");
  }, []);

  // Save to localStorage
  useEffect(() => {
    localStorage.setItem("chatui.chats", JSON.stringify(chats));
  }, [chats]);
  useEffect(() => {
    localStorage.setItem("chatui.sidebarCollapsed", sidebarCollapsed ? "1" : "0");
  }, [sidebarCollapsed]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || { id: null, title: "", messages: [] },
    [chats, activeChatId]
  );

  const canSend = useMemo(() => input.trim().length > 0 && !isSending && !!activeChatId, [input, isSending, activeChatId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat?.messages?.length]);

  const setActiveChatTitleIfNeeded = (firstUserText) => {
    if (!activeChat) return;
    if (activeChat.title === "New chat") {
      const newTitle = firstUserText.slice(0, 30).trim() || "New chat";
      setChats((prev) => prev.map((c) => (c.id === activeChat.id ? { ...c, title: newTitle } : c)));
    }
  };

  const streamBotMessage = (chatId, messageId, fullText) => {
    return new Promise((resolve) => {
      let index = 0;
      const step = 3; // characters per tick
      const interval = setInterval(() => {
        index = Math.min(index + step, fullText.length);
        const partial = fullText.slice(0, index);
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? {
                  ...c,
                  messages: c.messages.map((m) => (m.id === messageId ? { ...m, text: partial } : m)),
                }
              : c
          )
        );
        if (index >= fullText.length) {
          clearInterval(interval);
          resolve();
        }
      }, 20);
    });
  };

  const sendMessage = async () => {
    if (!canSend) return;
    const userText = input.trim();

    setChats((prev) =>
      prev.map((c) =>
        c.id === activeChatId
          ? { ...c, messages: [...c.messages, { id: Date.now(), sender: "user", text: userText }] }
          : c
      )
    );
    setInput("");
    setIsSending(true);
    setActiveChatTitleIfNeeded(userText);

    try {
      const res = await axios.post("http://127.0.0.1:8000/chat", { message: userText });
      const botText = res?.data?.reply ?? "(No response)";
      const botMessageId = Date.now() + 1;
      // add placeholder bot message
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChatId
            ? { ...c, messages: [...c.messages, { id: botMessageId, sender: "bot", text: "" }] }
            : c
        )
      );
      await streamBotMessage(activeChatId, botMessageId, botText);
    } catch (err) {
      console.error(err);
      const detail = err?.response?.data?.detail || err?.message || "Unknown error";
      const errorMsg = `Error: ${detail}`;
      setChats((prev) =>
        prev.map((c) =>
          c.id === activeChatId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  { id: Date.now() + 2, sender: "bot", text: errorMsg },
                ],
              }
            : c
        )
      );
    } finally {
      setIsSending(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), 0);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const createNewChat = () => {
    const newChat = { id: Date.now(), title: "New chat", messages: [] };
    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    setInput("");
  };

  const deleteChat = (chatId) => {
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (chatId === activeChatId) {
      const remaining = chats.filter((c) => c.id !== chatId);
      if (remaining.length) setActiveChatId(remaining[0].id);
      else {
        const newChat = { id: Date.now() + 3, title: "New chat", messages: [] };
        setChats([newChat]);
        setActiveChatId(newChat.id);
      }
    }
  };

  const beginRename = (chatId, currentTitle) => {
    setEditingChatId(chatId);
    setEditingTitle(currentTitle);
  };

  const commitRename = () => {
    if (!editingChatId) return;
    const title = editingTitle.trim() || "New chat";
    setChats((prev) => prev.map((c) => (c.id === editingChatId ? { ...c, title } : c)));
    setEditingChatId(null);
    setEditingTitle("");
  };

  const copyMessage = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      // ignore
    }
  };

  return (
    <div className={`chat-shell ${sidebarCollapsed ? "collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="sidebar-header">
          <button className="new-chat" onClick={createNewChat} title="New chat">+ New chat</button>
        </div>
        <div className="chat-list">
          {chats.map((c) => (
            <div
              key={c.id}
              className={`chat-list-item ${c.id === activeChatId ? "active" : ""}`}
              onClick={() => setActiveChatId(c.id)}
              title={c.title}
            >
              {editingChatId === c.id ? (
                <input
                  className="rename-input"
                  value={editingTitle}
                  onChange={(e) => setEditingTitle(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => { if (e.key === "Enter") commitRename(); }}
                  autoFocus
                />
              ) : (
                <span className="chat-list-title">{c.title}</span>
              )}
              <div className="chat-item-actions">
                <button className="edit-chat" title="Rename" onClick={(e) => { e.stopPropagation(); beginRename(c.id, c.title); }}>✎</button>
                <button className="delete-chat" onClick={(e) => { e.stopPropagation(); deleteChat(c.id); }} aria-label="Delete chat">✕</button>
              </div>
            </div>
          ))}
          {chats.length === 0 && <div className="empty-hint">No chats yet</div>}
        </div>
      </aside>

      <div className="chat-app">
        <header className="chat-header">
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            ☰
          </button>
          {editingChatId === activeChatId ? (
            <input
              className="title-input"
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => { if (e.key === "Enter") commitRename(); }}
              autoFocus
            />
          ) : (
            <div className="chat-title" onDoubleClick={() => beginRename(activeChatId, activeChat.title)} title="Double-click to rename">
              {activeChat.title || "Chat"}
            </div>
          )}
        </header>

        <main className="chat-main">
          <div className="messages">
            {activeChat.messages.map((m) => (
              <div key={m.id} className={`message-row ${m.sender === "user" ? "from-user" : "from-bot"}`}>
                <div className="avatar" aria-hidden>
                  {m.sender === "user" ? "🧑" : "🤖"}
                </div>
                <div className="bubble">
                  <div className="bubble-text">
                    {m.sender === "bot" ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.text}</ReactMarkdown>
                    ) : (
                      m.text
                    )}
                  </div>
                  <div className="bubble-actions">
                    <button className="copy-btn" onClick={() => copyMessage(m.text)} title="Copy">Copy</button>
                  </div>
                </div>
              </div>
            ))}
            {isSending && (
              <div className="message-row from-bot">
                <div className="avatar" aria-hidden>🤖</div>
                <div className="bubble typing">
                  <span className="dot"></span>
                  <span className="dot"></span>
                  <span className="dot"></span>
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>
        </main>

        <footer className="chat-inputbar">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type your message..."
            rows={1}
            className="input"
          />
          <button className="send-btn" onClick={sendMessage} disabled={!canSend}>
            {isSending ? "Sending..." : "Send"}
          </button>
        </footer>
      </div>
    </div>
  );
}

export default App;
