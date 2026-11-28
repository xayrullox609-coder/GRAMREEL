import { useState } from "react";
import Feed from "./Feed";

export default function Home({ meId, onUser }: { meId: number; onUser: (id: number) => void }) {
  const [mode, setMode] = useState<"all" | "following">("all");
  return (
    <div className="home">
      <div className="homebar">
        <button className={mode === "following" ? "on" : ""} onClick={() => setMode("following")}>Obunalar</button>
        <button className={mode === "all" ? "on" : ""} onClick={() => setMode("all")}>Siz uchun</button>
      </div>
      <Feed
        key={mode}
        query={`/api/reels?feed=${mode}`}
        meId={meId}
        onUser={onUser}
        emptyText={mode === "following" ? "Obunalar postlari yo‘q. Qidiruvdan odamlarga obuna bo‘ling." : "Hozircha postlar yo‘q. Birinchi bo‘lib yuklang!"}
      />
    </div>
  );
}
