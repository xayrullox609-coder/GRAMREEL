import { useEffect, useState } from "react";
import { api, Post, ProfileData } from "./api";
import { Avatar, Thumb } from "./ui";
import PostViewer from "./PostViewer";

export default function Profile({ userId, meId, onBack, onUser, onMessage }: {
  userId: number; meId: number; onBack?: () => void;
  onUser: (id: number) => void; onMessage: (id: number) => void;
}) {
  const [p, setP] = useState<ProfileData | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [view, setView] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [bio, setBio] = useState("");
  const own = userId === meId;

  const load = async () => {
    const [pr, ps] = await Promise.all([
      api<ProfileData>(`/api/users/${userId}`),
      api<Post[]>(`/api/reels?user=${userId}`),
    ]);
    setP(pr); setPosts(ps); setBio(pr.bio || "");
  };
  useEffect(() => { load().catch(() => {}); }, [userId]);

  const toggleFollow = async () => {
    await api(`/api/users/${userId}/follow`, "POST");
    load();
  };
  const saveBio = async () => {
    await api("/api/me", "PUT", { bio });
    setEditing(false);
    load();
  };

  if (!p) return <div className="center">Yuklanmoqda…</div>;

  return (
    <div className="page profile">
      {onBack && <button className="back" onClick={onBack}>← Orqaga</button>}
      <div className="phead">
        <Avatar url={p.photo_url} name={p.first_name} size={84} />
        <div className="stats">
          <div><b>{p.posts}</b><small>post</small></div>
          <div><b>{p.followers}</b><small>obunachi</small></div>
          <div><b>{p.following}</b><small>obuna</small></div>
        </div>
      </div>
      <div className="pname"><b>{p.first_name}</b>{p.username && <small> @{p.username}</small>}</div>

      {editing ? (
        <div className="bioedit">
          <textarea maxLength={150} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="O‘zingiz haqingizda…" />
          <div className="row"><button className="small" onClick={saveBio}>Saqlash</button><button className="small ghost" onClick={() => setEditing(false)}>Bekor</button></div>
        </div>
      ) : (
        p.bio && <p className="bio">{p.bio}</p>
      )}

      <div className="row">
        {own ? (
          !editing && <button className="small ghost" onClick={() => setEditing(true)}>Profilni tahrirlash</button>
        ) : (
          <>
            <button className={`small ${p.is_following ? "ghost" : ""}`} onClick={toggleFollow}>{p.is_following ? "Obunani bekor qilish" : "Obuna bo‘lish"}</button>
            <button className="small ghost" onClick={() => onMessage(userId)}>Xabar</button>
          </>
        )}
      </div>

      {posts.length === 0 && <p className="muted center2">Hali postlar yo‘q</p>}
      <div className="grid">
        {posts.map((x, i) => <Thumb key={x.id} post={x} onClick={() => setView(i)} />)}
      </div>

      {view !== null && (
        <PostViewer
          posts={posts} index={view} meId={meId} onUser={onUser}
          onClose={() => { setView(null); load(); }}
        />
      )}
    </div>
  );
}
