import { useEffect, useState } from "react";
import { api, login, Me } from "./api";
import Home from "./Home";
import Search from "./Search";
import Upload from "./Upload";
import Chats from "./Chats";
import Profile from "./Profile";

type Tab = "home" | "search" | "upload" | "chats" | "me";

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [viewUser, setViewUser] = useState<number | null>(null);
  const [openChatId, setOpenChatId] = useState<number | null>(null);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    tg?.ready();
    tg?.expand();
    try { tg?.disableVerticalSwipes?.(); } catch { /* eski versiya */ }
    login().then(setMe).catch((e) => setErr(e.message));
  }, []);

  // Telegram "Orqaga" tugmasi
  useEffect(() => {
    const bb = window.Telegram?.WebApp?.BackButton;
    if (!bb || viewUser === null) return;
    const h = () => setViewUser(null);
    bb.show(); bb.onClick(h);
    return () => { bb.offClick(h); bb.hide(); };
  }, [viewUser]);

  if (err) return <div className="center">{err}</div>;
  if (!me) return <div className="center">Yuklanmoqda…</div>;

  const goUser = (id: number) => { if (id === me.id) { setViewUser(null); setTab("me"); } else setViewUser(id); };

  const message = async (uid: number) => {
    const r = await api("/api/chats/direct", "POST", { userId: uid });
    setViewUser(null);
    setOpenChatId(r.id);
    setTab("chats");
  };

  const pane = (t: Tab) => (tab === t ? "pane" : "pane hide");

  return (
    <div className="app">
      <main>
        <div className={pane("home")}><Home meId={me.id} onUser={goUser} /></div>
        <div className={pane("search")}>
          <Search meId={me.id} onUser={goUser} onJoined={(id) => { setOpenChatId(id); setTab("chats"); }} />
        </div>
        {tab === "upload" && <div className="pane"><Upload onDone={() => setTab("home")} /></div>}
        <div className={pane("chats")}>
          <Chats meId={me.id} active={tab === "chats"} openChatId={openChatId} onOpened={() => setOpenChatId(null)} />
        </div>
        {tab === "me" && <div className="pane"><Profile userId={me.id} meId={me.id} onUser={goUser} onMessage={message} /></div>}

        {viewUser !== null && (
          <div className="overlay">
            <Profile userId={viewUser} meId={me.id} onBack={() => setViewUser(null)} onUser={goUser} onMessage={message} />
          </div>
        )}
      </main>
      <nav>
        <button className={tab === "home" ? "on" : ""} onClick={() => { setViewUser(null); setTab("home"); }}>🏠<span>Asosiy</span></button>
        <button className={tab === "search" ? "on" : ""} onClick={() => { setViewUser(null); setTab("search"); }}>🔎<span>Qidiruv</span></button>
        <button className={tab === "upload" ? "on" : ""} onClick={() => { setViewUser(null); setTab("upload"); }}>➕<span>Yuklash</span></button>
        <button className={tab === "chats" ? "on" : ""} onClick={() => { setViewUser(null); setTab("chats"); }}>💬<span>Chat</span></button>
        <button className={tab === "me" ? "on" : ""} onClick={() => { setViewUser(null); setTab("me"); }}>👤<span>Profil</span></button>
      </nav>
    </div>
  );
}
