import { useEffect, useRef, useState } from "react";
import { api, connectSocket } from "./api";
import type { Socket } from "socket.io-client";

interface Chat { id: number; type: string; title: string; last?: string; owner_id?: number }
interface Msg { id: number; chat_id: number; user_id: number; text: string; first_name: string }

export default function Chats({ meId, active, openChatId, onOpened }: {
  meId: number; active: boolean; openChatId: number | null; onOpened: () => void;
}) {
  const [chats, setChats] = useState<Chat[]>([]);
  const [open, setOpen] = useState<Chat | null>(null);
  const socket = useRef<Socket>();
  const tries = useRef(0);

  const reload = async () => setChats(await api("/api/chats"));

  useEffect(() => {
    const s = connectSocket();
    socket.current = s;
    reload().catch(() => {});
    s.on("message:new", () => reload().catch(() => {}));
    return () => { s.disconnect(); };
  }, []);

  useEffect(() => { if (active) reload().catch(() => {}); }, [active]);

  useEffect(() => {
    if (!openChatId) { tries.current = 0; return; }
    const c = chats.find((x) => x.id === openChatId);
    if (c) { setOpen(c); onOpened(); tries.current = 0; }
    else if (tries.current++ < 3) reload().catch(() => {});
  }, [openChatId, chats]);

  const create = async (type: "group" | "channel") => {
    const title = prompt(type === "group" ? "Guruh nomi" : "Kanal nomi");
    if (!title) return;
    await api("/api/chats", "POST", { type, title, isPublic: true });
    reload();
  };

  if (open)
    return <Room chat={open} meId={meId} socket={socket.current!} onBack={() => { setOpen(null); reload(); }} />;

  return (
    <div className="page">
      <div className="row">
        <button className="small" onClick={() => create("group")}>+ Guruh</button>
        <button className="small" onClick={() => create("channel")}>+ Kanal</button>
      </div>
      {chats.length === 0 && <p className="muted center2">Chatlar yo‘q. Profildan “Xabar” tugmasini bosing yoki qidiruvdan kanalga qo‘shiling.</p>}
      {chats.map((c) => (
        <div key={c.id} className="item" onClick={() => setOpen(c)}>
          <b>{c.type === "channel" ? "📢 " : c.type === "group" ? "👥 " : "👤 "}{c.title}</b>
          <small>{c.last || "—"}</small>
        </div>
      ))}
    </div>
  );
}

function Room({ chat, meId, socket, onBack }: { chat: Chat; meId: number; socket: Socket; onBack: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const readOnly = chat.type === "channel" && chat.owner_id !== meId;

  useEffect(() => {
    api<Msg[]>(`/api/chats/${chat.id}/messages`).then(setMsgs);
    const h = (m: Msg) => m.chat_id === chat.id && setMsgs((p) => [...p, m]);
    socket.on("message:new", h);
    return () => { socket.off("message:new", h); };
  }, [chat.id]);

  useEffect(() => { end.current?.scrollIntoView(); }, [msgs]);

  const send = () => {
    if (!text.trim()) return;
    socket.emit("message:send", { chatId: chat.id, text }, (r: any) => r?.error && alert(r.error));
    setText("");
  };

  return (
    <div className="room">
      <header><button onClick={onBack}>←</button><b>{chat.title}</b></header>
      <div className="msgs">
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.user_id === meId ? "me" : ""}`}>
            {m.user_id !== meId && chat.type !== "direct" && <small>{m.first_name}</small>}
            <span>{m.text}</span>
          </div>
        ))}
        <div ref={end} />
      </div>
      {readOnly ? (
        <div className="ro">Bu kanalda faqat egasi yoza oladi</div>
      ) : (
        <div className="send">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Xabar…" />
          <button onClick={send}>➤</button>
        </div>
      )}
    </div>
  );
}
