import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { ParchmentCard } from '@/components/ui/Panel';
import { ErrorState, LoadingState } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import { FormField, PasswordInput } from '@/components/ui/Form';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { useToast } from '@/components/ui/Feedback';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { GeminiModelPicker } from './GeminiModelPicker';

interface ConfigVar {
  name: string;
  secret: boolean;
  required: boolean;
  status: 'configured' | 'missing';
  value?: string;
  hint: string;
}
interface ConfigGroup {
  id: 'database' | 'security' | 'gemini' | 'youtube' | 'email';
  title: string;
  usedFrom: string;
  vars: ConfigVar[];
  testable: boolean;
  note?: string;
}
export interface SecretStatus {
  name: string;
  source: 'painel' | 'env' | null;
  last4: string | null;
  updatedAt: string | null;
  readable: boolean;
}
export interface SystemConfig {
  environment: string;
  databaseMode: 'local-libsql' | 'turso-remote';
  groups: ConfigGroup[];
  secrets: SecretStatus[];
  geminiModel: { model: string | null; source: 'painel' | 'env' | null };
  geminiKeyReady: boolean;
  geminiFallback: string | null;
}
interface TestResult {
  ok: boolean;
  message: string;
  latencyMs: number;
}

const ICON: Record<ConfigGroup['id'], IconName> = {
  database: 'chest',
  security: 'shield',
  gemini: 'wizard',
  youtube: 'scroll',
  email: 'bell',
};
const ENV_LABEL: Record<string, string> = {
  development: 'Desenvolvimento',
  preview: 'Preview',
  production: 'Produção',
  test: 'Teste',
};

function TestButton({ target }: { target: 'database' | 'gemini' | 'youtube' }) {
  const m = useMutation({
    mutationFn: () => api<TestResult>(`/api/admin/config/test/${target}`, { method: 'POST' }),
  });
  return (
    <div className="flex flex-col items-start gap-1">
      <PixelButton
        size="sm"
        variant={target === 'gemini' ? 'ai' : 'secondary'}
        icon="target"
        onClick={() => m.mutate()}
        loading={m.isPending}
      >
        Testar conexão
      </PixelButton>
      {m.data ? (
        <p
          role="status"
          className={`flex items-center gap-1 text-sm font-semibold ${m.data.ok ? 'text-emerald-dark' : 'text-ruby-dark'}`}
        >
          <PixelIcon name={m.data.ok ? 'check' : 'warning'} size={16} /> {m.data.message} ({m.data.latencyMs}{' '}
          ms)
        </p>
      ) : null}
      {m.error ? (
        <p role="alert" className="text-sm font-semibold text-ruby-dark">
          {errorMessage(m.error)}
        </p>
      ) : null}
    </div>
  );
}

