import { useMutation, useQuery } from '@tanstack/react-query';
import { api, errorMessage } from '@/lib/api';
import { ParchmentCard } from '@/components/ui/Panel';
import { ErrorState, LoadingState } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';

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
interface SystemConfig {
  environment: string;
  databaseMode: 'local-libsql' | 'turso-remote';
  groups: ConfigGroup[];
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

function TestButton({ target }: { target: 'database' | 'gemini' }) {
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
          Por segurança, as chaves{' '}
          <strong>não são digitadas nem guardadas pelo navegador ou pelo banco</strong>: ficam em variáveis de
          ambiente do servidor. Esta tela apenas confere se estão definidas e testa as conexões.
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
            {g.vars.map((v) => (
              <li
                key={v.name}
                className="flex flex-col gap-1 border-2 border-parchment-3 bg-[#fbf3de] p-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-mono font-bold">{v.name}</p>
                  <p className="text-sm text-ink-soft">{v.hint}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {v.secret ? <StatusBadge tone="future">Segredo</StatusBadge> : null}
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
              </li>
            ))}
          </ul>
          {g.note ? <p className="mt-2 text-sm text-ink-soft">{g.note}</p> : null}
          {g.testable ? (
            <div className="mt-3">
              <TestButton target={g.id as 'database' | 'gemini'} />
            </div>
          ) : null}
        </ParchmentCard>
      ))}
    </div>
  );
}
