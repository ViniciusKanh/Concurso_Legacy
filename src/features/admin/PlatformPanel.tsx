import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminPlatformDto } from '@shared/api';
import { api, errorMessage, fieldErrors } from '@/lib/api';
import { ParchmentCard } from '@/components/ui/Panel';
import { ErrorState, LoadingState, useToast } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import { Checkbox, FormField, Input, Select } from '@/components/ui/Form';
import { StatusBadge } from '@/components/ui/Game';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { SecretEditor, type SystemConfig } from './ConfigPanel';

type S = Record<string, string>;
const fmt = (n: number) => n.toLocaleString('pt-BR');

function Kpi({
  label,
  value,
  sub,
  tone = 'gold',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: string;
}) {
  return (
    <li className="flex flex-col border-2 border-parchment-3 bg-[#fbf3de] p-2">
      <span className="text-xs font-semibold text-ink-soft">{label}</span>
      <span className={cn('font-display text-2xl font-bold', tone === 'ruby' && 'text-ruby-dark')}>
        {value}
      </span>
      {sub ? <span className="text-xs text-ink-soft">{sub}</span> : null}
    </li>
  );
}

function UsageCard({ d }: { d: AdminPlatformDto }) {
  const u = d.usage;
  const max = Math.max(1, ...u.last14Days.map((x) => x.calls));
  const pctGlobal = u.limits.global ? Math.min(1, u.today.gemini / u.limits.global) : 0;
  return (
    <ParchmentCard title="Uso da IA hoje" icon="chart" ribbon="violet">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi
          label="Chamadas à Gemini"
          value={fmt(u.today.gemini)}
          sub={u.limits.global ? `de ${fmt(u.limits.global)} (teto global)` : 'sem teto global'}
        />
        <Kpi
          label="Com erro"
          value={fmt(u.today.geminiErrors)}
          tone={u.today.geminiErrors ? 'ruby' : 'gold'}
        />
        <Kpi
          label="Estudantes usando IA"
          value={fmt(u.today.users)}
          sub={u.limits.perUser ? `teto ${u.limits.perUser}/pessoa` : 'sem teto por pessoa'}
        />
        <Kpi
          label="Buscas YouTube (chave da plataforma)"
          value={fmt(u.today.youtubePlatform)}
          sub={u.limits.youtube ? `de ${u.limits.youtube}` : 'sem teto'}
        />
      </ul>
      {u.limits.global ? (
        <div className="mt-2">
          <div
            className="pixel-bar"
            role="img"
            aria-label={`${Math.round(pctGlobal * 100)}% do teto diário usado`}
          >
            <span
              className={pctGlobal > 0.85 ? 'bg-ruby' : 'bg-emerald'}
              style={{ width: `${pctGlobal * 100}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-ink-soft">
            Renova à meia-noite (horário de Brasília). Ao atingir, os estudantes veem uma mensagem explicando
            quando volta.
          </p>
        </div>
      ) : null}
      <h3 className="mt-3 font-display font-bold">Últimos 14 dias</h3>
      <ol className="mt-1 flex h-28 items-end gap-1" aria-label="Chamadas por dia">
        {u.last14Days.map((x) => (
          <li
            key={x.date}
            className="flex flex-1 flex-col items-center gap-0.5"
            title={`${x.date.split('-').reverse().join('/')}: ${x.calls} chamadas, ${x.errors} com erro`}
          >
            <span
              className="relative w-full border-2 border-outline bg-violet"
              style={{ height: `${Math.max(4, (x.calls / max) * 90)}px` }}
            >
              {x.errors ? (
                <span
                  className="absolute inset-x-0 bottom-0 bg-ruby"
                  style={{ height: `${(x.errors / Math.max(1, x.calls)) * 100}%` }}
                />
              ) : null}
            </span>
            <span className="text-[0.6rem]">{x.date.slice(8)}</span>
          </li>
        ))}
      </ol>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div>
          <h3 className="font-display font-bold">Por operação (hoje)</h3>
          {u.byOperation.length ? (
            <table className="mt-1 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-soft">
                  <th className="py-1">Operação</th>
                  <th>Chamadas</th>
                  <th>Erros</th>
                  <th>Tokens (ent./saída)</th>
                </tr>
              </thead>
              <tbody>
                {u.byOperation.map((o) => (
                  <tr key={o.operation} className="border-t border-parchment-3">
                    <td className="py-1 font-mono text-xs">{o.operation}</td>
                    <td>{fmt(o.calls)}</td>
                    <td className={o.errors ? 'font-bold text-ruby-dark' : ''}>{fmt(o.errors)}</td>
                    <td className="text-xs">
                      {fmt(o.inputTokens)} / {fmt(o.outputTokens)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-ink-soft">Nenhuma chamada hoje.</p>
          )}
        </div>
        <div>
          <h3 className="font-display font-bold">Quem mais usou (hoje)</h3>
          {u.topUsers.length ? (
            <ol className="mt-1 flex flex-col gap-1 text-sm">
              {u.topUsers.map((t) => (
                <li key={t.email} className="flex justify-between border-b border-parchment-3">
                  <span className="truncate">{t.email}</span> <strong>{fmt(t.calls)}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-soft">Ninguém usou a IA hoje.</p>
          )}
        </div>
      </div>
    </ParchmentCard>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: 'wizard' | 'warning' | 'bell' | 'scales' | 'hourglass' | 'shield';
  children: ReactNode;
}) {
  return (
    <section className="border-2 border-parchment-3 bg-[#fbf3de] p-3">
      <h3 className="mb-2 flex items-center gap-2 font-display text-lg font-bold">
        <PixelIcon name={icon} size={24} /> {title}
      </h3>
      {children}
    </section>
  );
}

/** Formulário único das configurações (estado inicial vindo do servidor; o componente é recriado após salvar). */
function SettingsForm({ d, config }: { d: AdminPlatformDto; config: SystemConfig | undefined }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [s, setS] = useState<S>(d.settings);
  const set = (k: string, v: string) => setS((x) => ({ ...x, [k]: v }));
  const changed = Object.keys(s).filter((k) => s[k] !== d.settings[k]);
  const save = useMutation({
    mutationFn: () =>
      api<AdminPlatformDto>('/api/admin/platform', {
        method: 'PUT',
        body: Object.fromEntries(changed.map((k) => [k, s[k]])),
      }),
    onSuccess: (r) => {
      qc.setQueryData(['admin', 'platform'], r);
      void qc.invalidateQueries({ queryKey: ['public-info'] });
      toast.push('success', 'Configurações salvas.');
    },
  });
  const emailTest = useMutation({
    mutationFn: () => api<{ to: string }>('/api/admin/email/test', { method: 'POST' }),
    onSuccess: (r) => toast.push('success', `E-mail de teste enviado para ${r.to}.`),
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const cleanup = useMutation({
    mutationFn: () => api<Record<string, number | string>>('/api/admin/cleanup', { method: 'POST' }),
    onSuccess: (r) =>
      toast.push(
        'success',
        `Limpeza feita: ${r.editalPdfsPurged} PDF(s) de edital, ${r.abandonedUploads} envio(s) abandonado(s), ${r.sessions} sessão(ões) expirada(s).`,
      ),
    onError: (e) => toast.push('error', errorMessage(e)),
  });
  const err = fieldErrors(save.error);
  const secret = (n: string) => config?.secrets.find((x) => x.name === n);
  const field = (
    k: string,
    label: string,
    opts: { hint?: string; type?: string; placeholder?: string; inputMode?: 'numeric' } = {},
  ) => (
    <FormField label={label} hint={opts.hint} error={err[k]}>
      {({ id, describedBy, invalid }) => (
        <Input
          id={id}
          type={opts.type ?? 'text'}
          inputMode={opts.inputMode}
          placeholder={opts.placeholder}
          value={s[k] ?? ''}
          onChange={(e) => set(k, e.target.value)}
          aria-describedby={describedBy}
          invalid={invalid}
        />
      )}
    </FormField>
  );
  const docDigits = (s['legal.controllerDocument'] ?? '').replace(/\D/g, '');
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <Section title="Inteligência artificial" icon="wizard">
        <Checkbox
          checked={s['ai.enabled'] === 'true'}
          onChange={(e) => set('ai.enabled', e.target.checked ? 'true' : 'false')}
          label="IA ativa para os estudantes (desligue em emergências: aulas e questões já criadas continuam disponíveis)"
        />
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          {field('ai.globalDailyLimit', 'Teto diário global (chamadas)', {
            hint: '0 = sem teto',
            inputMode: 'numeric',
          })}
          {field('ai.userDailyLimit', 'Teto diário por estudante', {
            hint: '0 = sem teto (admins não têm teto)',
            inputMode: 'numeric',
          })}
          {field('ai.youtubeDailyLimit', 'Buscas YouTube/dia (chave da plataforma)', {
            hint: 'Cada busca gasta ~100 de 10.000 unidades',
            inputMode: 'numeric',
          })}
        </div>
        <p className="mt-1 text-xs text-ink-soft">
          Cada estudante usa a própria chave Gemini; os tetos protegem a estabilidade do servidor e do banco.
        </p>
      </Section>

      <Section title="Manutenção e comunicado" icon="warning">
        <Checkbox
          checked={s['site.maintenance'] === 'true'}
          onChange={(e) => set('site.maintenance', e.target.checked ? 'true' : 'false')}
          label="Modo manutenção (só administradores acessam; a página de status continua aberta)"
        />
        <div className="mt-2 grid gap-2 md:grid-cols-2">
          {field('site.maintenanceMessage', 'Mensagem de manutenção', {
            placeholder: 'Ex.: Voltamos às 22h.',
          })}
          {field('site.announcement', 'Comunicado no topo (todos veem)', {
            placeholder: 'Deixe vazio para não exibir',
          })}
        </div>
      </Section>

      <Section title="E-mail (Gmail): verificação e redefinição de senha" icon="bell">
        <ol className="mb-2 list-decimal pl-5 text-sm text-ink-soft">
          <li>Ative a verificação em duas etapas na sua Conta Google.</li>
          <li>
            Crie uma senha de app em{' '}
            <a
              className="font-semibold underline"
              href="https://myaccount.google.com/apppasswords"
              target="_blank"
              rel="noopener noreferrer"
            >
              myaccount.google.com/apppasswords
            </a>{' '}
            (nome sugerido: “Concurso Legacy”).
          </li>
          <li>Informe o endereço Gmail abaixo, salve e cole a senha de app (16 letras) no campo seguinte.</li>
        </ol>
        <div className="grid gap-2 md:grid-cols-2">
          {field('email.gmailUser', 'Endereço Gmail remetente', {
            type: 'email',
            placeholder: 'seuemail@gmail.com',
          })}
          {field('email.fromName', 'Nome do remetente')}
        </div>
        {secret('GMAIL_APP_PASSWORD') ? <SecretEditor status={secret('GMAIL_APP_PASSWORD')!} /> : null}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          {d.emailConfigured ? (
            <StatusBadge tone="success">Envio configurado</StatusBadge>
          ) : (
            <StatusBadge tone="warning">Envio não configurado</StatusBadge>
          )}
          <PixelButton
            type="button"
            size="sm"
            variant="secondary"
            icon="bell"
            disabled={!d.emailConfigured}
            loading={emailTest.isPending}
            onClick={() => emailTest.mutate()}
          >
            Enviar e-mail de teste para mim
          </PixelButton>
        </p>
        <p className="mt-1 text-xs text-ink-soft">
          Com o envio configurado, a confirmação de e-mail passa a ser exigida para usar a IA. O Gmail envia
          até ~500 mensagens por dia.
        </p>
      </Section>

      <Section title="Controlador dos dados (LGPD)" icon="scales">
        <p className="mb-2 text-sm text-ink-soft">
          Aparece na Política de Privacidade. Fica guardado no banco — nunca no código. Por segurança, o
          documento é exibido mascarado por padrão.
        </p>
        <div className="grid gap-2 md:grid-cols-2">
          {field('legal.controllerName', 'Nome do controlador')}
          {field('legal.controllerDocument', 'CPF ou CNPJ (só números)', { inputMode: 'numeric' })}
          <FormField label="Exibição do documento na política">
            {({ id }) => (
              <Select
                id={id}
                value={s['legal.showDocument']}
                onChange={(e) => set('legal.showDocument', e.target.value)}
              >
                <option value="masked">Mascarado (recomendado)</option>
                <option value="full">Completo</option>
                <option value="none">Não exibir</option>
              </Select>
            )}
          </FormField>
          {field('legal.contactEmail', 'E-mail de contato e privacidade', {
            type: 'email',
            hint: 'Também recebe os alertas de erro.',
          })}
          {field('legal.city', 'Cidade/UF (opcional)', { placeholder: 'São Paulo/SP' })}
        </div>
        {docDigits.length === 11 || docDigits.length === 14 ? (
          <p className="mt-1 text-xs text-ink-soft">
            Prévia mascarada: {docDigits.length === 11 ? 'CPF' : 'CNPJ'} {docDigits.slice(0, 3)}•••…
            {docDigits.slice(-2)}
          </p>
        ) : null}
      </Section>

      <Section title="Retenção de dados" icon="hourglass">
        <div className="grid items-end gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
          {field('retention.editalPdfDays', 'Apagar PDFs de editais após (dias)', {
            inputMode: 'numeric',
            hint: 'Mínimo 7. Os dados aprovados continuam.',
          })}
          <PixelButton
            type="button"
            variant="secondary"
            icon="cycle"
            loading={cleanup.isPending}
            onClick={() => cleanup.mutate()}
          >
            Executar limpeza agora
          </PixelButton>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
          Rotina automática diária (Vercel Cron):{' '}
          {d.cronSecretSet ? (
            <StatusBadge tone="success">CRON_SECRET definido</StatusBadge>
          ) : (
            <StatusBadge tone="warning">Defina CRON_SECRET na Vercel</StatusBadge>
          )}
        </p>
      </Section>

      <Section title="Anti-robô no cadastro (Cloudflare Turnstile, opcional)" icon="shield">
        <p className="mb-2 text-sm text-ink-soft">
          Crie um widget gratuito em{' '}
          <a
            className="font-semibold underline"
            href="https://dash.cloudflare.com/?to=/:account/turnstile"
            target="_blank"
            rel="noopener noreferrer"
          >
            dash.cloudflare.com › Turnstile
          </a>{' '}
          com o seu domínio. O CAPTCHA só aparece quando a chave do site e a chave secreta estiverem
          preenchidas.
        </p>
        {field('security.turnstileSiteKey', 'Chave do site (pública)', { placeholder: '0x4AAAA…' })}
        {secret('TURNSTILE_SECRET_KEY') ? <SecretEditor status={secret('TURNSTILE_SECRET_KEY')!} /> : null}
      </Section>

      <div className="sticky bottom-2 z-10 flex flex-wrap items-center gap-2 border-2 border-outline bg-night p-2 text-parchment">
        <span className="flex-1 text-sm">
          {changed.length ? `${changed.length} alteração(ões) não salva(s)` : 'Tudo salvo'}
        </span>
        {save.error && !Object.keys(err).length ? (
          <span className="text-sm text-ruby">{errorMessage(save.error)}</span>
        ) : null}
        <PixelButton type="submit" icon="check" loading={save.isPending} disabled={!changed.length}>
          Salvar configurações
        </PixelButton>
      </div>
    </form>
  );
}

/** Painel Admin › Plataforma: controle do uso da IA, manutenção, e-mail, LGPD, retenção e CAPTCHA. */
export function PlatformPanel() {
  const q = useQuery({
    queryKey: ['admin', 'platform'],
    queryFn: () => api<AdminPlatformDto>('/api/admin/platform'),
  });
  const config = useQuery({
    queryKey: ['admin', 'config'],
    queryFn: () => api<SystemConfig>('/api/admin/config'),
  });
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  return (
    <div className="flex flex-col gap-4">
      <UsageCard d={q.data} />
      <ParchmentCard title="Configurações da plataforma" icon="gear" ribbon="blue">
        <SettingsForm key={JSON.stringify(q.data.settings)} d={q.data} config={config.data} />
      </ParchmentCard>
    </div>
  );
}
