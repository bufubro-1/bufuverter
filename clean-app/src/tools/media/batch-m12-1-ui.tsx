import { useEffect, useRef, useState } from 'react';
import { Download, Film, Music } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';
import type { ToolComponentProps } from '../../types/tool';
import { SITES } from './batch-m12-1';
import type { Format } from './batch-m12-1';

type State =
  | { status: 'idle' | 'queued' | 'running' }
  | { status: 'done'; format: Format; href: string }
  | { status: 'error'; error: string };

const API = '/api/download';
const NO_ANSWER = 'The download server is not answering. Reload the page and try again.';
const POLL_MS = 2000;
// About a minute, so a phone that changes networks does not lose its download.
const MAX_MISSES = 30;

const STATUS_TEXT = {
  idle: 'Ready · downloads through the server',
  queued: 'Waiting for another download to finish...',
  running: 'Downloading on the server. Long videos can take a few minutes...',
  done: 'Ready to save. The server deletes the file after 30 minutes.',
  error: 'Download failed'
};

async function readJson(res: Response): Promise<{ id?: string; status?: string; error?: string }> {
  return res.json().catch(() => ({}));
}

export default function VideoDownloaderTool({ tool }: ToolComponentProps) {
  const entry = SITES.find((s) => s.slug === tool.slug);
  if (!entry) throw new Error(`Unknown downloader tool: ${tool.slug}`);
  const { site, example, formats } = entry;

  const { setStatusText } = useToolShell();
  const [link, setLink] = useState('');
  const [state, setState] = useState<State>({ status: 'idle' });
  const abort = useRef(new AbortController());
  const busy = state.status === 'queued' || state.status === 'running';

  useEffect(() => setStatusText(STATUS_TEXT[state.status]), [state.status, setStatusText]);
  useEffect(() => {
    const controller = new AbortController();
    abort.current = controller;
    return () => controller.abort();
  }, []);

  const start = async (format: Format) => {
    const { signal } = abort.current;
    const finish = (next: State) => !signal.aborted && setState(next);
    setState({ status: 'queued' });
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: link, format }),
        signal
      });
      const { id, error } = await readJson(res);
      if (!id) return finish({ status: 'error', error: error ?? NO_ANSWER });

      for (let misses = 0; misses < MAX_MISSES && !signal.aborted; ) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        const job = await fetch(`${API}/${id}`, { signal }).then(readJson, () => ({}) as Awaited<ReturnType<typeof readJson>>);
        if (job.error) return finish({ status: 'error', error: job.error });
        if (job.status === 'done') return finish({ status: 'done', format, href: `${API}/${id}/file` });
        if (job.status === 'queued' || job.status === 'running') {
          misses = 0;
          finish({ status: job.status });
        } else misses++;
      }
      finish({ status: 'error', error: NO_ANSWER });
    } catch {
      finish({ status: 'error', error: NO_ANSWER });
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <form
        className="p-4 jk-surface space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void start(formats[0]);
        }}
      >
        <div>
          <label htmlFor="video-link" className="block text-xs font-extrabold mb-1">{site} link</label>
          <input
            id="video-link"
            type="text"
            inputMode="url"
            autoComplete="off"
            required
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder={example}
            className="jk-input text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {formats.map((format, i) => {
            const Icon = format === 'mp4' ? Film : Music;
            return (
              <button
                key={format}
                type={i === 0 ? 'submit' : 'button'}
                disabled={busy || !link.trim()}
                onClick={i === 0 ? undefined : () => void start(format)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold ${i === 0 ? 'bg-[var(--ink)] text-[var(--bg)]' : 'bg-[var(--surface)]'} jk-tactile-sm cursor-pointer disabled:opacity-50`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download {format.toUpperCase()}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[var(--ink-muted)]">
          {formats.includes('mp4')
            ? `The link goes to this app's server, which fetches it from ${site}. Up to 1080p and 2 hours; no live streams, playlists or videos that need a login; for posts with several items, the first video is saved. Only download videos you have the right to save.`
            : `The link goes to this app's server, which fetches the track from ${site}. Up to 2 hours; no live streams, playlists or tracks that need a login. Only download tracks you have the right to save.`}
        </p>
      </form>

      <div role="status">
        {(busy || state.status === 'done') && (
          <div className="p-4 jk-surface flex flex-wrap items-center gap-3 text-sm font-bold">
            <span>{STATUS_TEXT[state.status]}</span>
            {state.status === 'done' && (
              <a
                href={state.href}
                download
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--ink)] text-[var(--bg)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save {state.format.toUpperCase()}</span>
              </a>
            )}
          </div>
        )}
      </div>
      {state.status === 'error' && (
        <div role="alert" className="p-3 bg-[var(--accent-coral)] text-[#111111] jk-surface text-xs font-bold break-words">{state.error}</div>
      )}
    </div>
  );
}
