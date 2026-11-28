import { useEffect, useRef, useState } from "react";
import { api, Post } from "./api";
import { Avatar } from "./ui";
import Comments from "./Comments";

interface Props {
  query?: string;            // masalan /api/reels?feed=all
  initial?: Post[];          // tayyor ro'yxat (profil / qidiruvdan ochilganda)
  startIndex?: number;
  meId: number;
  onUser: (id: number) => void;
  onDeleted?: (id: number) => void;
  emptyText?: string;
}

export default function Feed({ query, initial, startIndex = 0, meId, onUser, onDeleted, emptyText }: Props) {
  const [items, setItems] = useState<Post[]>(initial || []);
  const [loaded, setLoaded] = useState(!!initial);
  const [muted, setMuted] = useState(true);
  const cursor = useRef<number | null>(null);
  const busy = useRef(false);
  const done = useRef(!!initial);
  const box = useRef<HTMLDivElement>(null);

  const load = async () => {
    if (busy.current || done.current || !query) return;
    busy.current = true;
    try {
      const sep = query.includes("?") ? "&" : "?";
      const rows = await api<Post[]>(`${query}${cursor.current ? `${sep}cursor=${cursor.current}` : ""}`);
      if (rows.length < 10) done.current = true;
      if (rows.length) cursor.current = rows[rows.length - 1].id;
      setItems((p) => [...p, ...rows]);
    } finally {
      busy.current = false;
      setLoaded(true);
    }
  };

  useEffect(() => { if (!initial) load(); }, []);
  useEffect(() => {
    if (initial && startIndex > 0) box.current?.children[startIndex]?.scrollIntoView();
  }, []);

  const removed = (id: number) => {
    setItems((p) => p.filter((x) => x.id !== id));
    onDeleted?.(id);
  };

  if (loaded && items.length === 0)
    return <div className="center">{emptyText || "Hozircha postlar yo‘q."}</div>;

  return (
    <div className="reels" ref={box}>
      {items.map((p, i) => (
        <PostItem
          key={p.id} post={p} meId={meId} muted={muted}
          toggleMute={() => setMuted(!muted)}
          onUser={onUser} onDeleted={removed}
          onNear={i >= items.length - 2 ? load : undefined}
        />
      ))}
    </div>
  );
}

function PostItem({ post, meId, muted, toggleMute, onUser, onNear, onDeleted }: {
  post: Post; meId: number; muted: boolean; toggleMute: () => void;
  onUser: (id: number) => void; onNear?: () => void; onDeleted: (id: number) => void;
}) {
  const sec = useRef<HTMLElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const tap = useRef<number | null>(null);
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likes);
  const [commentsN, setCommentsN] = useState(post.comments);
  const [following, setFollowing] = useState(post.following);
  const [paused, setPaused] = useState(false);
  const [heart, setHeart] = useState(0);
  const [showC, setShowC] = useState(false);
  const isVideo = post.media_type !== "image";
  const own = post.user_id === meId;

  useEffect(() => {
    const obs = new IntersectionObserver(
      ([e]) => {
        const v = vid.current;
        if (e.isIntersecting) { v?.play().catch(() => {}); setPaused(false); onNear?.(); }
        else if (v) { v.pause(); v.currentTime = 0; }
      },
      { threshold: 0.7 }
    );
    obs.observe(sec.current!);
    return () => obs.disconnect();
  }, []);

  useEffect(() => { if (vid.current) vid.current.muted = muted; }, [muted]);

  const setLikeTo = (v: boolean) => {
    if (v === liked) return;
    setLiked(v);
    setLikes((n) => n + (v ? 1 : -1));
    api(`/api/reels/${post.id}/like`, "POST").catch(() => {});
  };

  const onTap = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest(".side,.follow,.who,.sheet-bg")) return;
    if (tap.current) {
      clearTimeout(tap.current); tap.current = null;
      setLikeTo(true); setHeart((h) => h + 1);
    } else {
      tap.current = window.setTimeout(() => {
        tap.current = null;
        const v = vid.current;
        if (!v) return;
        if (v.paused) { v.play().catch(() => {}); setPaused(false); } else { v.pause(); setPaused(true); }
      }, 250);
    }
  };

  const follow = async () => {
    setFollowing(true);
    api(`/api/users/${post.user_id}/follow`, "POST").catch(() => setFollowing(false));
  };

  const del = () => {
    if (confirm("Bu post o‘chirilsinmi?")) api(`/api/reels/${post.id}`, "DELETE").then(() => onDeleted(post.id));
  };

  const share = () => {
    const url = "https://t.me/share/url?url=" + encodeURIComponent(location.origin) + "&text=" + encodeURIComponent(post.caption || "Qiziqarli post");
    const tg = window.Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, "_blank");
  };

  return (
    <section className={`reel ${paused ? "paused" : ""}`} ref={sec} onClick={onTap}>
      {isVideo ? (
        <video
          ref={vid} src={post.video_url} loop playsInline muted preload="metadata"
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (bar.current && v.duration) bar.current.style.width = (v.currentTime / v.duration) * 100 + "%";
          }}
        />
      ) : (
        <img src={post.video_url} alt="" className="pic" />
      )}
      <div className="shade" />
      {isVideo && <div className="pausemark">⏸</div>}
      {heart > 0 && <div key={heart} className="heart go">❤️</div>}

      <div className="info">
        <div className="who" onClick={() => onUser(post.user_id)}>
          <Avatar url={post.photo_url} name={post.first_name} size={34} />
          <b>{post.username ? "@" + post.username : post.first_name}</b>
          {!own && !following && <button className="follow" onClick={(e) => { e.stopPropagation(); follow(); }}>Obuna</button>}
        </div>
        {post.caption && <p>{post.caption}</p>}
      </div>

      <div className="side">
        <button onClick={() => { setLikeTo(!liked); if (!liked) setHeart((h) => h + 1); }}>{liked ? "❤️" : "🤍"}<small>{likes}</small></button>
        <button onClick={() => setShowC(true)}>💬<small>{commentsN}</small></button>
        <button onClick={share}>↗️</button>
        {isVideo && <button onClick={toggleMute}>{muted ? "🔇" : "🔊"}</button>}
        {own && <button onClick={del}>🗑</button>}
      </div>
      {isVideo && <div className="bar" ref={bar} />}
      {showC && <Comments postId={post.id} onClose={() => setShowC(false)} onAdded={() => setCommentsN((n) => n + 1)} />}
    </section>
  );
}
