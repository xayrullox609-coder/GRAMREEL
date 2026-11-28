import { Post } from "./api";

export function Avatar({ url, name, size = 40 }: { url?: string; name: string; size?: number }) {
  const st = { width: size, height: size, fontSize: size * 0.45 };
  return url ? (
    <img className="avatar" style={st} src={url} alt="" referrerPolicy="no-referrer" />
  ) : (
    <div className="avatar ph" style={st}>{(name || "?").slice(0, 1).toUpperCase()}</div>
  );
}

export function Thumb({ post, onClick }: { post: Post; onClick: () => void }) {
  return (
    <div className="thumb" onClick={onClick}>
      {post.media_type === "image" ? (
        <img src={post.video_url} alt="" loading="lazy" />
      ) : (
        <>
          <video src={post.video_url + "#t=0.1"} preload="metadata" muted playsInline />
          <span className="play">▶</span>
        </>
      )}
    </div>
  );
}