/** Cadastro de chave somente escrita: o valor nunca volta do servidor. */
export function SecretEditor({ status, label }: { status: SecretStatus; label?: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [value, setValue] = useState('');
  const [confirm, setConfirm] = useState(false);
  const done = (msg: string) => {
    setValue('');
    setConfirm(false);
    qc.invalidateQueries({ queryKey: ['admin', 'config'] });
    qc.invalidateQueries({ queryKey: ['admin', 'platform'] });
    qc.invalidateQueries({ queryKey: ['public-info'] });
    toast.push('success', msg);
  };
  const save = useMutation({
    mutationFn: () =>
      api<SecretStatus>(`/api/admin/secrets/${status.name}`, { method: 'PUT', body: { value } }),
    onSuccess: () => done('Chave salva com criptografia.'),
  });
  const remove = useMutation({
    mutationFn: () => api<SecretStatus>(`/api/admin/secrets/${status.name}`, { method: 'DELETE' }),
    onSuccess: () => done('Chave removida do painel.'),
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  return (
    <div className="mt-2 flex flex-col gap-2 border-t-2 border-dashed border-parchment-3 pt-2">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        {status.source === 'painel' ? (
          <StatusBadge tone="success">Salva no painel ••••{status.last4}</StatusBadge>
        ) : status.source === 'env' ? (
          <StatusBadge tone="info">Vinda do .env ••••{status.last4}</StatusBadge>
        ) : (
          <StatusBadge tone="warning">Não configurada</StatusBadge>
        )}
        {status.updatedAt ? (
          <span className="text-ink-soft">
            atualizada em {new Date(status.updatedAt).toLocaleString('pt-BR')}
          </span>
        ) : null}
        {!status.readable ? <StatusBadge tone="danger">Valor salvo ilegível — recadastre</StatusBadge> : null}
      </p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <FormField
          label={`${status.source === 'painel' ? 'Substituir' : 'Cadastrar'} ${label ?? 'chave'}`}
          className="min-w-[260px] flex-1"
        >
          {({ id }) => (
            <PasswordInput
              id={id}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder="Cole a chave aqui"
            />
          )}
        </FormField>
        <PixelButton type="submit" icon="shield" loading={save.isPending} disabled={value.trim().length < 10}>
          Salvar
        </PixelButton>
        {status.source === 'painel' ? (
          <PixelButton variant="ghost" onClick={() => setConfirm(true)}>
            Remover
          </PixelButton>
        ) : null}
      </form>
      {save.error ? (
        <p role="alert" className="text-sm font-semibold text-ruby-dark">
          {errorMessage(save.error)}
        </p>
      ) : null}
      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title="Remover chave do painel?"
        confirmLabel="Remover"
        description={
          <p>A chave salva no painel será apagada. Se existir uma no .env/Vercel, ela passará a ser usada.</p>
        }
      />
    </div>
  );
}

/** Central de configuração: mostra o estado das variáveis (nunca os valores) e testa conexões. */
export function ConfigPanel() {
  const q = useQuery({
    queryKey: ['admin', 'config'],
    queryFn: () => api<SystemConfig>('/api/admin/config'),
  });
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  const local = q.data.environment === 'development' || q.data.environment === 'test';
  return (
    <div className="flex flex-col gap-4">
      <ParchmentCard title="Onde ficam as chaves" icon="info" ribbon="blue">
        <p>
          Ambiente atual:{' '}
          <StatusBadge tone="info">{ENV_LABEL[q.data.environment] ?? q.data.environment}</StatusBadge> ·
          Banco:{' '}
          <StatusBadge tone={q.data.databaseMode === 'turso-remote' ? 'success' : 'warning'}>
            {q.data.databaseMode === 'turso-remote' ? 'Turso remoto' : 'Local (libSQL)'}
          </StatusBadge>
        </p>
        <p className="mt-2 text-sm">
          As chaves do <strong>Gemini</strong> e do <strong>YouTube</strong> podem ser cadastradas aqui: ficam
          no banco com criptografia (AES-256-GCM), nunca voltam para o navegador (você vê só os 4 últimos
          caracteres) e têm prioridade sobre o .env. As credenciais do <strong>Turso</strong> e o{' '}
          <strong>segredo de sessão</strong> continuam no .env/Vercel, porque o servidor precisa deles antes
          de abrir o banco.
        </p>
        <ul className="mt-2 list-disc pl-5 text-sm">
          <li>
            <strong>No seu computador:</strong> rode{' '}
            <code className="bg-parchment-2 px-1">npm run setup</code> no terminal da pasta do projeto e
            reinicie o <code className="bg-parchment-2 px-1">npm run dev</code>.
          </li>
          <li>
            <strong>Na Vercel (preview/produção):</strong> Project › Settings › Environment Variables,
            escolhendo o ambiente de cada valor, e depois um novo deploy.
          </li>
        </ul>
        {!local ? null : (
          <p className="mt-2 text-xs text-ink-soft">
            Depois de informar o Turso, aplique as tabelas com npm run db:migrate.
          </p>
        )}
      </ParchmentCard>

      {q.data.groups.map((g) => (
        <ParchmentCard
          key={g.id}
          title={g.title}
          icon={ICON[g.id]}
          ribbon={g.id === 'gemini' ? 'violet' : 'emerald'}
          action={<StatusBadge tone="future">Uso: {g.usedFrom}</StatusBadge>}
        >
          <ul className="flex flex-col gap-2">
            {g.vars.map((v) => {
              const managed = q.data.secrets.find((x) => x.name === v.name);
              return (
                <li
                  key={v.name}
                  className="flex flex-col gap-1 border-2 border-parchment-3 bg-paper-soft p-2"
                >
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-mono font-bold">{v.name}</p>
                      <p className="text-sm text-ink-soft">{v.hint}</p>
                    </div>
                    {managed ? null : (
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {v.secret ? <StatusBadge tone="future">Segredo · só no .env</StatusBadge> : null}
                        {v.status === 'configured' ? (
                          <StatusBadge tone="success">
                            {v.value ? `Configurada: ${v.value}` : 'Configurada'}
                          </StatusBadge>
                        ) : v.required ? (
                          <StatusBadge tone="danger">Ausente — obrigatória</StatusBadge>
                        ) : (
                          <StatusBadge tone="warning">Não configurada</StatusBadge>
                        )}
                      </div>
                    )}
                  </div>
                  {managed ? <SecretEditor status={managed} /> : null}
                </li>
              );
            })}
          </ul>
          {g.note ? <p className="mt-2 text-sm text-ink-soft">{g.note}</p> : null}
          {g.id === 'gemini' ? (
            <div className="mt-3">
              <GeminiModelPicker
                active={q.data.geminiModel}
                fallback={q.data.geminiFallback}
                hasKey={q.data.geminiKeyReady}
              />
            </div>
          ) : g.testable ? (
            <div className="mt-3">
              <TestButton target={g.id as 'database' | 'gemini' | 'youtube'} />
            </div>
          ) : null}
        </ParchmentCard>
      ))}
    </div>
  );
}
