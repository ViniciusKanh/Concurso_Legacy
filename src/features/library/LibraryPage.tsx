/**
 * T56 — Biblioteca do Legado (protótipo v0.6): videoteca com vídeos reais do YouTube escolhidos pelo
 * Curador, resumos, referências e baralhos de flashcards das suas aulas. Painel lateral com a aula do
 * vídeo selecionado (resumo e fontes da própria aula). Nada é inventado: sem dados, estados vazios.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { LibraryDto } from '@shared/api';
import { errorMessage } from '@/lib/api';
import { useLibrary } from '@/lib/academia';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input, Select } from '@/components/ui/Form';
import { Modal } from '@/components/ui/Overlay';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { KitPanel, RealmBanner, RealmTabs, StatusChip } from '@/components/ui/Realm';
import { fmtDuration, subjectIcon } from '@/features/academia/kit';

type Tab = 'videos' | 'resumos' | 'refs' | 'cards';
type Order = 'relevancia' | 'recentes' | 'curtos' | 'longos';
type Video = LibraryDto['videos'][number];

function Counter({
  icon,
  value,
  label,
  tone,
}: {
  icon: IconName;
  value: number;
  label: string;
  tone: string;
}) {
  return (
    <span
      className={cn(
        'flex w-[76px] flex-col items-center sm:w-[98px] border-[3px] border-gold px-1 py-1 text-center shadow-[2px_2px_0_var(--color-outline)]',
        tone,
      )}
    >
      <PixelIcon name={icon} size={30} />
      <span className="font-display text-[10px] leading-tight font-bold sm:text-xs">
        {value} {label}
      </span>
    </span>
  );
}

function VideoCard({
  v,
  selected,
  onSelect,
  onPlay,
}: {
  v: Video;
  selected: boolean;
  onSelect: () => void;
  onPlay: () => void;
}) {
  return (
    <li
      className={cn(
        'flex flex-col overflow-hidden border-[3px] bg-paper-soft text-ink shadow-[3px_3px_0_var(--color-outline)]',
        selected ? 'border-gold ring-2 ring-gold' : 'border-gold-dark',
      )}
    >
      <button
        type="button"
        className="group relative block aspect-video w-full bg-night"
        onClick={onPlay}
        aria-label={`Assistir: ${v.title}`}
      >
        {v.thumbnailUrl ? (
          <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : null}
        <span className="absolute top-1.5 left-1.5">
          <StatusChip tone="done">Curadoria</StatusChip>
        </span>
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-11 w-14 items-center justify-center border-[3px] border-outline bg-ruby shadow-[inset_0_-4px_0_rgb(0_0_0_/_0.25)] group-hover:scale-110">
            <PixelIcon name="play" size={26} />
          </span>
        </span>
        {v.durationSeconds ? (
          <span className="absolute right-1.5 bottom-1.5 flex items-center gap-1 border-2 border-outline bg-night/90 px-1.5 font-display text-xs font-bold text-parchment">
            <PixelIcon name="hourglass" size={12} /> {fmtDuration(v.durationSeconds)}
          </span>
        ) : null}
      </button>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="flex flex-1 flex-col gap-1 p-2 text-left hover:bg-gold/10"
      >
        <span className="line-clamp-2 font-display text-base leading-tight font-bold">{v.title}</span>
        <span className="flex items-center gap-1 text-xs text-ink-soft">
          <PixelIcon name="cap" size={14} /> {v.channelTitle}
        </span>
        <span className="line-clamp-1 text-xs">Aula: {v.lessonTitle}</span>
        <span className="mt-auto flex flex-wrap gap-1 pt-1">
          <span className="rounded-sm border-2 border-gold-dark bg-parchment px-1.5 text-xs font-bold">
            {v.subjectName}
          </span>
          {v.publishedAt ? (
            <span className="rounded-sm border-2 border-gold-dark bg-parchment px-1.5 text-xs">
              {new Date(v.publishedAt).getFullYear()}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

function SelectedLesson({ d, v, onPlay }: { d: LibraryDto; v: Video | null; onPlay: (v: Video) => void }) {
  if (!v)
    return (
      <KitPanel icon="play" title="Aula Selecionada">
        <p className="text-sm text-ink-soft">Escolha um vídeo para ver o resumo e as fontes da aula.</p>
      </KitPanel>
    );
  const summary = d.summaries.find((s) => s.lessonId === v.lessonId);
  const refs = d.references.filter((r) => r.lessonId === v.lessonId);
  const deck = d.decks.find((x) => x.lessonId === v.lessonId);
  return (
    <div className="flex flex-col gap-3">
      <KitPanel icon="play" title="Aula Selecionada">
        <div className="flex items-start gap-2">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center border-2 border-outline bg-blue-dark">
            <PixelIcon name={subjectIcon(v.subjectName)} size={36} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display leading-tight font-bold">{v.lessonTitle}</p>
            <p className="text-xs text-ink-soft">{v.subjectName}</p>
          </div>
          {v.durationSeconds ? (
            <span className="shrink-0 border-2 border-outline bg-night px-1.5 font-display text-xs font-bold text-parchment">
              {fmtDuration(v.durationSeconds)}
            </span>
          ) : null}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <PixelButton size="sm" icon="play" onClick={() => onPlay(v)}>
            Assistir
          </PixelButton>
          <PixelLinkButton
            size="sm"
            variant="secondary"
            icon="openbook"
            to={`/app/academia/aula/${v.lessonId}`}
          >
            Abrir aula
          </PixelLinkButton>
        </div>
      </KitPanel>
      <KitPanel icon="openbook" title="Resumo da Aula">
        {summary?.points.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {summary.points.slice(0, 5).map((p) => (
              <li key={p} className="flex items-start gap-1.5">
                <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" /> {p}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">A aula ainda não tem resumo escrito.</p>
        )}
      </KitPanel>
      <KitPanel icon="books" title={`Fontes da Aula (${refs.length})`}>
        {refs.length ? (
          <ul className="flex flex-col gap-1 text-sm">
            {refs.slice(0, 5).map((r, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <PixelIcon name="scales" size={16} className="mt-0.5 shrink-0" />
                <span>
                  <b>{r.title}</b>
                  {r.detail ? ` — ${r.detail}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Sem referências registradas nesta aula.</p>
        )}
      </KitPanel>
      <KitPanel icon="crystal" title="Materiais da Aula">
        <ul className="flex flex-col gap-1.5 text-sm">
          <li>
            <Link
              to={`/app/academia/aula/${v.lessonId}?aba=resumo`}
              className="flex items-center gap-2 hover:underline"
            >
              <PixelIcon name="scroll" size={20} /> Resumo completo
            </Link>
          </li>
          <li>
            <Link to="/app/revisoes" className="flex items-center gap-2 hover:underline">
              <PixelIcon name="cycle" size={20} /> Flashcards da aula:{' '}
              {deck ? `${deck.cards} cartões (${deck.due} para hoje)` : 'nenhum ainda'}
            </Link>
          </li>
        </ul>
      </KitPanel>
    </div>
  );
}

export function LibraryPage() {
  useDocumentTitle('Biblioteca');
  const q = useLibrary();
  const [tab, setTab] = useState<Tab>('videos');
  const [play, setPlay] = useState<Video | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  const [subject, setSubject] = useState('');
  const [order, setOrder] = useState<Order>('relevancia');
  const d = q.data;
  const subjects = useMemo(
    () =>
      [
        ...new Set([
          ...(d?.videos ?? []).map((v) => v.subjectName),
          ...(d?.summaries ?? []).map((s) => s.subjectName),
          ...(d?.decks ?? []).map((x) => x.subjectName),
        ]),
      ]
        .filter(Boolean)
        .sort(),
    [d],
  );
  const t = term.trim().toLowerCase();
  const match = (...xs: string[]) => !t || xs.some((x) => x.toLowerCase().includes(t));
  const bySub = (n: string) => !subject || n === subject;
  const videos = useMemo(() => {
    const list = (d?.videos ?? []).filter(
      (v) => bySub(v.subjectName) && match(v.title, v.channelTitle, v.lessonTitle, v.subjectName),
    );
    const dur = (v: Video) => v.durationSeconds ?? 0;
    if (order === 'recentes')
      return [...list].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
    if (order === 'curtos') return [...list].sort((a, b) => dur(a) - dur(b));
    if (order === 'longos') return [...list].sort((a, b) => dur(b) - dur(a));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, term, subject, order]);

  if (q.isLoading)
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-28" />
        <Skeleton className="h-12" />
        <Skeleton className="h-[420px]" />
      </div>
    );
  if (q.isError || !d) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const selected = videos.find((v) => v.lessonId + v.videoId === selId) ?? videos[0] ?? null;
  const empty = !d.videos.length && !d.summaries.length && !d.decks.length;

  return (
    <>
      <RealmBanner
        icon="books"
        title="Biblioteca do Legado"
        subtitle="Materiais das suas aulas: vídeos reais, resumos, referências e flashcards."
        scene="study"
        wizard
        right={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Counter
              icon="play"
              value={d.videos.length}
              label="vídeos"
              tone="bg-purple-deep text-parchment"
            />
            <Counter
              icon="scroll"
              value={d.summaries.length}
              label="resumos"
              tone="bg-blue-deep text-parchment"
            />
            <Counter
              icon="openbook"
              value={d.references.length}
              label="referências"
              tone="bg-green-deep text-parchment"
            />
            <Counter
              icon="crystal"
              value={d.flashcards}
              label="flashcards"
              tone="bg-violet-dark text-parchment"
            />
          </div>
        }
      />
      {empty ? (
        <section className="frame frame-parchment">
          <EmptyState
            tone="parchment"
            icon="books"
            title="As estantes ainda estão vazias"
            description="Os materiais aparecem aqui conforme o Professor escreve suas aulas e o Curador seleciona videoaulas."
            action={
              <PixelLinkButton to="/app/academia" icon="cap">
                Ir para a Academia
              </PixelLinkButton>
            }
          />
        </section>
      ) : (
        <>
          <RealmTabs<Tab>
            label="Seções da biblioteca"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'videos', label: 'Videoteca', icon: 'play' },
              { id: 'resumos', label: 'Resumos', icon: 'scroll' },
              { id: 'refs', label: 'Referências', icon: 'bookmark' },
              { id: 'cards', label: 'Flashcards', icon: 'crystal' },
            ]}
          />
          <section className="frame frame-gold-night text-parchment">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <label className="flex min-w-60 flex-1 items-center gap-2">
                <PixelIcon name="search" size={22} />
                <span className="sr-only">Buscar na Biblioteca</span>
                <Input
                  placeholder="Buscar na Biblioteca (título, tema, canal ou aula)…"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                />
              </label>
              <label className="flex items-center gap-1 text-sm font-semibold">
                <PixelIcon name="books" size={20} />
                <span className="sr-only">Disciplina</span>
                <Select value={subject} onChange={(e) => setSubject(e.target.value)} className="w-auto">
                  <option value="">Disciplina: Todas</option>
                  {subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </label>
              {tab === 'videos' ? (
                <label className="flex items-center gap-1 text-sm font-semibold">
                  <span className="sr-only">Ordenar</span>
                  <Select
                    value={order}
                    onChange={(e) => setOrder(e.target.value as Order)}
                    className="w-auto"
                  >
                    <option value="relevancia">Ordenar: Relevância</option>
                    <option value="recentes">Mais recentes</option>
                    <option value="curtos">Mais curtos</option>
                    <option value="longos">Mais longos</option>
                  </Select>
                </label>
              ) : null}
            </div>

            {tab === 'videos' ? (
              d.videos.length ? (
                <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
                  {videos.length ? (
                    <ul className="grid content-start gap-3 sm:grid-cols-2 2xl:grid-cols-3">
                      {videos.map((v) => (
                        <VideoCard
                          key={v.lessonId + v.videoId}
                          v={v}
                          selected={selected === v}
                          onSelect={() => setSelId(v.lessonId + v.videoId)}
                          onPlay={() => setPlay(v)}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="py-6 text-center text-sm">Nenhum vídeo com esses filtros.</p>
                  )}
                  <SelectedLesson d={d} v={selected} onPlay={setPlay} />
                </div>
              ) : (
                <EmptyState
                  icon="play"
                  title="Nada na videoteca ainda"
                  description="O Curador escolhe videoaulas reais do YouTube quando a aula é escrita (requer a chave da YouTube Data API). Enquanto isso, veja os resumos e flashcards."
                  action={
                    <PixelButton variant="secondary" icon="scroll" onClick={() => setTab('resumos')}>
                      Ver resumos
                    </PixelButton>
                  }
                />
              )
            ) : tab === 'resumos' ? (
              <ul className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                {d.summaries
                  .filter((s) => bySub(s.subjectName) && match(s.title, s.subjectName, ...s.points))
                  .map((s) => (
                    <li key={s.lessonId}>
                      <KitPanel icon={subjectIcon(s.subjectName)} title={s.title}>
                        <p className="mb-1 text-xs text-ink-soft">{s.subjectName}</p>
                        <ul className="flex flex-col gap-1 text-sm">
                          {s.points.slice(0, 5).map((p) => (
                            <li key={p} className="flex items-start gap-1.5">
                              <PixelIcon name="check" size={16} className="mt-0.5 shrink-0" /> {p}
                            </li>
                          ))}
                        </ul>
                        <Link
                          to={`/app/academia/aula/${s.lessonId}?aba=resumo`}
                          className="mt-1 inline-block text-sm font-bold underline"
                        >
                          Resumo completo →
                        </Link>
                      </KitPanel>
                    </li>
                  ))}
              </ul>
            ) : tab === 'refs' ? (
              <KitPanel icon="bookmark" title="Referências das Aulas">
                <ul className="divide-y-2 divide-paper-line">
                  {d.references
                    .filter((r) => bySub(r.subjectName) && match(r.title, r.detail, r.lessonTitle))
                    .map((r, i) => (
                      <li key={i} className="flex flex-wrap items-start gap-2 py-1.5 text-sm">
                        <PixelIcon name="scales" size={18} className="mt-0.5 shrink-0" />
                        <span className="min-w-0 flex-1">
                          <b>{r.title}</b>
                          {r.detail ? ` — ${r.detail}` : ''}
                        </span>
                        <Link to={`/app/academia/aula/${r.lessonId}`} className="shrink-0 text-xs underline">
                          {r.lessonTitle}
                        </Link>
                      </li>
                    ))}
                </ul>
                {!d.references.length ? (
                  <p className="text-sm text-ink-soft">Nenhuma referência ainda.</p>
                ) : null}
              </KitPanel>
            ) : d.decks.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                {d.decks
                  .filter((x) => bySub(x.subjectName) && match(x.lessonTitle, x.subjectName))
                  .map((x) => (
                    <li
                      key={x.lessonId}
                      className="flex flex-col gap-2 border-[3px] border-gold-dark bg-paper-soft p-3 text-ink shadow-[3px_3px_0_var(--color-outline)]"
                    >
                      <span className="flex items-center gap-2">
                        <PixelIcon name="crystal" size={34} />
                        <span className="min-w-0">
                          <span className="block font-display leading-tight font-bold">{x.lessonTitle}</span>
                          <span className="block text-xs text-ink-soft">{x.subjectName}</span>
                        </span>
                      </span>
                      <span className="flex gap-2 text-sm">
                        <StatusChip tone="scheduled">{x.cards} cartões</StatusChip>
                        {x.due ? (
                          <StatusChip tone="processing">{x.due} para hoje</StatusChip>
                        ) : (
                          <StatusChip tone="done">Em dia</StatusChip>
                        )}
                      </span>
                      <PixelLinkButton
                        to="/app/revisoes"
                        size="sm"
                        variant={x.due ? 'primary' : 'ghost'}
                        icon="cycle"
                      >
                        {x.due ? 'Revisar agora' : 'Abrir revisões'}
                      </PixelLinkButton>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm">Os flashcards nascem das aulas concluídas.</p>
            )}
          </section>
        </>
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
