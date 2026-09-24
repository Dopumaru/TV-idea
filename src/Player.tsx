import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import type { Channel } from './m3u';

interface Props {
  channel: Channel | null;
}

export default function Player({ channel }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) return;

    setStatus('loading');
    setError('');
    let hls: Hls | null = null;
    let recovered = false;

    const fail = (msg: string) => {
      setStatus('error');
      setError(msg);
    };
    const onPlaying = () => setStatus('playing');
    const onVideoError = () => fail('O navegador não conseguiu reproduzir este stream.');
    video.addEventListener('playing', onPlaying);
    video.addEventListener('error', onVideoError);

    if (Hls.isSupported()) {
      hls = new Hls({ lowLatencyMode: true });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          hls!.recoverMediaError();
          return;
        }
        fail(
          data.type === Hls.ErrorTypes.NETWORK_ERROR
            ? 'Stream offline, bloqueado por região ou sem CORS para navegador.'
            : `Erro ao reproduzir (${data.details}).`,
        );
        hls!.destroy();
      });
      hls.loadSource(channel.url);
      hls.attachMedia(video);
    } else {
      // Safari/iOS tocam HLS nativamente.
      video.src = channel.url;
    }
    video.play().catch(() => {
      /* autoplay bloqueado: o usuário aperta play */
    });

    return () => {
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('error', onVideoError);
      hls?.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [channel]);

  return (
    <div className="player">
      <video ref={videoRef} controls playsInline />
      {!channel && <div className="overlay">Escolha um canal na lista</div>}
      {channel && status === 'loading' && <div className="overlay">Carregando {channel.name}…</div>}
      {channel && status === 'error' && (
        <div className="overlay error">
          <p>{error}</p>
          <p className="hint">
            Tente abrir no VLC:{' '}
            <button onClick={() => navigator.clipboard?.writeText(channel.url)}>copiar URL</button>
          </p>
        </div>
      )}
    </div>
  );
}
