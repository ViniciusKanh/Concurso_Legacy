import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { PixelButton } from '@/components/ui/Button';
import { Select } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { useToast } from '@/components/ui/Feedback';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';

type Role = 'content' | 'tutor';
interface Model {
  id: string;
  displayName: string;
  power?: number;
  thinking: boolean;
  outputTokenLimit: number | null;
}
export interface ListResult {
  models: Model[];
  roles: Record<Role, string | null>;
  recommendedRoles: Record<Role, string | null>;
  active: { model: string | null };
}
interface AutoResult {
  chosen: string | null;
  tried: Array<{ model: string; ok: boolean; message: string; latencyMs: number }>;
  roles: Record<Role, string | null>;
}

const ROLES: Array<{ id: Role; title: string; icon: IconName; who: string; hint: string }> = [
  {
    id: 'content',
    title: 'Criação de conteúdo',
    icon: 'quill',
    who: 'Professor (aulas), Pedagogo (cursos), Examinador (questões), Escriba (editais), Analista (provas) e Explorador (bancas)',
    hint: 'Use o mais poderoso disponível: aulas mais completas e questões melhores. Gera mais lentamente e custa mais por token.',
  },
  {
    id: 'tutor',
    title: 'Tutoria (Oráculo)',
    icon: 'wizard',
    who: 'Oráculo — Professor IA, inclusive dentro das aulas',
    hint: 'Prefira um modelo rápido: respostas em segundos durante o estudo.',
  },
];

/**
 * Modelos por papel: cada papel tem seu modelo; sem escolha, usa o modelo ativo.
 * "Escolher o mais poderoso disponível" testa os candidatos de verdade (geração mínima) e grava o primeiro que responder.
 */
export interface GeminiRolesShared {
  data: ListResult | undefined;
  loading: boolean;
  load: () => void;
}

