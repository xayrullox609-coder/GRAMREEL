import { useEffect, useState } from "react";
import { api } from "./api";
import { Avatar } from "./ui";

interface C { id: number; text: string; first_name: string; username?: string; photo_url?: string }

export default function Comments({ postId, onClose, onAdded }: { postId: number; onClose: () => void; onAdded: () => void }) {
  const [list, setList] = useState<C[]>([]);
  const [text, setText] = useState("");

  const load = () => api<C[]>(`/api/reels/${postId}/comments`).then(setList).catch(() => {});
  useEffect(() => { load(); }, []);

  const send = async () => {
    if (!text.trim()) return;
    await api(`/api/reels/${postId}/comments`, "POST", { text });
    setText("");
    onAdded();
    load();
  };

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><b>Izohlar</b><button onClick={onClose}>✕</button></div>
        <div className="sheet-list">
          {list.length === 0 && <p className="muted">Hali izoh yo‘q. Birinchi bo‘ling!</p>}
          {list.map((c) => (
            <div key={c.id} className="comment">
              <Avatar url={c.photo_url} name={c.first_name} size={32} />
              <div><b>{c.username ? "@" + c.username : c.first_name}</b><p>{c.text}</p></div>
            </div>
          ))}
        </div>
        <div className="send">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Izoh yozing…" />
          <button onClick={send}>➤</button>
        </div>
      </div>
    </div>
  );
}
