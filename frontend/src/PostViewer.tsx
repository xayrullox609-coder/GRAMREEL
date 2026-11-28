import { Post } from "./api";
import Feed from "./Feed";

export default function PostViewer({ posts, index, meId, onUser, onClose, onDeleted }: {
  posts: Post[]; index: number; meId: number;
  onUser: (id: number) => void; onClose: () => void; onDeleted?: (id: number) => void;
}) {
  return (
    <div className="viewer">
      <button className="close" onClick={onClose}>←</button>
      <Feed initial={posts} startIndex={index} meId={meId} onUser={(id) => { onClose(); onUser(id); }} onDeleted={onDeleted} />
    </div>
  );
}
