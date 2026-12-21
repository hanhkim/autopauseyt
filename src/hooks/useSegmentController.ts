import { useEffect, useRef, useState } from 'react';
import { segmentIndex, segmentRange } from '../lib/segments';

export interface SegmentConfig {
  seconds: number;
  enabled: boolean;
  autoResume: boolean;
  restSeconds: number;
}

const PLAYING = 1;
const ENDED = 0;

export function useSegmentController(player: YT.Player | null, cfg: SegmentConfig) {
  /** Index of the segment just completed and awaiting translation. */
  const [review, setReview] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const active = useRef<number | null>(null);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  // Reset when seconds change or player changes.
  useEffect(() => {
    active.current = null;
    setReview(null);
  }, [cfg.seconds, player]);

  // Polling loop.
  useEffect(() => {
    if (!player) return;
    const id = window.setInterval(() => {
      if (typeof player.getPlayerState !== 'function') return;
      const state = player.getPlayerState();
      const t = player.getCurrentTime();
      setCurrentTime(t);
      const c = cfgRef.current;
      if (state !== PLAYING || !c.enabled) {
        if (!c.enabled) active.current = null;
        return;
      }
      const n = c.seconds;
      const idx = segmentIndex(t, n);
      const cur = active.current;
      if (cur === null) {
        active.current = idx;
      } else if (idx === cur + 1 && t - idx * n < 1.5) {
        // Natural crossing of a boundary -> pause for translation.
        player.pauseVideo();
        active.current = idx;
        setReview(cur);
      } else if (idx !== cur) {
        // User seeked.
        active.current = idx;
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [player]);

  const resume = () => {
    setCountdown(null);
    setReview(null);
    player?.playVideo();
  };

  // Auto-resume countdown.
  useEffect(() => {
    if (review === null || !cfg.autoResume) {
      setCountdown(null);
      return;
    }
    let left = cfg.restSeconds;
    setCountdown(left);
    const id = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        window.clearInterval(id);
        setCountdown(null);
        setReview(null);
        player?.playVideo();
      } else setCountdown(left);
    }, 1000);
    return () => window.clearInterval(id);
  }, [review, cfg.autoResume, cfg.restSeconds, player]);

  /** Seek to the start of segment `index` and play (will pause at its end). */
  const playSegment = (index: number) => {
    if (!player) return;
    const i = Math.max(0, index);
    const [s] = segmentRange(i, cfgRef.current.seconds);
    active.current = i;
    setReview(null);
    setCountdown(null);
    player.seekTo(s, true);
    player.playVideo();
  };

  const onStateChange = (state: number) => {
    if (state === PLAYING) {
      setReview(null);
      setCountdown(null);
    }
    if (state === ENDED) active.current = null;
  };

  return { review, countdown, currentTime, resume, playSegment, onStateChange };
}
