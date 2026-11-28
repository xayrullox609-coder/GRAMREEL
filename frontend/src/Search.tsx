import { useEffect, useState } from "react";
import { api, Post, UserLite } from "./api";
import { Avatar, Thumb } from "./ui";
import PostViewer from "./PostViewer";

interface Res { users: UserLite[]; chats: { id: number; type: string; title: string }[]; posts: Post[] }

export default function Search({ meId, onUser, onJoined }: { meId: number; onUser: (id: number) => void; onJoined: (chatId: number) => void }) {
  const [term, setTerm] = useState("");
  const [res, setRes] = useState<Res>({ users: [], chats: [], posts: [] });
  const [view, setView] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      api<Res>(`/api/search?q=${encodeURIComponent(term)}`).then(setRes).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [term]);

  const join = async (id: number) => {
    await api(`/api/chats/${id}/join`, "POST");
    onJoined(id);
  };

  return (
    <div className="page">
      <input className="searchbox" placeholder="🔎 Odam, kanal yoki post qidiring" value={term} onChange={(e) => setTerm(e.target.value)} />

      {res.users.length > 0 && <h4>{term ? "Odamlar" : "Yangi foydalanuvchilar"}</h4>}
      {res.users.map((u) => (
        <div key={u.id} className="urow" onClick={() => onUser(u.id)}>
          <Avatar url={u.photo_url} name={u.first_name} />
          <div><b>{u.first_name}</b><small>{u.username ? "@" + u.username : ""}</small></div>
        </div>
      ))}

      {res.chats.length > 0 && <h4>Kanal va guruhlar</h4>}
      {res.chats.map((c) => (
        <div key={c.id} className="urow">
          <div className="avatar ph" style={{ width: 40, height: 40 }}>{c.type === "channel" ? "📢" : "👥"}</div>
          <div style={{ flex: 1 }}><b>{c.title}</b></div>
          <button className="small" onClick={() => join(c.id)}>Qo‘shilish</button>
        </div>
      ))}

      {res.posts.length > 0 && <h4>{term ? "Postlar" : "Tavsiyalar"}</h4>}
      <div className="grid">
        {res.posts.map((p, i) => <Thumb key={p.id} post={p} onClick={() => setView(i)} />)}
      </div>

      {view !== null && (
        <PostViewer posts={res.posts} index={view} meId={meId} onUser={onUser} onClose={() => setView(null)} />
      )}
    </div>
  );
}
