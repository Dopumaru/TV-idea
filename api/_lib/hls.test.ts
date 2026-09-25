import { describe, expect, it } from 'vitest';
import { isHlsPlaylist, proxyUrl, rewritePlaylist } from './hls.js';
import { isPrivateHost } from './upstream.js';

const unwrap = (u: string) => new URLSearchParams(u.split('?')[1]);

describe('rewritePlaylist', () => {
  it('proxifica variantes relativas, absolutas e URIs de tags', () => {
    const master = [
      '#EXTM3U',
      '#EXT-X-KEY:METHOD=AES-128,URI="key.bin",IV=0x1',
      '#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="a",URI="../audio/pt.m3u8"',
      '#EXT-X-STREAM-INF:BANDWIDTH=1000',
      'low/index.m3u8?token=1',
      '',
      '#EXT-X-STREAM-INF:BANDWIDTH=2000',
      'https://cdn.other.com/hi.m3u8',
    ].join('\n');
    const out = rewritePlaylist(master, 'http://ex.com/live/master.m3u8', { referrer: 'https://site.com/' }).split('\n');

    expect(unwrap(out[1].match(/URI="([^"]+)"/)![1]).get('url')).toBe('http://ex.com/live/key.bin');
    expect(unwrap(out[2].match(/URI="([^"]+)"/)![1]).get('url')).toBe('http://ex.com/audio/pt.m3u8');
    expect(out[4].startsWith('/api/proxy?')).toBe(true);
    expect(unwrap(out[4]).get('url')).toBe('http://ex.com/live/low/index.m3u8?token=1');
    expect(unwrap(out[4]).get('ref')).toBe('https://site.com/');
    expect(out[5]).toBe('');
    expect(unwrap(out[7]).get('url')).toBe('https://cdn.other.com/hi.m3u8');
    expect(out[3]).toBe('#EXT-X-STREAM-INF:BANDWIDTH=1000');
  });

  it('com directSegments, mantém só playlists no proxy', () => {
    const opts = { directSegments: true };
    const master = '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,URI="audio/pt.m3u8?sid=1"\n#EXT-X-STREAM-INF:BANDWIDTH=1\nv/720.m3u8';
    const m = rewritePlaylist(master, 'https://st.com/x/master.m3u8', opts).split('\n');
    expect(unwrap(m[1].match(/URI="([^"]+)"/)![1]).get('url')).toBe('https://st.com/x/audio/pt.m3u8?sid=1');
    expect(unwrap(m[1].match(/URI="([^"]+)"/)![1]).get('seg')).toBe('direct');
    expect(unwrap(m[3]).get('url')).toBe('https://st.com/x/v/720.m3u8');

    const media = '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="https://cdn.com/k.key"\n#EXTINF:6,\nseg1.ts\n#EXTINF:6,\nhttps://cdn.com/seg2.ts';
    expect(rewritePlaylist(media, 'https://st.com/x/v/720.m3u8', opts).split('\n')).toEqual([
      '#EXTM3U',
      '#EXT-X-KEY:METHOD=AES-128,URI="https://cdn.com/k.key"',
      '#EXTINF:6,',
      'https://st.com/x/v/seg1.ts',
      '#EXTINF:6,',
      'https://cdn.com/seg2.ts',
    ]);
  });

  it('proxyUrl omite parâmetros vazios', () => {
    expect(proxyUrl('http://a.com/x.ts')).toBe('/api/proxy?url=http%3A%2F%2Fa.com%2Fx.ts');
  });
});

describe('isHlsPlaylist', () => {
  it('diferencia HLS de lista de canais', () => {
    expect(isHlsPlaylist('#EXTM3U\n#EXT-X-VERSION:3\n')).toBe(true);
    expect(isHlsPlaylist('#EXTM3U\n#EXTINF:-1,Canal\nhttp://a/b.m3u8')).toBe(false);
  });
});

describe('isPrivateHost', () => {
  it.each([
    ['localhost', true],
    ['127.0.0.1', true],
    ['10.1.2.3', true],
    ['172.20.0.1', true],
    ['192.168.0.10', true],
    ['169.254.169.254', true],
    ['[::1]', true],
    ['45.162.230.234', false],
    ['cdn.jmvstream.com', false],
    ['172.32.0.1', false],
  ])('%s → %s', (host, expected) => {
    expect(isPrivateHost(host)).toBe(expected);
  });
});
