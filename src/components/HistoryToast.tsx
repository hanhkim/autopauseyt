import { useState } from 'react';
import { formatTime } from '../lib/segments';

export interface HistoryItem {
  id: string;
  title: string;
  lastTime: number;
  updatedAt: number;
}

interface Props {
  items: HistoryItem[];
  currentId: string | null;
  onPlay: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}

export const videoLink = (id: string, t = 0) =>
  `https://www.youtube.com/watch?v=${id}${t > 0 ? `&t=${Math.floor(t)}s` : ''}`;

export default function HistoryToast({ items, currentId, onPlay, onDelete, onClear }: Props) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (item: HistoryItem) => {
    try {
      await navigator.clipboard.writeText(videoLink(item.id, item.lastTime));
      setCopied(item.id);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt('Copy link:', videoLink(item.id, item.lastTime));
    }
  };

  return (
    <>
      <button className="history-tab" onClick={() => setOpen(!open)} aria-expanded={open}>
        🕘 Lịch sử ({items.length})
      </button>
      {open && (
        <aside className="history-panel">
          <div className="row between">
            <h3>Video đã nghe</h3>
            <div className="row">
              {items.length > 0 && (
                <button onClick={() => window.confirm('Xoá toàn bộ lịch sử?') && onClear()}>Xoá hết</button>
              )}
              <button onClick={() => setOpen(false)}>✕</button>
            </div>
          </div>
          {items.length === 0 && <p className="meta">Chưa có video nào.</p>}
          <ul className="history-list">
            {items.map((it) => (
              <li key={it.id} className={it.id === currentId ? 'current' : ''}>
                <img src={`https://i.ytimg.com/vi/${it.id}/mqdefault.jpg`} alt="" loading="lazy" />
                <div className="info">
                  <strong title={it.title}>{it.title || it.id}</strong>
                  <span className="meta">
                    Đã nghe đến {formatTime(it.lastTime)} · {new Date(it.updatedAt).toLocaleString()}
                  </span>
                  <div className="row">
                    <button className="primary" onClick={() => onPlay(it)}>
                      ▶ Nghe tiếp
                    </button>
                    <button onClick={() => copy(it)}>{copied === it.id ? '✓ Đã copy' : '📋 Copy link'}</button>
                    <button onClick={() => onDelete(it.id)}>🗑</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </>
  );
}
