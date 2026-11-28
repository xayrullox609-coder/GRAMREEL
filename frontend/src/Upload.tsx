import { useEffect, useState } from "react";
import { api } from "./api";

const MAX_MB = 100;

function put(url: string, file: File, onProgress: (n: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", file.type);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error("Yuklashda xato")));
    x.onerror = () => reject(new Error("Tarmoq xatosi (R2 CORS sozlamasini tekshiring)"));
    x.send(file);
  });
}

export default function Upload({ onDone }: { onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!file) return setPreview("");
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const pick = (f: File | null) => {
    setErr("");
    if (f && f.size > MAX_MB * 1024 * 1024) { setErr(`Fayl ${MAX_MB} MB dan oshmasin`); return; }
    setFile(f);
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true); setErr(""); setPct(0);
    try {
      const { uploadUrl, publicUrl } = await api("/api/upload-url", "POST", { contentType: file.type });
      await put(uploadUrl, file, setPct);
      await api("/api/reels", "POST", {
        videoUrl: publicUrl, caption,
        mediaType: file.type.startsWith("image/") ? "image" : "video",
      });
      onDone();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page form">
      <h3>Yangi post</h3>
      <label className="pick">
        {file ? "Boshqa fayl tanlash" : "📁 Video yoki rasm tanlang"}
        <input type="file" accept="video/*,image/*" hidden onChange={(e) => pick(e.target.files?.[0] || null)} />
      </label>
      {preview && file?.type.startsWith("video/") && <video className="prev" src={preview} controls playsInline muted />}
      {preview && file?.type.startsWith("image/") && <img className="prev" src={preview} alt="" />}
      <textarea placeholder="Izoh yozing…" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={500} />
      <button disabled={!file || busy} onClick={submit}>{busy ? `Yuklanmoqda… ${pct}%` : "Ulashish"}</button>
      {busy && <div className="progress"><div style={{ width: pct + "%" }} /></div>}
      {err && <p className="err">{err}</p>}
    </div>
  );
}
