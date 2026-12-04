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
import { Turnstile } from '@/components/ui/Turnstile';
import { useSession } from '@/lib/session';
import { displayDocument } from '@shared/domain/legal';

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
    <li className="flex flex-col border-2 border-parchment-3 bg-paper-soft p-2">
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
  dirty,
  children,
}: {
  title: string;
  icon: 'wizard' | 'warning' | 'bell' | 'scales' | 'hourglass' | 'shield';
  dirty?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn('border-2 bg-paper-soft p-3', dirty ? 'border-gold-dark' : 'border-parchment-3')}>
      <h3 className="mb-2 flex flex-wrap items-center gap-2 font-display text-lg font-bold">
        <PixelIcon name={icon} size={24} /> {title}
        {dirty ? <StatusBadge tone="warning">Alterações não salvas</StatusBadge> : null}
      </h3>
      {children}
    </section>
  );
}

interface TestStatus {
  ok: boolean;
  at: string;
  message: string;
  detail?: string;
}
const parseStatus = (raw: string | undefined): TestStatus | null => {
  try {
    return raw ? (JSON.parse(raw) as TestStatus) : null;
  } catch {
    return null;
  }
};

/** Resultado de um teste (o último fica salvo no banco e reaparece ao abrir o painel). */
function TestResult({ st, label }: { st: TestStatus | null; label: string }) {
  if (!st) return <p className="text-sm text-ink-soft">{label}: ainda não testado.</p>;
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2 border-2 p-2 text-sm',
        st.ok ? 'border-emerald-dark bg-[#dff3e5]' : 'border-ruby-dark bg-[#fbe1de]',
      )}
    >
      <PixelIcon name={st.ok ? 'check' : 'warning'} size={20} className="mt-0.5 shrink-0" />
      <span>
        <strong>
          {label}: {st.ok ? 'funcionando' : 'falhou'}
        </strong>{' '}
        <span className="text-ink-soft">({new Date(st.at).toLocaleString('pt-BR')})</span>
        <br />
        {st.message}
        {st.detail ? <span className="block text-xs text-ink-soft">{st.detail}</span> : null}
      </span>
    </div>
  );
}

const host = () => (typeof location !== 'undefined' ? location.hostname : 'seu domínio');
const TURNSTILE_ERRORS: Record<string, () => string> = {
  '110200': () =>
    `Domínio não autorizado: na Cloudflare, abra o widget › Hostname Management e adicione "${host()}".`,
  '110100': () => 'Chave do site inválida: copie de novo a "Site Key" do widget.',
  '110110': () => 'Chave do site inválida: copie de novo a "Site Key" do widget.',
  '400020': () => 'Chave do site inválida: copie de novo a "Site Key" do widget.',
  '200500': () =>
    'O navegador bloqueou o desafio (extensão de bloqueio ou rede). Tente em outra aba ou navegador.',
  script: () => 'Não foi possível carregar o script da Cloudflare (bloqueador de anúncios ou rede).',
};

/** Renderiza o widget com a chave do site e valida o token no servidor com a chave secreta. */
function CaptchaTester({ siteKey, onResult }: { siteKey: string; onResult: (st: TestStatus) => void }) {
  const [widgetError, setWidgetError] = useState<string | null>(null);
  const test = useMutation({
    mutationFn: (token: string) => api<TestStatus>('/api/admin/captcha/test', { body: { token } }),
    onSuccess: onResult,
  });
  return (
    <div className="mt-2 border-2 border-dashed border-violet-dark bg-[#f2ecfd] p-2">
      <p className="mb-1 text-sm">
        Resolva o desafio abaixo; o resultado é conferido na Cloudflare com a sua chave secreta.
      </p>
      <Turnstile
        siteKey={siteKey}
        onToken={(t) => {
          if (t) {
            setWidgetError(null);
            test.mutate(t);
          }
        }}
        onError={(code) =>
          setWidgetError(
            TURNSTILE_ERRORS[code]?.() ??
              `O widget da Cloudflare devolveu o erro ${code}. Confira a chave do site e os domínios autorizados.`,
          )
        }
      />
      {test.isPending ? <p className="text-sm font-semibold">Validando na Cloudflare…</p> : null}
      {widgetError ? (
        <p role="alert" className="text-sm font-semibold text-ruby-dark">
          {widgetError}
        </p>
      ) : null}
      {test.error ? <p className="text-sm font-semibold text-ruby-dark">{errorMessage(test.error)}</p> : null}
    </div>
  );
}