/** Escolha de modelo por papel. Com `shared`, usa a lista já carregada pelo Laboratório (um único botão de carga). */
export function GeminiRoles({ hasKey = true, shared }: { hasKey?: boolean; shared?: GeminiRolesShared }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [sel, setSel] = useState<Record<Role, string>>({ content: '', tutor: '' });
  const [log, setLog] = useState<AutoResult | null>(null);
  const list = useMutation({
    mutationFn: () => api<ListResult>('/api/admin/lab/gemini/models'),
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const [roles, setRoles] = useState<Record<Role, string | null> | null>(null);
  const data = shared ? shared.data : list.data;
  const loading = shared ? shared.loading : list.isPending;
  const load = shared ? shared.load : () => list.mutate();
  const current = roles ?? data?.roles ?? null;
  // seleção padrão: o modelo já gravado no papel, senão o recomendado
  const pick = (r: Role) => sel[r] || current?.[r] || data?.recommendedRoles[r] || '';
  const save = useMutation({
    mutationFn: (v: { role: Role; model: string | null }) =>
      api<{ roles: Record<Role, string | null> }>('/api/admin/settings/gemini-role', {
        method: 'PUT',
        body: v,
      }),
    onSuccess: (d, v) => {
      setRoles(d.roles);
      void qc.invalidateQueries({ queryKey: ['admin', 'config'] });
      toast.push(
        'success',
        v.model
          ? `Modelo de ${v.role === 'content' ? 'conteúdo' : 'tutoria'}: ${v.model}`
          : 'Papel volta a usar o modelo ativo.',
      );
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const auto = useMutation({
    mutationFn: (role: Role) => api<AutoResult>('/api/admin/lab/gemini/auto', { body: { role } }),
    onSuccess: (d) => {
      setLog(d);
      setRoles(d.roles);
      if (d.chosen) {
        toast.push('success', `Escolhido e testado: ${d.chosen}`);
        setSel((s) => ({ ...s }));
      } else toast.push('error', 'Nenhum candidato respondeu. Veja os motivos abaixo.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const models = data?.models ?? [];

  return (
    <section className="border-[3px] border-violet-dark bg-[#efe6ff] p-3" aria-labelledby="papeis-gemini">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 id="papeis-gemini" className="flex items-center gap-2 font-display text-lg font-bold">
          <PixelIcon name="crystal" size={24} /> Modelos por papel
        </h3>
        {hasKey && !shared ? (
          <PixelButton
            size="sm"
            variant="ai"
            icon="scroll"
            loading={loading}
            onClick={load}
            className="ml-auto"
          >
            {data ? 'Recarregar modelos' : 'Carregar modelos da conta'}
          </PixelButton>
        ) : null}
      </div>
      {!hasKey ? (
        <p className="text-sm font-semibold text-ruby-dark">
          Cadastre a chave da Gemini para escolher os modelos.
        </p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {ROLES.map((r) => {
            const cur = current?.[r.id] ?? null;
            const rec = data?.recommendedRoles[r.id] ?? null;
            return (
              <article key={r.id} className="flex flex-col gap-2 border-2 border-outline bg-parchment p-3">
                <p className="flex items-center gap-2 font-display text-lg font-bold">
                  <PixelIcon name={r.icon} size={26} /> {r.title}
                </p>
                <p className="text-xs text-ink-soft">Usado por: {r.who}.</p>
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  Atual:{' '}
                  {cur ? (
                    <StatusBadge tone="ai">{cur}</StatusBadge>
                  ) : (
                    <StatusBadge tone="future">
                      usa o modelo ativo{data?.active.model ? ` (${data.active.model})` : ''}
                    </StatusBadge>
                  )}
                </p>
                {models.length ? (
                  <>
                    <label className="text-sm font-semibold" htmlFor={`role-${r.id}`}>
                      Modelo (ordenado por capacidade)
                    </label>
                    <Select
                      id={`role-${r.id}`}
                      value={pick(r.id)}
                      onChange={(e) => setSel((s) => ({ ...s, [r.id]: e.target.value }))}
                    >
                      {[...models]
                        .sort((a, b) => (r.id === 'content' ? (b.power ?? 0) - (a.power ?? 0) : 0))
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName} — {m.id}
                            {m.id === rec ? (r.id === 'content' ? ' ★ mais poderoso' : ' ★ recomendado') : ''}
                            {m.thinking ? ' · raciocínio' : ''}
                          </option>
                        ))}
                    </Select>
                  </>
                ) : null}
                <p className="text-xs text-ink-soft">{r.hint}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  {models.length ? (
                    <PixelButton
                      size="sm"
                      icon="check"
                      loading={save.isPending && save.variables?.role === r.id}
                      disabled={!pick(r.id) || pick(r.id) === cur}
                      onClick={() => save.mutate({ role: r.id, model: pick(r.id) })}
                    >
                      Usar este
                    </PixelButton>
                  ) : null}
                  <PixelButton
                    size="sm"
                    variant="ai"
                    icon="star"
                    loading={auto.isPending && auto.variables === r.id}
                    onClick={() => auto.mutate(r.id)}
                  >
                    {r.id === 'content' ? 'Mais poderoso disponível' : 'Mais rápido disponível'}
                  </PixelButton>
                  {cur ? (
                    <PixelButton
                      size="sm"
                      variant="ghost"
                      onClick={() => save.mutate({ role: r.id, model: null })}
                    >
                      Usar o ativo
                    </PixelButton>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {log ? (
        <div className="mt-3 border-2 border-outline bg-parchment p-2 text-sm" role="status">
          <p className="font-display font-bold">
            Teste automático {log.chosen ? `→ ${log.chosen}` : '— nenhum disponível'}
          </p>
          <ol className="mt-1 space-y-0.5">
            {log.tried.map((t) => (
              <li key={t.model} className={cn('flex gap-2', t.ok ? 'text-emerald-dark' : 'text-ruby-dark')}>
                <PixelIcon name={t.ok ? 'check' : 'close'} size={16} className="mt-0.5 shrink-0" />
                <span>
                  <b>{t.model}</b> — {t.message} ({t.latencyMs} ms)
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      <p className="mt-2 text-xs text-ink-soft">
        Ordem de uso em cada papel: modelo do papel → modelo ativo → reserva. A ordem por capacidade é uma
        estimativa pela família e versão do modelo; o botão automático confirma a disponibilidade real com sua
        chave (cota, plano e permissões).
      </p>
    </section>
  );
}
