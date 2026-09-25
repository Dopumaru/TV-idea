import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { isDirectVideo, playbackUrls } from './api';
import type { Channel } from './m3u';

interface Props {
  channel: Channel | null;
  /** Índice do link escolhido manualmente; sem ele, tenta todos em ordem. */
  streamIndex: number | null;
  onResult: (url: string, ok: boolean) => void;
}

/** Tempo máximo para um link começar a tocar antes de tentar o próximo. */
const START_TIMEOUT_MS = 15000;

export default function Player({ channel, streamIndex, onResult }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [detail, setDetail] = useState('');
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) return;

    const streams = streamIndex === null ? channel.streams : [channel.streams[streamIndex]];
    const attempts = streams.flatMap((s) => playbackUrls(s).map((src) => ({ stream: s, src })));
    let i = -1;
    let hls: Hls | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const failedStreams = new Set<string>();

    const teardown = () => {
      clearTimeout(timer);
      hls?.destroy();
      hls = null;
      video.removeAttribute('src');
      video.load();
    };

    const next = (reason?: string) => {
      if (cancelled) return;
      teardown();
      if (i >= 0) failedStreams.add(attempts[i].stream.url);
      i++;
      if (i >= attempts.length) {
        setStatus('error');
        setDetail(reason ?? '');
        for (const url of failedStreams) onResultRef.current(url, false);
        return;
      }
      const { src } = attempts[i];
      setStatus('loading');
      setDetail(attempts.length > 1 ? `tentativa ${i + 1} de ${attempts.length}` : '');
      timer = setTimeout(() => next('Tempo esgotado'), START_TIMEOUT_MS);

      if (isDirectVideo(src)) {
        // .mp4/.webm: o próprio navegador toca, sem hls.js.
        if (location.protocol === 'https:' && src.startsWith('http:')) {
          next('link http:// de vídeo é bloqueado pelo navegador em site https');
          return;
        }
        video.src = src;
      } else if (Hls.isSupported()) {
        let recovered = false;
        const h = new Hls({ lowLatencyMode: true, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 1 });
        hls = h;
        h.on(Hls.Events.ERROR, (_e, data) => {
          if (!data.fatal || h !== hls) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
            recovered = true;
            h.recoverMediaError();
            return;
          }
          next(data.details);
        });
        h.loadSource(src);
        h.attachMedia(video);
      } else {
        // Safari/iOS tocam HLS nativamente.
        video.src = src;
      }
      video.play().catch(() => {
        /* autoplay bloqueado: o usuário aperta play */
      });
    };

    const onPlaying = () => {
      clearTimeout(timer);
      setStatus('playing');
      onResultRef.current(attempts[i].stream.url, true);
    };
    const onVideoError = () => {
      if (hls) return;
      const code = video.error?.code;
      next(code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ? 'arquivo indisponível ou formato não suportado pelo navegador' : code === MediaError.MEDIA_ERR_NETWORK ? 'erro de rede' : 'erro ao reproduzir');
    };
    video.addEventListener('playing', onPlaying);
    video.addEventListener('error', onVideoError);
    next();

    return () => {
      cancelled = true;
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('error', onVideoError);
      teardown();
    };
  }, [channel, streamIndex]);

  return (
    <div className={`player${channel ? '' : ' idle'}`}>
      <video ref={videoRef} controls playsInline />
      {!channel && <div className="overlay">Escolha um canal na lista</div>}
      {channel && status === 'loading' && (
        <div className="overlay">
          <p>Carregando {channel.name}…</p>
          {detail && <p className="hint">{detail}</p>}
        </div>
      )}
      {channel && status === 'error' && (
        <div className="overlay error">
          <p>Não foi possível reproduzir este canal.</p>
          <p className="hint">
            Pode estar fora do ar, bloqueado por região ou fora do horário de transmissão
            {detail ? ` (${detail})` : ''}.
          </p>
          <p className="hint">
            Tente no VLC:{' '}
            <button onClick={() => navigator.clipboard?.writeText(channel.streams[streamIndex ?? 0].url)}>
              copiar URL
            </button>
          </p>
        </div>
      )}
    </div>
  );
}