/** Prévia do item "Quem é o controlador" da Política de Privacidade, com os valores do formulário. */
function ControllerPreview({ s }: { s: S }) {
  const doc = displayDocument(
    (s['legal.controllerDocument'] ?? '').replace(/\D/g, ''),
    s['legal.showDocument'] ?? 'masked',
  );
  const name = (s['legal.controllerName'] ?? '').trim();
  const contact = (s['legal.contactEmail'] ?? '').trim();
  const city = (s['legal.city'] ?? '').trim();
  return (
    <div className="mt-2 border-2 border-gold-dark bg-paper-soft p-3 text-sm">
      <p className="mb-1 font-display text-xs font-bold text-ink-soft">
        PRÉVIA — como aparece em /privacidade
      </p>
      <p className="font-display text-base font-bold">1. Quem é o controlador</p>
      {name ? (
        <p className="text-ink-soft">
          <strong className="text-ink">{name}</strong>
          {doc ? `, ${doc}` : ''}
          {city ? `, ${city}` : ''} — pessoa responsável pelo Concurso Legacy e pelas decisões sobre o
          tratamento dos seus dados (controlador, art. 5º, VI, da LGPD).
          {contact ? (
            <>
              {' '}
              Canal do titular e de privacidade (art. 41 da LGPD):{' '}
              <span className="font-semibold underline">{contact}</span>.
            </>
          ) : null}
        </p>
      ) : (
        <p className="text-ruby-dark">
          Sem o nome do controlador, a política mostra um aviso de “dados ainda não publicados”.
        </p>
      )}
    </div>
  );
}

