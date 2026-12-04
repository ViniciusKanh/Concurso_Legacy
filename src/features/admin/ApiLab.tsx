import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { ParchmentCard } from '@/components/ui/Panel';
import { Checkbox, FormField, Input, Select } from '@/components/ui/Form';
import { PixelButton } from '@/components/ui/Button';
import { EmptyState, useToast } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { GeminiRoles, type ListResult } from './GeminiRoles';

interface GeminiModel {
  id: string;
  displayName: string;
  description: string;
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  thinking: boolean;
}
interface ActiveModel {
  model: string | null;
  source: 'painel' | 'env' | null;
}
interface GenerateResult {
  model: string;
  text: string;
  finishReason: string | null;
  usage: {
    promptTokens: number | null;
    outputTokens: number | null;
    thoughtsTokens: number | null;
    totalTokens: number | null;
  };
  latencyMs: number;
}
interface Video {
  videoId: string;
  title: string;
  channelTitle: string;
  publishedAt: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  embeddable: boolean | null;
  privacyStatus: string | null;
  defaultAudioLanguage: string | null;
  url: string;
}

const fmtNum = (n: number | null | undefined) => (n == null ? '—' : n.toLocaleString('pt-BR'));
function fmtDuration(s: number | null) {
  if (s == null) return '—';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

function GeminiLab() {
  const toast = useToast();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('');
  const [active, setActive] = useState<ActiveModel | null>(null);
  const [prompt, setPrompt] = useState(
    'Explique, em até 5 frases e em português, o que é um ato administrativo vinculado.',
  );
  const [maxTokens, setMaxTokens] = useState(512);

  const list = useMutation({
    mutationFn: () =>
      api<{ models: GeminiModel[]; active: ActiveModel } & Pick<ListResult, 'roles' | 'recommendedRoles'>>(
        '/api/admin/lab/gemini/models',
      ),
    onSuccess: (d) => setActive(d.active),
  });
  const choose = useMutation({
    mutationFn: (model: string) =>
      api<{ active: ActiveModel }>('/api/admin/settings/gemini-model', { method: 'PUT', body: { model } }),
    onSuccess: (d) => {
      setActive(d.active);
      qc.invalidateQueries({ queryKey: ['admin', 'config'] });
      toast.push('success', `Modelo ativo definido: ${d.active.model}`);
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const gen = useMutation({
    mutationFn: () =>
      api<GenerateResult>('/api/admin/lab/gemini/generate', { body: { prompt, maxOutputTokens: maxTokens } }),
  });

  const models = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (list.data?.models ?? []).filter(
      (m) => !f || m.id.toLowerCase().includes(f) || m.displayName.toLowerCase().includes(f),
    );
  }, [list.data, filter]);
  const current = active ?? list.data?.active ?? null;

  return (
    <ParchmentCard title="Gemini API" icon="wizard" ribbon="violet">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-semibold">Modelo ativo:</span>
        {current?.model ? (
          <>
            <StatusBadge tone="ai">{current.model}</StatusBadge>
            <span className="text-sm text-ink-soft">
              ({current.source === 'painel' ? 'escolhido no painel' : 'definido em GEMINI_MODEL'})
            </span>
          </>
        ) : current ? (
          <StatusBadge tone="warning">Nenhum — escolha abaixo</StatusBadge>
        ) : (
          <span className="text-sm text-ink-soft">carregue a lista para ver</span>
        )}
      </div>
      <div className="mb-3">
        <GeminiRoles shared={{ data: list.data, loading: list.isPending, load: () => list.mutate() }} />
      </div>
      <p className="mb-3 text-sm text-ink-soft">
        A lista vem da própria API com a sua chave: só aparecem os modelos que a conta pode usar e que
        suportam geração de conteúdo. A escolha fica gravada no banco do ambiente atual — no deploy de
        produção, escolha também pelo painel de produção.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <PixelButton variant="ai" icon="scroll" onClick={() => list.mutate()} loading={list.isPending}>
          {list.data ? 'Recarregar modelos' : 'Carregar modelos da conta'}
        </PixelButton>
        {list.data ? (
          <FormField label="Filtrar" className="min-w-[220px] flex-1">
            {({ id }) => (
              <Input
                id={id}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="ex.: flash, pro"
              />
            )}
          </FormField>
        ) : null}
      </div>
      {list.error ? (
        <p role="alert" className="mt-2 font-semibold text-ruby-dark">
          {errorMessage(list.error)}
        </p>
      ) : null}
      {list.data ? (
        models.length === 0 ? (
          <EmptyState tone="parchment" title="Nenhum modelo encontrado" />
        ) : (
          <ul
            className="mt-3 grid max-h-[420px] gap-2 overflow-y-auto pr-1 md:grid-cols-2"
            aria-label="Modelos disponíveis"
          >
            {models.map((m) => {
              const isActive = current?.model === m.id;
              return (
                <li
                  key={m.id}
                  className={`flex flex-col gap-1 border-2 p-2 ${isActive ? 'border-violet-dark bg-[#ece4ff]' : 'border-parchment-3 bg-paper-soft'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">{m.displayName}</p>
                      <p className="font-mono text-xs break-all">{m.id}</p>
                    </div>
                    {isActive ? (
                      <StatusBadge tone="ai">Ativo</StatusBadge>
                    ) : (
                      <PixelButton
                        size="sm"
                        variant="ghost"
                        onClick={() => choose.mutate(m.id)}
                        loading={choose.isPending && choose.variables === m.id}
                      >
                        Usar este
                      </PixelButton>
                    )}
                  </div>
                  {m.description ? <p className="text-xs text-ink-soft">{m.description}</p> : null}
                  <p className="text-xs">
                    Entrada: {fmtNum(m.inputTokenLimit)} tokens · Saída: {fmtNum(m.outputTokenLimit)} tokens
                    {m.thinking ? ' · raciocínio (thinking)' : ''}
                  </p>
                </li>
              );
            })}
          </ul>
        )
      ) : null}

      <form
        className="mt-5 flex flex-col gap-2 border-t-2 border-parchment-3 pt-4"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          gen.mutate();
        }}
      >
        <h3 className="text-lg font-bold">Testar geração</h3>
        <FormField
          label="Prompt de teste"
          hint="Consome tokens da sua conta. Limite: 10 testes a cada 10 minutos."
        >
          {({ id, describedBy }) => (
            <textarea
              id={id}
              aria-describedby={describedBy}
              className="pixel-input min-h-[96px]"
              maxLength={2000}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          )}
        </FormField>
        <div className="flex flex-wrap items-end gap-2">
          <FormField label="Máximo de tokens de saída">
            {({ id }) => (
              <Select id={id} value={maxTokens} onChange={(e) => setMaxTokens(Number(e.target.value))}>
                {[256, 512, 1024, 2048].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <PixelButton
            type="submit"
            variant="primary"
            icon="star"
            loading={gen.isPending}
            disabled={!current?.model && !!current}
          >
            Enviar ao modelo ativo
          </PixelButton>
        </div>
        {gen.error ? (
          <p role="alert" className="font-semibold text-ruby-dark">
            {errorMessage(gen.error)}
          </p>
        ) : null}
        {gen.data ? (
          <div className="border-2 border-ink bg-paper-soft p-3" aria-live="polite">
            <p className="mb-2 flex flex-wrap gap-2 text-xs">
              <StatusBadge tone="ai">{gen.data.model}</StatusBadge>
              <StatusBadge tone="info">{gen.data.latencyMs} ms</StatusBadge>
              <StatusBadge tone="future">Fim: {gen.data.finishReason ?? '—'}</StatusBadge>
              <StatusBadge tone="future">
                Tokens — entrada {fmtNum(gen.data.usage.promptTokens)} · saída{' '}
                {fmtNum(gen.data.usage.outputTokens)} · raciocínio {fmtNum(gen.data.usage.thoughtsTokens)} ·
                total {fmtNum(gen.data.usage.totalTokens)}
              </StatusBadge>
            </p>
            {gen.data.text ? (
              <p className="whitespace-pre-wrap">{gen.data.text}</p>
            ) : (
              <p className="text-ink-soft">
                O modelo não devolveu texto
                {gen.data.finishReason === 'MAX_TOKENS'
                  ? ' — o limite de tokens acabou (modelos com raciocínio gastam tokens pensando). Aumente o máximo.'
                  : '.'}
              </p>
            )}
          </div>
        ) : null}
      </form>
    </ParchmentCard>
  );
}

function YouTubeLab() {
  const [q, setQ] = useState('atos administrativos direito administrativo aula');
  const [maxResults, setMax] = useState(5);
  const [embeddableOnly, setEmb] = useState(true);
  const [preview, setPreview] = useState<string | null>(null);
  const search = useMutation({
    mutationFn: () =>
      api<{ results: Video[]; latencyMs: number }>('/api/admin/lab/youtube/search', {
        body: { q, maxResults, embeddableOnly },
      }),
    onSuccess: () => setPreview(null),
  });
  return (
    <ParchmentCard title="YouTube Data API" icon="scroll" ribbon="ruby">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          search.mutate();
        }}
      >
        <FormField
          label="Buscar videoaulas"
          hint="Resultados reais em português do Brasil. Cada busca consome a cota diária de buscas do seu projeto Google."
          className="min-w-[260px] flex-1"
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              value={q}
              maxLength={150}
              onChange={(e) => setQ(e.target.value)}
            />
          )}
        </FormField>
        <FormField label="Resultados">
          {({ id }) => (
            <Select id={id} value={maxResults} onChange={(e) => setMax(Number(e.target.value))}>
              {[3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          )}
        </FormField>
        <Checkbox
          label="Somente incorporáveis"
          checked={embeddableOnly}
          onChange={(e) => setEmb(e.target.checked)}
        />
        <PixelButton type="submit" variant="danger" icon="target" loading={search.isPending}>
          Buscar
        </PixelButton>
      </form>
      {search.error ? (
        <p role="alert" className="mt-2 font-semibold text-ruby-dark">
          {errorMessage(search.error)}
        </p>
      ) : null}
      {search.data ? (
        <>
          <p className="mt-3 text-sm text-ink-soft">
            {search.data.results.length} vídeo(s) em {search.data.latencyMs} ms.
          </p>
          {search.data.results.length === 0 ? (
            <EmptyState tone="parchment" icon="map" title="Nenhum vídeo encontrado" />
          ) : (
            <ul className="mt-2 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {search.data.results.map((v) => (
                <li
                  key={v.videoId}
                  className="flex flex-col gap-2 border-2 border-parchment-3 bg-paper-soft p-2"
                >
                  {preview === v.videoId ? (
                    <div className="aspect-video w-full">
                      <iframe
                        className="h-full w-full"
                        src={`https://www.youtube-nocookie.com/embed/${v.videoId}`}
                        title={v.title}
                        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    </div>
                  ) : v.thumbnailUrl ? (
                    <img
                      src={v.thumbnailUrl}
                      alt=""
                      loading="lazy"
                      className="aspect-video w-full border-2 border-outline object-cover"
                    />
                  ) : null}
                  <p className="font-bold leading-snug">{v.title}</p>
                  <p className="text-sm">{v.channelTitle}</p>
                  <p className="flex flex-wrap gap-1 text-xs">
                    <StatusBadge tone="info">{fmtDuration(v.durationSeconds)}</StatusBadge>
                    {v.embeddable ? (
                      <StatusBadge tone="success">Incorporável</StatusBadge>
                    ) : (
                      <StatusBadge tone="danger">Não incorporável</StatusBadge>
                    )}
                    {v.publishedAt ? (
                      <StatusBadge tone="future">
                        {new Date(v.publishedAt).toLocaleDateString('pt-BR')}
                      </StatusBadge>
                    ) : null}
                  </p>
                  <p className="font-mono text-xs">ID: {v.videoId}</p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    {v.embeddable ? (
                      <PixelButton
                        size="sm"
                        variant="secondary"
                        onClick={() => setPreview(preview === v.videoId ? null : v.videoId)}
                      >
                        {preview === v.videoId ? 'Fechar player' : 'Pré-visualizar'}
                      </PixelButton>
                    ) : null}
                    <a
                      className="inline-flex items-center gap-1 text-sm font-semibold text-blue-dark underline"
                      href={v.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <PixelIcon name="arrowright" size={16} /> Abrir no YouTube
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </ParchmentCard>
  );
}

/** Laboratório de APIs: testes reais da Gemini e do YouTube, com registro de uso no servidor. */
export function ApiLab() {
  return (
    <div className="flex flex-col gap-4">
      <GeminiLab />
      <YouTubeLab />
    </div>
  );
}
