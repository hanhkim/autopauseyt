import { useEffect, useRef, useState } from 'react';

let apiPromise: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  });
  return apiPromise;
}

export interface PlayerHandle {
  player: YT.Player | null;
  ready: boolean;
  error: string | null;
}

const ERRORS: Record<number, string> = {
  2: 'Link video không hợp lệ.',
  5: 'Lỗi trình phát HTML5.',
  100: 'Video không tồn tại hoặc ở chế độ riêng tư.',
  101: 'Chủ video không cho phép nhúng video này.',
  150: 'Chủ video không cho phép nhúng video này.',
};

export function useYouTubePlayer(
  containerRef: React.RefObject<HTMLDivElement>,
  videoId: string | null,
  start: number,
  onStateChange: (state: number) => void,
): PlayerHandle {
  const [player, setPlayer] = useState<YT.Player | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onStateChange);
  cb.current = onStateChange;

  useEffect(() => {
    if (!videoId || !containerRef.current) return;
    let cancelled = false;
    let created: YT.Player | null = null;
    setReady(false);
    setError(null);
    const host = containerRef.current;
    const el = document.createElement('div');
    host.appendChild(el);

    loadYouTubeApi().then(() => {
      if (cancelled) return;
      created = new window.YT.Player(el, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: { start, rel: 0, playsinline: 1, modestbranding: 1 },
        events: {
          onReady: () => {
            if (cancelled) return;
            setPlayer(created);
            setReady(true);
          },
          onStateChange: (e) => cb.current(e.data),
          onError: (e) => setError(ERRORS[e.data] ?? `Lỗi không xác định (${e.data}).`),
        },
      });
    });

    return () => {
      cancelled = true;
      setPlayer(null);
      setReady(false);
      try {
        created?.destroy();
      } catch {
        /* ignore */
      }
      host.innerHTML = '';
    };
  }, [videoId, start, containerRef]);

  return { player, ready, error };
}

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
  }
}
