import { useState } from 'react';
import { Link } from 'react-router';
import type { LibraryDto } from '@shared/api';
import { errorMessage } from '@/lib/api';
import { useLibrary } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Tabs } from '@/components/ui/Navigation';
import { Modal } from '@/components/ui/Overlay';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { fmtDuration, subjectIcon } from '@/features/academia/kit';

/** T56 — Biblioteca do Legado: videoaulas verificadas, resumos e referências das suas aulas. */
export function LibraryPage() {
  useDocumentTitle('Biblioteca');
  const q = useLibrary();
  const [tab, setTab] = useState('videos');
  const [play, setPlay] = useState<LibraryDto['videos'][number] | null>(null);
  if (q.isLoading) return <Skeleton className="h-[480px]" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const d = q.data;
  const empty = !d.videos.length && !d.summaries.length;

  return (
    <>
      <header className="frame frame-gold-night mb-3 flex flex-wrap items-center gap-3">
        <span className="flex h-14 w-14 items-center justify-center border-2 border-outline bg-blue-dark shadow-[inset_0_0_0_2px_var(--color-gold)]">
          <PixelIcon name="books" size={38} />
        </span>
        <div>
          <h1 className="text-3xl font-bold text-gold text-shadow-pixel">Biblioteca do Legado</h1>
          <p className="text-muted">Materiais das suas aulas: vídeos reais, resumos e referências.</p>
        </div>
        <ul className="ml-auto flex gap-2 text-parchment">
          {(
            [
              ['play', d.videos.length, 'vídeos'],
              ['scroll', d.summaries.length, 'resumos'],
              ['scales', d.references.length, 'referências'],
              ['cycle', d.flashcards, 'flashcards'],
            ] as const
          ).map(([icon, v, l]) => (
            <li key={l} className="frame frame-sm flex items-center gap-1 bg-surface font-display">
              <PixelIcon name={icon} size={20} /> {v} {l}
            </li>
          ))}
        </ul>
      </header>
      {empty ? (
        <EmptyState
          icon="books"
          title="As estantes ainda estão vazias"
          description="Os materiais aparecem aqui conforme o Professor escreve suas aulas e o Curador seleciona videoaulas."
          action={
            <PixelLinkButton to="/app/academia" icon="cap">
              Ir para a Academia
            </PixelLinkButton>
          }
        />
      ) : (
        <section className="frame frame-parchment">
          <Tabs
            label="Seções da biblioteca"
            value={tab}
            onChange={setTab}
            items={[
              {
                id: 'videos',
                label: 'Videoteca',
                icon: 'play',
                content: d.videos.length ? (
                  <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {d.videos.map((v) => (
                      <li key={v.lessonId + v.videoId} className="border-2 border-outline bg-[#fbf3de]">
                        <button
                          type="button"
                          className="group relative block aspect-video w-full bg-night"
                          onClick={() => setPlay(v)}
                          aria-label={`Assistir: ${v.title}`}
                        >
                          {v.thumbnailUrl ? (
                            <img
                              src={v.thumbnailUrl}
                              alt=""
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : null}
                          <span className="absolute inset-0 flex items-center justify-center">
                            <PixelIcon name="play" size={48} className="group-hover:scale-110" />
                          </span>
                          {v.durationSeconds ? (
                            <span className="absolute right-1 bottom-1 bg-night/90 px-1 font-display text-xs text-parchment">
                              {fmtDuration(v.durationSeconds)}
                            </span>
                          ) : null}
                        </button>
                        <div className="p-2">
                          <p className="line-clamp-2 text-sm font-semibold">{v.title}</p>
                          <p className="text-xs text-ink-soft">{v.channelTitle}</p>
                          <Link
                            to={`/app/academia/aula/${v.lessonId}`}
                            className="mt-1 flex items-center gap-1 text-xs underline"
                          >
                            <PixelIcon name={subjectIcon(v.subjectName)} size={14} /> {v.lessonTitle}
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-soft">
                    Nenhum vídeo selecionado ainda (requer a chave da YouTube Data API configurada pelo
                    administrador).
                  </p>
                ),
              },
              {
                id: 'resumos',
                label: 'Resumos',
                icon: 'scroll',
                content: (
                  <ul className="mt-2 grid gap-3 lg:grid-cols-2">
                    {d.summaries.map((s) => (
                      <li key={s.lessonId} className="border-2 border-parchment-3 bg-[#fbf3de] p-3">
                        <p className="flex items-center gap-2 font-display text-lg font-bold">
                          <PixelIcon name={subjectIcon(s.subjectName)} size={22} /> {s.title}
                        </p>
                        <p className="mb-1 text-xs text-ink-soft">{s.subjectName}</p>
                        <ul className="list-disc pl-5 text-sm">
                          {s.points.slice(0, 5).map((p) => (
                            <li key={p}>{p}</li>
                          ))}
                        </ul>
                        <Link
                          to={`/app/academia/aula/${s.lessonId}?aba=resumo`}
                          className="mt-1 inline-block text-sm underline"
                        >
                          Resumo completo
                        </Link>
                      </li>
                    ))}
                  </ul>
                ),
              },
              {
                id: 'refs',
                label: 'Referências',
                icon: 'scales',
                content: (
                  <ul className="mt-2 divide-y-2 divide-parchment-3">
                    {d.references.map((r, i) => (
                      <li key={i} className="flex items-start gap-2 py-1.5 text-sm">
                        <PixelIcon name="scales" size={18} className="mt-0.5 shrink-0" />
                        <span className="flex-1">
                          <b>{r.title}</b>
                          {r.detail ? ` — ${r.detail}` : ''}
                        </span>
                        <Link to={`/app/academia/aula/${r.lessonId}`} className="shrink-0 text-xs underline">
                          {r.lessonTitle}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ),
              },
            ]}
          />
        </section>
      )}
      <Modal open={!!play} onClose={() => setPlay(null)} title={play?.title ?? ''}>
        {play ? (
          <div className="aspect-video w-full">
            <iframe
              className="h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${play.videoId}?autoplay=1&rel=0`}
              title={play.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : null}
      </Modal>
    </>
  );
}
