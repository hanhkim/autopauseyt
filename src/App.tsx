import { useEffect, useRef, useState } from 'react';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useSegmentController, type SegmentConfig } from './hooks/useSegmentController';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import Recorder from './components/Recorder';
import HistoryToast, { videoLink, type HistoryItem } from './components/HistoryToast';
import { parseYouTubeUrl } from './lib/parseYouTubeId';
import { formatTime, segmentIndex, segmentRange } from './lib/segments';

const DEFAULT_CFG: SegmentConfig = { seconds: 60, enabled: true, autoResume: false, restSeconds: 30, repeats: 1, repeatRest: 10 };
type Notes = Record<string, Record<number, string>>;

export default function App() {
  const [cfg, setCfg] = useLocalStorage<SegmentConfig>('apv:cfg', DEFAULT_CFG);
  const [notes, setNotes] = useLocalStorage<Notes>('apv:notes', {});
  const [history, setHistory] = useLocalStorage<HistoryItem[]>('apv:history', []);
  const [input, setInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [video, setVideo] = useState<{ id: string; start: number } | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const stateCb = useRef<(s: number) => void>(() => {});

  const { player, ready, error } = useYouTubePlayer(container, video?.id ?? null, video?.start ?? 0, (s) =>
    stateCb.current(s),
  );
  const ctl = useSegmentController(player, cfg);
  stateCb.current = ctl.onStateChange;

  const n = Math.max(5, cfg.seconds || 60);
  const curIdx = segmentIndex(ctl.currentTime, n);
  const videoNotes = (video && notes[video.id]) || {};

  const videoId = video?.id ?? null;
  const startTime = video?.start ?? 0;
  const tick = Math.floor(ctl.currentTime / 5);

  const upsertHistory = (id: string, patch: Partial<HistoryItem>) =>
    setHistory((h) => {
      const old = h.find((x) => x.id === id);
      const next: HistoryItem = { id, title: '', lastTime: 0, ...old, ...patch, updatedAt: Date.now() };
      return [next, ...h.filter((x) => x.id !== id)].slice(0, 50);
    });

  // Add to history once the player is ready.
  useEffect(() => {
    if (!ready || !player || !videoId) return;
    let title = '';
    try {
      title = player.getVideoData?.().title ?? '';
    } catch {
      /* ignore */
    }
    upsertHistory(videoId, { lastTime: startTime, ...(title ? { title } : {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, player, videoId, startTime]);

  // Save listening position every ~5s of playback.
  useEffect(() => {
    if (!ready || !player || !videoId) return;
    const t = player.getCurrentTime?.() ?? 0;
    if (t > 0 && player.getPlayerState?.() === 1) upsertHistory(videoId, { lastTime: t });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const playFromHistory = (item: HistoryItem) => {
    const segStart = Math.floor(item.lastTime / n) * n;
    setInput(videoLink(item.id, segStart));
    setUrlError(null);
    setVideo({ id: item.id, start: segStart });
  };

  const load = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeUrl(input);
    if (!parsed) {
      setUrlError('Link YouTube không hợp lệ.');
      return;
    }
    setUrlError(null);
    setVideo(parsed);
  };

  const setNote = (idx: number, text: string) => {
    if (!video) return;
    setNotes({ ...notes, [video.id]: { ...videoNotes, [idx]: text } });
  };

  const exportNotes = () => {
    if (!video) return;
    const lines = Object.entries(videoNotes)
      .filter(([, t]) => t.trim())
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([i, t]) => {
        const [s, e] = segmentRange(Number(i), n);
        return `## ${formatTime(s)} - ${formatTime(e)}\n\n${t.trim()}\n`;
      });
    const blob = new Blob([`# Ghi chú video ${video.id}\n\n${lines.join('\n')}`], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `notes-${video.id}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // Keyboard shortcuts while waiting for translation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || ctl.review === null) return;
      if (e.key === 'ArrowRight') ctl.resume();
      if (e.key.toLowerCase() === 'r') ctl.playSegment(ctl.review);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ctl]);

  const reviewRange = ctl.review !== null ? segmentRange(ctl.review, n) : null;
  const noteIdx = ctl.review ?? curIdx;

  return (
    <main className="app">
      <h1>⏸️ Auto Pause Video</h1>

      <form className="row" onSubmit={load}>
        <input
          type="text"
          placeholder="Dán link YouTube..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit">Tải video</button>
      </form>
      {urlError && <p className="error">{urlError}</p>}
      {error && <p className="error">{error}</p>}

      <section className="settings">
        <label>
          Dừng mỗi
          <input
            type="number"
            min={5}
            value={cfg.seconds}
            onChange={(e) => setCfg({ ...cfg, seconds: Number(e.target.value) })}
          />
          giây
        </label>
        <label>
          Lặp lại mỗi đoạn thêm
          <input
            type="number"
            min={0}
            max={10}
            value={cfg.repeats}
            onChange={(e) => setCfg({ ...cfg, repeats: Math.max(0, Math.min(10, Number(e.target.value))) })}
          />
          lần
        </label>
        <label>
          Nghỉ
          <input
            type="number"
            min={0}
            value={cfg.repeatRest}
            disabled={cfg.repeats === 0}
            onChange={(e) => setCfg({ ...cfg, repeatRest: Math.max(0, Number(e.target.value)) })}
          />
          giây trước khi lặp
        </label>
        <label>
          <input type="checkbox" checked={cfg.enabled} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} />
          Tự động dừng
        </label>
        <label>
          <input
            type="checkbox"
            checked={cfg.autoResume}
            onChange={(e) => setCfg({ ...cfg, autoResume: e.target.checked })}
          />
          Tự chạy tiếp sau
          <input
            type="number"
            min={1}
            value={cfg.restSeconds}
            disabled={!cfg.autoResume}
            onChange={(e) => setCfg({ ...cfg, restSeconds: Math.max(1, Number(e.target.value)) })}
          />
          giây
        </label>
      </section>
      {cfg.seconds < 5 && <p className="error">Tối thiểu 5 giây (đang dùng 5).</p>}

      <div className="player-wrap">
        <div className="player" ref={container} />
        {!video && <div className="placeholder">Dán link YouTube để bắt đầu</div>}
        {ctl.repeatWait && (
          <div className="overlay">
            <h2>Nghỉ {ctl.repeatWait.left}s</h2>
            <p>
              Sắp lặp lại đoạn #{ctl.repeatWait.segment + 1} (lần {ctl.pass + 1}/{cfg.repeats + 1})
            </p>
            <div className="row">
              <button className="primary" onClick={ctl.replayNow}>
                ▶ Lặp ngay
              </button>
            </div>
          </div>
        )}
        {reviewRange && (
          <div className="overlay">
            <h2>
              Đã xem {formatTime(reviewRange[0])} – {formatTime(reviewRange[1])}
            </h2>
            <p>Hãy phiên dịch đoạn này, rồi tiếp tục.</p>
            {ctl.countdown !== null && <p>Tự chạy tiếp sau {ctl.countdown}s…</p>}
            <div className="row">
              <button onClick={() => ctl.playSegment(ctl.review! - 1)} disabled={ctl.review === 0}>
                ⏮ Đoạn trước
              </button>
              <button onClick={() => ctl.playSegment(ctl.review!)}>🔁 Xem lại (R)</button>
              <button className="primary" onClick={ctl.resume}>
                ▶ Tiếp tục (→)
              </button>
            </div>
          </div>
        )}
      </div>

      {ready && (
        <div className="row between controls">
          <p className="meta">
            Thời gian: {formatTime(ctl.currentTime)} · Đoạn #{curIdx + 1} (
            {formatTime(segmentRange(curIdx, n)[0])} – {formatTime(segmentRange(curIdx, n)[1])})
            {cfg.repeats > 0 && ` · Lần ${ctl.pass + 1}/${cfg.repeats + 1}`}
          </p>
          <div className="row">
            <button onClick={() => ctl.playSegment(curIdx - 1)} disabled={curIdx === 0}>
              ⏮ Đoạn trước
            </button>
            <button onClick={() => ctl.playSegment(curIdx)}>🔁 Đoạn này từ đầu</button>
            <button onClick={() => ctl.playSegment(curIdx + 1)}>Đoạn sau ⏭</button>
          </div>
        </div>
      )}

      {video && (
        <Recorder
          videoId={video.id}
          segment={noteIdx}
          segmentSeconds={n}
          onStart={() => player?.pauseVideo()}
        />
      )}

      {video && (
        <section className="notes">
          <div className="row between">
            <h3>Ghi chú / bản dịch – đoạn #{noteIdx + 1}</h3>
            <button onClick={exportNotes}>Xuất .md</button>
          </div>
          <textarea
            rows={6}
            placeholder="Viết bản dịch hoặc ghi chú..."
            value={videoNotes[noteIdx] ?? ''}
            onChange={(e) => setNote(noteIdx, e.target.value)}
          />
        </section>
      )}
      <HistoryToast
        items={history}
        currentId={videoId}
        onPlay={playFromHistory}
        onDelete={(id) => setHistory((h) => h.filter((x) => x.id !== id))}
        onClear={() => setHistory([])}
      />
    </main>
  );
}
