import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addRecording,
  deleteRecording,
  listRecordings,
  type Recording,
} from '../lib/recordingsDb';
import { formatTime, segmentRange } from '../lib/segments';

interface Props {
  videoId: string;
  segment: number;
  segmentSeconds: number;
  onStart?: () => void;
}

interface Item extends Recording {
  url: string;
}

export default function Recorder({ videoId, segment, segmentSeconds, onStart }: Props) {
  const [items, setItems] = useState<Item[]>([]);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const mr = useRef<MediaRecorder | null>(null);
  const target = useRef({ videoId, segment });
  const urls = useRef<string[]>([]);

  const refresh = useCallback(async () => {
    const list = await listRecordings(videoId);
    urls.current.forEach(URL.revokeObjectURL);
    const mapped = list
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((r) => ({ ...r, url: URL.createObjectURL(r.blob) }));
    urls.current = mapped.map((m) => m.url);
    setItems(mapped);
  }, [videoId]);

  useEffect(() => {
    refresh().catch((e) => setErr(String(e)));
    return () => urls.current.forEach(URL.revokeObjectURL);
  }, [refresh]);

  // Stop recording when unmounting / switching video.
  useEffect(
    () => () => {
      if (mr.current?.state === 'recording') mr.current.stop();
    },
    [videoId],
  );

  useEffect(() => {
    if (!recording) return;
    const t0 = Date.now();
    const id = window.setInterval(() => setElapsed((Date.now() - t0) / 1000), 200);
    return () => window.clearInterval(id);
  }, [recording]);

  const start = async () => {
    setErr(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErr('Trình duyệt không hỗ trợ ghi âm.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const started = Date.now();
      target.current = { videoId, segment };
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const type = rec.mimeType || 'audio/webm';
        try {
          await addRecording({
            ...target.current,
            blob: new Blob(chunks, { type }),
            mimeType: type,
            duration: (Date.now() - started) / 1000,
            createdAt: Date.now(),
          });
          await refresh();
        } catch (e) {
          setErr('Không lưu được bản ghi: ' + String(e));
        }
      };
      mr.current = rec;
      rec.start();
      setElapsed(0);
      setRecording(true);
      onStart?.();
    } catch {
      setErr('Không truy cập được micro. Hãy cấp quyền ghi âm cho trang.');
    }
  };

  const stop = () => mr.current?.stop();

  const remove = async (id: number) => {
    await deleteRecording(id);
    await refresh();
  };

  const [s, e] = segmentRange(segment, segmentSeconds);
  const shown = items.filter((i) => i.segment === segment);
  const others = items.filter((i) => i.segment !== segment);

  const renderItem = (i: Item) => (
    <li key={i.id}>
      <div className="rec-head">
        <span>
          Đoạn #{i.segment + 1} · {new Date(i.createdAt).toLocaleString()} · {formatTime(i.duration)}
        </span>
        <button onClick={() => remove(i.id!)}>🗑 Xoá</button>
      </div>
      <audio controls src={i.url} preload="metadata" />
    </li>
  );

  return (
    <section className="recorder">
      <div className="row between">
        <h3>
          🎙 Ghi âm – đoạn #{segment + 1} ({formatTime(s)} – {formatTime(e)})
        </h3>
        {recording ? (
          <button className="rec-stop" onClick={stop}>
            ⏹ Dừng ({formatTime(elapsed)})
          </button>
        ) : (
          <button className="primary" onClick={start}>
            ⏺ Ghi âm
          </button>
        )}
      </div>
      {err && <p className="error">{err}</p>}
      {shown.length === 0 ? (
        <p className="meta">Chưa có bản ghi nào cho đoạn này.</p>
      ) : (
        <ul className="rec-list">{shown.map(renderItem)}</ul>
      )}
      {others.length > 0 && (
        <details>
          <summary>Các đoạn khác ({others.length})</summary>
          <ul className="rec-list">{others.map(renderItem)}</ul>
        </details>
      )}
    </section>
  );
}
