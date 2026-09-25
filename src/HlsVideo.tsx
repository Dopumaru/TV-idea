import { useEffect, useRef } from 'react';
import Hls from 'hls.js';

interface Props {
  src: string;
  /** Posição inicial em segundos (continuar assistindo). */
  startAt?: number;
  onTime?: (seconds: number, duration: number) => void;
  onError?: (detail: string) => void;
  onPlaying?: () => void;
}

/** Vídeo HLS sob demanda; prefere áudio em português e, se não houver, legenda em português. */
export default function HlsVideo({ src, startAt, onTime, onError, onPlaying }: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const cb = useRef({ onTime, onError, onPlaying });
  cb.current = { onTime, onError, onPlaying };

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let hls: Hls | null = null;

    const seek = () => {
      if (startAt && startAt > 30 && (!video.duration || startAt < video.duration - 60)) video.currentTime = startAt;
    };

    if (Hls.isSupported()) {
      hls = new Hls({ startPosition: startAt && startAt > 30 ? startAt : -1 });
      const h = hls;
      h.on(Hls.Events.MANIFEST_PARSED, () => {
        const pt = (lang?: string, name?: string) => /^pt|portugu/i.test(lang ?? '') || /portugu/i.test(name ?? '');
        const audio = h.audioTracks.findIndex((t) => pt(t.lang, t.name));
        if (audio >= 0) h.audioTrack = audio;
        else {
          const sub = h.subtitleTracks.findIndex((t) => pt(t.lang, t.name));
          if (sub >= 0) {
            h.subtitleTrack = sub;
            h.subtitleDisplay = true;
          }
        }
      });
      let recovered = false;
      h.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          h.recoverMediaError();
          return;
        }
        cb.current.onError?.(data.details);
      });
      h.loadSource(src);
      h.attachMedia(video);
    } else {
      video.src = src;
      video.addEventListener('loadedmetadata', seek, { once: true });
    }
    video.play().catch(() => {
      /* autoplay bloqueado: o usuário aperta play */
    });

    return () => {
      hls?.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [src, startAt]);

  return (
    <video
      ref={ref}
      controls
      playsInline
      onPlaying={() => cb.current.onPlaying?.()}
      onTimeUpdate={(e) => cb.current.onTime?.(e.currentTarget.currentTime, e.currentTarget.duration)}
      onError={() => !Hls.isSupported() && cb.current.onError?.('Formato não suportado')}
    />
  );
}