/** Formulário único das configurações (estado inicial vindo do servidor; o componente é recriado após salvar). */
function SettingsForm({
  d,
  config,
  adminEmail,
}: {
  d: AdminPlatformDto;
  config: SystemConfig | undefined;
  adminEmail: string;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const [s, setS] = useState<S>(d.settings);
  const set = (k: string, v: string) => setS((x) => ({ ...x, [k]: v }));
  // status.* são resultados de testes gravados pelo servidor (não fazem parte do formulário).
  const changed = Object.keys(s).filter((k) => !k.startsWith('status.') && s[k] !== d.settings[k]);
  const save = useMutation({
    mutationFn: () =>
      api<AdminPlatformDto>('/api/admin/platform', {
        method: 'PUT',
        body: Object.fromEntries(changed.map((k) => [k, s[k]])),
      }),
    onSuccess: (r) => {
      qc.setQueryData(['admin', 'platform'], r);
      // o servidor normaliza valores (ex.: CPF só com dígitos): o formulário passa a refletir o que foi salvo
      setS({ ...r.settings });
      void qc.invalidateQueries({ queryKey: ['public-info'] });
      toast.push('success', 'Configurações salvas.');
    },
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
  const dirty = (prefix: string) => changed.some((k) => k.startsWith(prefix));
  // Testes salvam antes as alterações pendentes (o servidor testa o que está no banco).
  const saveFirst = async () => {
    if (changed.length) await save.mutateAsync();
  };
  const [testTo, setTestTo] = useState(adminEmail);
  const [emailSt, setEmailSt] = useState<TestStatus | null>(parseStatus(d.settings['status.emailTest']));
  const [captchaSt, setCaptchaSt] = useState<TestStatus | null>(
    parseStatus(d.settings['status.captchaTest']),
  );
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const emailRun = useMutation({
    mutationFn: async () => {
      await saveFirst();
      return api<TestStatus>('/api/admin/email/test', { body: testTo.trim() ? { to: testTo.trim() } : {} });
    },
    onSuccess: (r) => {
      setEmailSt(r);
      void qc.invalidateQueries({ queryKey: ['admin', 'platform'] });
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });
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
    // div (não form): as chaves secretas têm formulários próprios, e formulários aninhados são inválidos.
    <div className="flex flex-col gap-3">
      <Section title="Inteligência artificial" icon="wizard" dirty={dirty('ai.')}>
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

      <Section title="Manutenção e comunicado" icon="warning" dirty={dirty('site.')}>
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

      <Section title="E-mail (Gmail): verificação e redefinição de senha" icon="bell" dirty={dirty('email.')}>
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
        {secret('GMAIL_APP_PASSWORD') ? (
          <SecretEditor status={secret('GMAIL_APP_PASSWORD')!} label="senha de app do Gmail" />
        ) : null}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          {d.emailConfigured ? (
            <StatusBadge tone="success">Gmail e senha de app salvos</StatusBadge>
          ) : (
            <StatusBadge tone="warning">
              {!d.settings['email.gmailUser'] && !d.gmailPasswordSet
                ? 'Faltam o endereço e a senha de app'
                : !d.settings['email.gmailUser']
                  ? 'Falta salvar o endereço Gmail'
                  : 'Falta a senha de app'}
            </StatusBadge>
          )}
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <FormField label="Enviar e-mail de teste para" className="min-w-[240px] flex-1">
            {({ id }) => (
              <Input id={id} type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
            )}
          </FormField>
          <PixelButton
            type="button"
            variant="secondary"
            icon="bell"
            loading={emailRun.isPending}
            onClick={() => emailRun.mutate()}
          >
            {changed.length ? 'Salvar e enviar teste' : 'Enviar teste'}
          </PixelButton>
        </div>
        <div className="mt-2">
          <TestResult st={emailSt} label="Último teste de e-mail" />
        </div>
        <p className="mt-1 text-xs text-ink-soft">
          Com o envio configurado, a confirmação de e-mail passa a ser exigida para usar a IA. O Gmail envia
          até ~500 mensagens por dia.
        </p>
      </Section>

      <Section title="Controlador dos dados (LGPD)" icon="scales" dirty={dirty('legal.')}>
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
        {docDigits && docDigits.length !== 11 && docDigits.length !== 14 ? (
          <p className="mt-1 text-xs font-semibold text-ruby-dark">
            O documento precisa ter 11 (CPF) ou 14 (CNPJ) dígitos.
          </p>
        ) : null}
        <ControllerPreview s={s} />
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          {dirty('legal.') ? (
            <span className="font-semibold text-ruby-dark">
              A prévia mostra o que ainda não foi salvo — clique em “Salvar configurações” para publicar.
            </span>
          ) : d.settings['legal.controllerName'] ? (
            <StatusBadge tone="success">Publicado na política</StatusBadge>
          ) : null}
          <a
            href="/privacidade"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold underline"
          >
            Abrir a Política de Privacidade publicada ↗
          </a>
        </p>
      </Section>

      <Section title="Retenção de dados" icon="hourglass" dirty={dirty('retention.')}>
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

      <Section
        title="Anti-robô no cadastro (Cloudflare Turnstile, opcional)"
        icon="shield"
        dirty={dirty('security.')}
      >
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
        {secret('TURNSTILE_SECRET_KEY') ? (
          <SecretEditor status={secret('TURNSTILE_SECRET_KEY')!} label="chave secreta (Secret Key)" />
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PixelButton
            type="button"
            variant="secondary"
            icon="shield"
            disabled={!(s['security.turnstileSiteKey'] ?? '').trim()}
            loading={save.isPending}
            onClick={async () => {
              await saveFirst();
              setCaptchaOpen(true);
            }}
          >
            {dirty('security.') ? 'Salvar e testar anti-robô' : 'Testar anti-robô'}
          </PixelButton>
          {!d.turnstileSecretSet ? (
            <span className="text-xs text-ruby-dark">
              Cadastre também a chave secreta para o teste passar.
            </span>
          ) : null}
        </div>
        {captchaOpen && d.settings['security.turnstileSiteKey'] ? (
          <CaptchaTester
            key={d.settings['security.turnstileSiteKey']}
            siteKey={d.settings['security.turnstileSiteKey']}
            onResult={setCaptchaSt}
          />
        ) : null}
        <div className="mt-2">
          <TestResult st={captchaSt} label="Último teste do anti-robô" />
        </div>
      </Section>

      <div className="sticky bottom-2 z-10 flex flex-wrap items-center gap-2 border-2 border-outline bg-night p-2 text-parchment">
        <span className="flex-1 text-sm">
          {changed.length ? `${changed.length} alteração(ões) não salva(s)` : 'Tudo salvo'}
        </span>
        {save.error && !Object.keys(err).length ? (
          <span className="text-sm text-ruby">{errorMessage(save.error)}</span>
        ) : null}
        <PixelButton
          type="button"
          icon="check"
          loading={save.isPending}
          disabled={!changed.length}
          onClick={() => save.mutate()}
        >
          Salvar configurações
        </PixelButton>
      </div>
    </div>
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
  const session = useSession();
  if (q.isLoading) return <LoadingState />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => q.refetch()} />;
  return (
    <div className="flex flex-col gap-4">
      <UsageCard d={q.data} />
      <ParchmentCard title="Configurações da plataforma" icon="gear" ribbon="blue">
        <SettingsForm
          key="plataforma"
          d={q.data}
          config={config.data}
          adminEmail={session.data?.user?.email ?? ''}
        />
      </ParchmentCard>
    </div>
  );
}
