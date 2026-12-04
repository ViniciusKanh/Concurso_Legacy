/** Base de Conhecimento: artigos de ajuda com busca, categorias e voto de utilidade. */
import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { KbArticleDto, SupportCategoryDto } from '@shared/api';
import { CATEGORY_LABEL, SUPPORT_CATEGORIES } from '@shared/domain/support';
import { api, errorMessage } from '@/lib/api';
import { skeys, useKb, useSupportAction } from '@/lib/support';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { cn } from '@/lib/cn';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { OracleSprite } from '@/components/pixel/HeroSprite';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Feedback';
import { Input } from '@/components/ui/Form';
import { BoardTitle, Panel, PillTabs } from '@/components/ui/Board';
import { CATEGORY_ICON, NewTicketModal } from './kit';

type Cat = 'todas' | SupportCategoryDto;

export function KnowledgePage() {
  useDocumentTitle('Base de Conhecimento');
  const [term, setTerm] = useState('');
  const q = useKb(useDeferredValue(term.trim()));
  const [cat, setCat] = useState<Cat>('todas');
  const [sel, setSel] = useState<string | null>(null);
  const [ticket, setTicket] = useState(false);
  const list = (q.data ?? []).filter((a) => cat === 'todas' || a.category === cat);
  return (
    <>
      <BoardTitle
        icon="openbook"
        title="Base de Conhecimento"
        subtitle="Guias e soluções rápidas do Reino."
        right={
          <PixelLinkButton to="/app/suporte" variant="ghost" icon="arrowleft" size="sm">
            Central
          </PixelLinkButton>
        }
      />
      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Panel
          icon="search"
          title="Artigos"
          extra={<span className="text-xs text-muted">{list.length} artigo(s)</span>}
        >
          <label className="mb-2 block">
            <span className="sr-only">Buscar na base</span>
            <Input
              placeholder="Buscar: chave Gemini, edital, senha…"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
          <div className="mb-2">
            <PillTabs<Cat>
              label="Categoria"
              size="sm"
              value={cat}
              onChange={setCat}
              items={[
                { id: 'todas', label: 'Todas' },
                ...SUPPORT_CATEGORIES.map((c) => ({ id: c as Cat, label: CATEGORY_LABEL[c] })),
              ]}
            />
          </div>
          {q.isLoading ? (
            <Skeleton className="h-64" />
          ) : q.isError ? (
            <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />
          ) : list.length ? (
            <ul className="flex flex-col gap-1.5">
              {list.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setSel(a.id)}
                    aria-current={sel === a.id}
                    className={cn(
                      'flex w-full items-center gap-2 border-2 px-2 py-1.5 text-left',
                      sel === a.id
                        ? 'border-gold bg-surface-3'
                        : 'border-gold-dark/60 bg-night-deep hover:border-gold',
                    )}
                  >
                    <PixelIcon name={CATEGORY_ICON[a.category]} size={22} />
                    <span className="flex-1 font-semibold">{a.title}</span>
                    <span className="text-xs text-muted">{CATEGORY_LABEL[a.category]}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-sm">
              Nada encontrado.{' '}
              <button type="button" className="font-bold underline" onClick={() => setTicket(true)}>
                Abrir uma solicitação
              </button>
            </p>
          )}
        </Panel>
        {sel ? (
          <Article key={sel} id={sel} />
        ) : (
          <section className="frame frame-parchment flex items-center gap-4">
            <OracleSprite scale={4} className="shrink-0" />
            <div>
              <h2 className="font-display text-2xl font-bold">Escolha um artigo</h2>
              <p className="text-ink-soft">
                Selecione um guia ao lado. Não encontrou a resposta? A equipe responde pela Central de
                Atendimento.
              </p>
              <PixelButton icon="plus" className="mt-2" onClick={() => setTicket(true)}>
                Nova Solicitação
              </PixelButton>
            </div>
          </section>
        )}
      </div>
      <NewTicketModal open={ticket} onClose={() => setTicket(false)} />
    </>
  );
}

function Article({ id }: { id: string }) {
  const q = useQuery({
    queryKey: skeys.article(id),
    queryFn: () => api<KbArticleDto>(`/api/support/kb/${id}`),
  });
  const [voted, setVoted] = useState(false);
  const vote = useSupportAction(
    (helpful: boolean) => api(`/api/support/kb/${id}/vote`, { body: { helpful } }),
    'Obrigado pelo retorno!',
    () => setVoted(true),
  );
  if (q.isLoading) return <Skeleton className="h-64" />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const a = q.data;
  return (
    <article className="frame frame-parchment" aria-labelledby="artigo-titulo">
      <p className="flex items-center gap-1.5 text-sm text-ink-soft">
        <PixelIcon name={CATEGORY_ICON[a.category]} size={18} /> {CATEGORY_LABEL[a.category]} · atualizado em{' '}
        {new Date(a.updatedAt).toLocaleDateString('pt-BR')}
      </p>
      <h2 id="artigo-titulo" className="mb-2 font-display text-2xl font-bold">
        {a.title}
      </h2>
      <div className="flex flex-col gap-2 leading-relaxed">
        {a.body.split(/\n{2,}/).map((para, i) =>
          /^(\d+\.|-) /m.test(para) ? (
            <ul key={i} className="list-inside list-disc pl-1">
              {para.split('\n').map((l) => (
                <li key={l}>{l.replace(/^(\d+\.|-) /, '')}</li>
              ))}
            </ul>
          ) : (
            <p key={i}>{para}</p>
          ),
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t-2 border-parchment-3 pt-3">
        <span className="font-semibold">Este artigo ajudou?</span>
        {voted ? (
          <span className="text-sm text-emerald-dark">Voto registrado ✓</span>
        ) : (
          <>
            <PixelButton
              size="sm"
              variant="primary"
              icon="check"
              loading={vote.isPending}
              onClick={() => vote.mutate(true)}
            >
              Sim
            </PixelButton>
            <PixelButton
              size="sm"
              variant="ghost"
              icon="close"
              loading={vote.isPending}
              onClick={() => vote.mutate(false)}
            >
              Não
            </PixelButton>
          </>
        )}
      </div>
    </article>
  );
}
