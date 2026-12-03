import React, { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import {
  ShieldCheck,
  Gauge,
  Server,
  Layers,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { getAuthToken, formatDuration } from "../api/client";
import { Badge } from "./ui/Primitives";

interface HlsEncryptedPlayerProps {
  hlsUrl: string;
  posterUrl?: string | null;
  initialTimeSec?: number;
  title: string;
  onProgress?: (watchedSeconds: number, completed: boolean) => void;
}

interface QualityOption {
  index: number;
  height: number;
  bitrateKbps: number;
  label: string;
}

export const HlsEncryptedPlayer: React.FC<HlsEncryptedPlayerProps> = ({
  hlsUrl,
  posterUrl,
  initialTimeSec = 0,
  title,
  onProgress,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const lastReportedRef = useRef<number>(0);

  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [selectedLevel, setSelectedLevel] = useState<number>(-1);
  const [activeHeight, setActiveHeight] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [keyStatus, setKeyStatus] = useState<"IDLE" | "VERIFIED" | "DENIED">("IDLE");
  const [cacheStatus, setCacheStatus] = useState<string>("READY");
  const [storageNode, setStorageNode] = useState<string>("MinIO Primary");
  const [cacheHits, setCacheHits] = useState<number>(0);
  const [totalFrags, setTotalFrags] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !hlsUrl) return;

    setErrorMsg(null);
    setKeyStatus("IDLE");
    setCacheHits(0);
    setTotalFrags(0);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        capLevelToPlayerSize: false,
        xhrSetup: (xhr, url) => {
          if (url.includes("/api/videos/") && url.includes("/key")) {
            const token = getAuthToken();
            if (token) {
              xhr.setRequestHeader("Authorization", `Bearer ${token}`);
            }
          }
        },
      });

      hlsRef.current = hls;
      hls.loadSource(hlsUrl);
      hls.attachMedia(videoEl);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const mapped: QualityOption[] = data.levels.map((lvl, idx) => ({
          index: idx,
          height: lvl.height,
          bitrateKbps: Math.round(lvl.bitrate / 1000),
          label: `${lvl.height}p (${Math.round(lvl.bitrate / 1000)} kbps)`,
        }));
        setQualities(mapped);
        if (initialTimeSec > 2) {
          videoEl.currentTime = initialTimeSec;
        }
      });

      hls.on(Hls.Events.KEY_LOADED, () => {
        setKeyStatus("VERIFIED");
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        const lvl = hls.levels[data.level];
        if (lvl) setActiveHeight(lvl.height);
      });

      hls.on(Hls.Events.FRAG_LOADED, (_event, data) => {
        const xhr = data.networkDetails as XMLHttpRequest | undefined;
        if (xhr && typeof xhr.getResponseHeader === "function") {
          const xCache = xhr.getResponseHeader("X-Cache-Status");
          const xNode = xhr.getResponseHeader("X-Storage-Node");
          if (xCache) {
            setCacheStatus(xCache);
            setTotalFrags((prev) => prev + 1);
            if (xCache.toUpperCase() === "HIT") {
              setCacheHits((prev) => prev + 1);
            }
          }
          if (xNode) {
            setStorageNode(
              xNode.includes("9010") ? `DR Replica (${xNode})` : `Primary (${xNode})`
            );
          }
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.details === Hls.ErrorDetails.KEY_LOAD_ERROR) {
          setKeyStatus("DENIED");
          setErrorMsg(
            "Không thể lấy khóa giải mã AES-128: Vui lòng đăng nhập và ghi danh học phần để xem bài giảng."
          );
        } else if (data.fatal) {
          setErrorMsg(`Lỗi truyền phát luồng HLS: ${data.details}`);
        }
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    } else if (videoEl.canPlayType("application/vnd.apple.mpegurl")) {
      videoEl.src = hlsUrl;
    }
  }, [hlsUrl, initialTimeSec]);

  const handleQualityChange = (levelIdx: number) => {
    setSelectedLevel(levelIdx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIdx;
    }
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !onProgress) return;
    const nowSec = v.currentTime;
    const isNearEnd = v.duration > 0 && nowSec / v.duration >= 0.9;
    if (Math.abs(nowSec - lastReportedRef.current) >= 6 || isNearEnd) {
      lastReportedRef.current = nowSec;
      onProgress(nowSec, isNearEnd);
    }
  };

  const handleEnded = () => {
    const v = videoRef.current;
    if (v && onProgress) {
      onProgress(v.duration || v.currentTime, true);
    }
  };

  return (
    <div className="rounded-2xl overflow-hidden bg-white border border-line shadow-sm">
      <div className="relative bg-black aspect-video">
        <video
          ref={videoRef}
          controls
          playsInline
          aria-label={title}
          poster={posterUrl || undefined}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleEnded}
          className="w-full h-full object-contain"
        />

        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold border transition-colors duration-component ease-out-quart ${
              keyStatus === "VERIFIED"
                ? "bg-slate-900/85 text-emerald-300 border-emerald-500/40"
                : keyStatus === "DENIED"
                ? "bg-slate-900/85 text-rose-300 border-rose-500/40"
                : "bg-slate-900/85 text-slate-200 border-slate-700"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            {keyStatus === "VERIFIED"
              ? "AES-128 Decrypted"
              : keyStatus === "DENIED"
              ? "Key Denied"
              : "AES-128"}
          </span>
          {activeHeight > 0 && (
            <span className="motion-alert-enter px-2.5 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-900/85 text-white border border-slate-700">
              {selectedLevel === -1 ? `ABR ${activeHeight}p` : `${activeHeight}p`}
            </span>
          )}
        </div>

        {errorMsg && (
          <div className="motion-alert-enter absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center">
            <AlertTriangle className="w-8 h-8 text-amber-400 mb-2.5" aria-hidden="true" />
            <p className="text-sm font-medium text-white max-w-md">{errorMsg}</p>
          </div>
        )}
      </div>

      {/* Controls & Edge Telemetry Bar */}
      <div className="px-4 py-3 bg-white border-t border-line-subtle flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-content-muted" aria-hidden="true" />
            <label htmlFor="player-abr-select" className="text-content-secondary font-medium">
              Chất lượng:
            </label>
            <select
              id="player-abr-select"
              value={selectedLevel}
              onChange={(e) => handleQualityChange(Number(e.target.value))}
              className="h-8 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-line text-xs font-medium text-content-primary focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 transition-[background-color,border-color,box-shadow] duration-micro ease-out-quart cursor-pointer"
            >
              <option value={-1}>
                Tự động ABR {activeHeight ? `(${activeHeight}p)` : ""}
              </option>
              {qualities.map((q) => (
                <option key={q.index} value={q.index}>
                  {q.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-content-muted" aria-hidden="true" />
            <label htmlFor="player-speed-select" className="text-content-secondary font-medium">
              Tốc độ:
            </label>
            <select
              id="player-speed-select"
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              className="h-8 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-line text-xs font-medium text-content-primary focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15 transition-[background-color,border-color,box-shadow] duration-micro ease-out-quart cursor-pointer"
            >
              {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                <option key={r} value={r}>
                  {r}x
                </option>
              ))}
            </select>
          </div>

          {initialTimeSec > 2 && (
            <Badge variant="success">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              Tiếp tục {formatDuration(initialTimeSec)}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant={cacheStatus === "HIT" ? "success" : "mono"}
            className="font-mono"
            title="Trạng thái bộ nhớ đệm Nginx Proxy Cache cho phân đoạn .ts"
          >
            Cache: {cacheStatus} ({cacheHits}/{totalFrags})
          </Badge>
          <Badge variant="mono" title="Node lưu trữ MinIO đang phục vụ phân đoạn HLS">
            <Server className="w-3 h-3 text-content-muted" aria-hidden="true" />
            {storageNode}
          </Badge>
        </div>
      </div>
    </div>
  );
};
