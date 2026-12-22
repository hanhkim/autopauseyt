import { useEffect, useRef, useState } from 'react';
import { segmentIndex, segmentRange } from '../lib/segments';

export interface SegmentConfig {
  seconds: number;
  enabled: boolean;
  autoResume: boolean;
  restSeconds: number;
  /** Number of extra automatic replays of each segment before pausing. */
  repeats: number;
  /** Seconds to rest before each automatic replay. */
  repeatRest: number;
}

const PLAYING = 1;
const ENDED = 0;

export function useSegmentController(player: YT.Player | null, cfg: SegmentConfig) {
  /** Index of the segment just completed and awaiting translation. */
  const [review, setReview] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [pass, setPass] = useState(0);
  /** Segment waiting to be replayed (rest period) and seconds left. */
  const [repeatWait, setRepeatWait] = useState<{ segment: number; left: number } | null>(null);
  const repeatSeg = useRef<number | null>(null);
  const passRef = useRef(0);
  const ignoreUntil = useRef(0);
  const active = useRef<number | null>(null);
  const updatePass = (p: number) => {
    passRef.current = p;
    setPass(p);
  };
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  // Reset when seconds change or player changes.
  useEffect(() => {
    active.current = null;
    updatePass(0);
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
      if (Date.now() < ignoreUntil.current) return;
      const n = c.seconds;
      const idx = segmentIndex(t, n);
      const cur = active.current;
      if (cur === null) {
        active.current = idx;
      } else if (idx === cur + 1 && t - idx * n < 1.5) {
        if (passRef.current < Math.max(0, c.repeats)) {
          // Replay the same segment automatically.
          updatePass(passRef.current + 1);
          ignoreUntil.current = Date.now() + 1500;
          player.pauseVideo();
          repeatSeg.current = cur;
          setRepeatWait({ segment: cur, left: Math.max(0, c.repeatRest) });
        } else {
          // Finished all passes -> pause for translation, move on.
          player.pauseVideo();
          active.current = idx;
          updatePass(0);
          setReview(cur);
        }
      } else if (idx !== cur) {
        // User seeked.
        active.current = idx;
        updatePass(0);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [player]);

  const cancelWait = () => {
    repeatSeg.current = null;
    setRepeatWait(null);
  };

  /** Replay the waiting segment now. */
  const replayNow = () => {
    const seg = repeatSeg.current;
    if (seg === null || !player) return;
    cancelWait();
    active.current = seg;
    ignoreUntil.current = Date.now() + 1000;
    player.seekTo(seg * cfgRef.current.seconds, true);
    player.playVideo();
  };
  const replayNowRef = useRef(replayNow);
  replayNowRef.current = replayNow;

  // Rest countdown before replay.
  const waitSeg = repeatWait?.segment ?? null;
  useEffect(() => {
    if (waitSeg === null) return;
    let left = Math.max(0, cfgRef.current.repeatRest);
    const id = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        window.clearInterval(id);
        replayNowRef.current();
      } else setRepeatWait({ segment: waitSeg, left });
    }, 1000);
    if (left <= 0) {
      window.clearInterval(id);
      replayNowRef.current();
    }
    return () => window.clearInterval(id);
  }, [waitSeg]);

  const resume = () => {
    cancelWait();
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
    updatePass(0);
    cancelWait();
    ignoreUntil.current = Date.now() + 1000;
    setReview(null);
    setCountdown(null);
    player.seekTo(s, true);
    player.playVideo();
  };

  const onStateChange = (state: number) => {
    if (state === PLAYING) {
      cancelWait();
      setReview(null);
      setCountdown(null);
    }
    if (state === ENDED) active.current = null;
  };

  return { pass, repeatWait, replayNow, review, countdown, currentTime, resume, playSegment, onStateChange };
}
