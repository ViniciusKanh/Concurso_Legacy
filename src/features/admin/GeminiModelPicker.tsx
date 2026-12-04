import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { PixelButton } from '@/components/ui/Button';
import { FormField, Select } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { useToast } from '@/components/ui/Feedback';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { GeminiRoles } from './GeminiRoles';

interface GeminiModel {
  id: string;
  displayName: string;
  inputTokenLimit: number | null;
  outputTokenLimit: number | null;
  thinking: boolean;
}
interface ActiveModel {
  model: string | null;
  source: 'painel' | 'env' | null;
}
interface TestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

/**
 * Escolha do modelo Gemini direto em Configurações: a lista vem da API com a chave cadastrada,
 * o modelo pode ser testado antes de ativado e o teste final usa uma geração real mínima.
 */
export function GeminiModelPicker({
  active,
  fallback,
  hasKey,
}: {
  active: ActiveModel;
  fallback: string | null;
  hasKey: boolean;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [selected, setSelected] = useState('');

  const list = useMutation({
    mutationFn: () =>
      api<{ models: GeminiModel[]; active: ActiveModel; recommended: string | null }>(
        '/api/admin/lab/gemini/models',
      ),
    onSuccess: (d) => setSelected((cur) => cur || d.active.model || d.recommended || d.models[0]?.id || ''),
  });
  const test = useMutation({
    mutationFn: (model: string | undefined) =>
      api<TestResult>('/api/admin/config/test/gemini', { method: 'POST', body: model ? { model } : {} }),
  });
  const choose = useMutation({
    mutationFn: (model: string) =>
      api<{ active: ActiveModel }>('/api/admin/settings/gemini-model', { method: 'PUT', body: { model } }),
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'config'] });
      void qc.invalidateQueries({ queryKey: ['oracle'] });
      toast.push('success', `Modelo ativo: ${d.active.model}. O Oráculo já usa este modelo.`);
      test.reset();
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const reserve = useMutation({
    mutationFn: (model: string | null) =>
      api<{ fallback: string | null }>('/api/admin/settings/gemini-fallback', {
        method: 'PUT',
        body: { model },
      }),
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'config'] });
      toast.push('success', d.fallback ? `Modelo reserva: ${d.fallback}.` : 'Modelo reserva removido.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const models = list.data?.models ?? [];
  const sel = models.find((m) => m.id === selected);

  return (
    <div className="flex flex-col gap-3 border-2 border-violet-dark/40 bg-[#f3ecff] p-3">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-display font-bold">Modelo ativo:</span>
        {active.model ? (
          <>
            <StatusBadge tone="ai">{active.model}</StatusBadge>
            <span className="text-sm text-ink-soft">
              {active.source === 'painel' ? 'escolhido no painel' : 'definido em GEMINI_MODEL'}
            </span>
          </>
        ) : (
          <StatusBadge tone="warning">nenhum — carregue a lista e escolha</StatusBadge>
        )}
      </p>
      <p className="-mt-2 flex flex-wrap items-center gap-2">
        <span className="font-display font-bold">Modelo reserva:</span>
        {fallback ? (
          <>
            <StatusBadge tone="info">{fallback}</StatusBadge>
            <PixelButton
              size="sm"
              variant="ghost"
              onClick={() => reserve.mutate(null)}
              loading={reserve.isPending}
            >
              Remover
            </PixelButton>
          </>
        ) : (
          <span className="text-sm text-ink-soft">
            nenhum (o Oráculo para se o modelo ativo estiver sobrecarregado)
          </span>
        )}
      </p>

      {!hasKey ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-ruby-dark">
          <PixelIcon name="warning" size={16} /> Cadastre a chave da Gemini acima para listar os modelos.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <PixelButton variant="ai" icon="scroll" onClick={() => list.mutate()} loading={list.isPending}>
              {list.data ? 'Recarregar modelos' : 'Carregar modelos da API'}
            </PixelButton>
            {models.length ? (
              <FormField label={`Modelos da sua conta (${models.length})`} className="min-w-[260px] flex-1">
                {({ id }) => (
                  <Select
                    id={id}
                    value={selected}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      test.reset();
                    }}
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName} — {m.id}
                        {m.id === active.model ? ' (ativo)' : ''}
                        {m.id === list.data?.recommended ? ' ★ recomendado' : ''}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            ) : null}
          </div>
          {list.error ? (
            <p role="alert" className="text-sm font-semibold text-ruby-dark">
              {errorMessage(list.error)}
            </p>
          ) : null}
          {list.data && models.length === 0 ? (
            <p className="text-sm">A chave não tem nenhum modelo com geração de conteúdo disponível.</p>
          ) : null}
          {sel ? (
            <p className="text-xs text-ink-soft">
              Entrada até {sel.inputTokenLimit?.toLocaleString('pt-BR') ?? '—'} tokens · saída até{' '}
              {sel.outputTokenLimit?.toLocaleString('pt-BR') ?? '—'} tokens
              {sel.thinking ? ' · com raciocínio (thinking)' : ''}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {sel ? (
              <>
                <PixelButton
                  variant="secondary"
                  icon="target"
                  onClick={() => test.mutate(sel.id)}
                  loading={test.isPending}
                >
                  Testar este modelo
                </PixelButton>
                <PixelButton
                  icon="check"
                  onClick={() => choose.mutate(sel.id)}
                  loading={choose.isPending}
                  disabled={sel.id === active.model}
                >
                  {sel.id === active.model ? 'Já é o ativo' : 'Usar este modelo'}
                </PixelButton>
                <PixelButton
                  variant="ghost"
                  icon="shield"
                  onClick={() => reserve.mutate(sel.id)}
                  loading={reserve.isPending}
                  disabled={sel.id === fallback || sel.id === active.model}
                >
                  {sel.id === fallback ? 'Já é a reserva' : 'Usar como reserva'}
                </PixelButton>
              </>
            ) : (
              <PixelButton
                variant="secondary"
                icon="target"
                onClick={() => test.mutate(undefined)}
                loading={test.isPending}
              >
                Testar conexão
              </PixelButton>
            )}
          </div>
          {test.data ? (
            <p
              role="status"
              className={`flex items-start gap-1 text-sm font-semibold ${test.data.ok ? 'text-emerald-dark' : 'text-ruby-dark'}`}
            >
              <PixelIcon name={test.data.ok ? 'check' : 'warning'} size={16} /> {test.data.message} (
              {test.data.latencyMs} ms)
            </p>
          ) : null}
          {test.error ? (
            <p role="alert" className="text-sm font-semibold text-ruby-dark">
              {errorMessage(test.error)}
            </p>
          ) : null}
          <GeminiRoles />
          <p className="text-xs text-ink-soft">
            A lista mostra só modelos de texto, com “Flash-Lite” e “-latest” primeiro (mais folga de
            capacidade). Quando o Google responde “high demand” (503), o app tenta de novo e depois usa o
            modelo reserva. Se um teste falhar, a mensagem traz o motivo enviado pelo Google. “Testar” faz uma
            geração mínima real (poucos tokens) com o modelo selecionado. A escolha vale para o ambiente
            atual: em produção, repita pelo painel de produção.
          </p>
        </>
      )}
    </div>
  );
}
