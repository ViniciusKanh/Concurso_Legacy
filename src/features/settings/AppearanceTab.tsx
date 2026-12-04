/**
 * Configurações › Aparência (D022): tema, contraste, densidade, tipografia, texturas e movimento.
 * - O rascunho é editado localmente; a miniatura ao lado mostra o resultado sem tocar no app.
 * - "Visualizar no app" aplica temporariamente em toda a interface (sem salvar); Cancelar ou sair da aba desfaz.
 * - "Aplicar" persiste na conta (PATCH /api/profile/appearance). Sucesso só é anunciado após a resposta do servidor;
 *   em erro, o rascunho é preservado e há opção de tentar novamente.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_APPEARANCE,
  THEME_LABEL,
  THEMES,
  type Appearance,
  type ThemeId,
} from '@shared/schemas/appearance';
import type { ProfileDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { keys } from '@/lib/session';
import { appearanceAttributes, endPreview, isPreviewActive, startPreview } from '@/lib/appearance';
import { cn } from '@/lib/cn';
import { useToast } from '@/components/ui/Feedback';
import { PixelButton } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Overlay';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { ChoiceGrid } from '@/features/profile/ChoiceGrid';

const THEME_TEXT: Record<ThemeId, string> = {
  'reino-legacy': 'RPG medieval em pixel art 16 bits: castelos, pergaminhos e molduras douradas.',
  investigacao:
    'Arquivo investigativo vintage: dossiês em papel envelhecido, latão, carimbos e tipografia datilografada.',
};

const equal = (a: Appearance, b: Appearance) => JSON.stringify(a) === JSON.stringify(b);

/** Miniatura isolada: aplica os atributos só neste contêiner (não altera o restante da aplicação). */
export function ThemeMiniature({ a, compact }: { a: Appearance; compact?: boolean }) {
  const attrs = appearanceAttributes(a);
  const data = Object.fromEntries(
    Object.entries(attrs).map(([k, v]) => [`data-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, v]),
  );
  const inv = a.theme === 'investigacao';
  return (
    <div
      {...data}
      aria-hidden="true"
      className="wall-bg overflow-hidden border-2 border-outline p-2 text-left"
    >
      <div className="frame frame-gold-night frame-sm text-parchment">
        <p className="truncate font-display text-sm font-bold text-gold">
          {inv ? 'Dossiê de estudos' : 'Central da Jornada'}
        </p>
        {!compact ? (
          <div className="mt-1 flex items-center gap-2">
            <span className="pixel-bar block h-2 flex-1">
              <span className="block h-full bg-emerald" style={{ width: '62%' }} />
            </span>
            <span className="font-mono-theme text-[10px] text-muted">62%</span>
          </div>
        ) : null}
      </div>
      <div className="frame frame-parchment frame-sm mt-2 text-ink">
        <p className="truncate font-display text-xs font-bold">
          {inv ? 'Caso nº 0042 · Aula' : 'Pergaminho da aula'}
        </p>
        <p className="truncate text-[11px] text-ink-soft">Texto de exemplo para leitura.</p>
        <span className="pixel-btn pixel-btn-primary mt-1 inline-block min-h-0! px-2! py-0.5! text-[10px]">
          Continuar
        </span>
      </div>
    </div>
  );
}

function YesNo({
  legend,
  value,
  onChange,
  yes,
  no,
}: {
  legend: string;
  value: boolean;
  onChange: (v: boolean) => void;
  yes: string;
  no: string;
}) {
  return (
    <ChoiceGrid
      legend={legend}
      options={{ on: yes, off: no }}
      value={[value ? 'on' : 'off']}
      onChange={(v) => onChange(v[0] === 'on')}
    />
  );
}

export function AppearanceTab({ p }: { p: ProfileDto }) {
  const qc = useQueryClient();
  const toast = useToast();
  const saved = p.preferences.appearance;
  const [draft, setDraft] = useState<Appearance>(saved);
  const [previewing, setPreviewing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);

  // Sair da aba (ou da página) com prévia aberta desfaz a prévia.
  useEffect(
    () => () => {
      if (isPreviewActive()) endPreview(savedRef.current);
    },
    [],
  );
  // Prévia acompanha o rascunho enquanto estiver ligada.
  useEffect(() => {
    if (previewing) startPreview(draft);
  }, [previewing, draft]);

  const m = useMutation({
    mutationFn: (a: Appearance) => api<ProfileDto>('/api/profile/appearance', { method: 'PATCH', body: a }),
    onSuccess: (d) => {
      if (isPreviewActive()) endPreview(d.preferences.appearance);
      setPreviewing(false);
      qc.setQueryData(keys.profile, d);
      setDraft(d.preferences.appearance);
      toast.push('success', 'Aparência aplicada e salva na sua conta.');
    },
  });

  const set = <K extends keyof Appearance>(k: K, v: Appearance[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const dirty = !equal(draft, saved);

  const cancel = () => {
    if (isPreviewActive()) endPreview(saved);
    setPreviewing(false);
    setDraft(saved);
    m.reset();
  };
  const togglePreview = () => {
    if (previewing) {
      endPreview(saved);
      setPreviewing(false);
    } else setPreviewing(true);
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 font-display text-lg font-bold text-ink">Tema visual</legend>
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Tema visual">
          {THEMES.map((t) => {
            const on = draft.theme === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                data-testid={`tema-${t}`}
                onClick={() => set('theme', t)}
                className={cn(
                  'flex flex-col gap-2 border-2 p-2 text-left text-ink',
                  on
                    ? 'border-ink bg-gold/40 shadow-[3px_3px_0_var(--color-outline)]'
                    : 'border-parchment-3 bg-paper-soft hover:border-ink-soft',
                )}
              >
                <ThemeMiniature a={{ ...draft, theme: t }} />
                <span className="flex items-center gap-2 font-display text-base font-bold">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-ink',
                      on && 'bg-emerald',
                    )}
                  >
                    {on ? <PixelIcon name="check" size={12} /> : null}
                  </span>
                  {THEME_LABEL[t]}
                  {t === saved.theme ? (
                    <span className="ml-auto text-xs font-semibold text-ink-soft">em uso</span>
                  ) : null}
                </span>
                <span className="text-sm text-ink-soft">{THEME_TEXT[t]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChoiceGrid
          legend="Contraste"
          options={{ standard: 'Padrão', high: 'Alto contraste' }}
          value={[draft.contrast]}
          onChange={(v) => set('contrast', v[0] ?? 'standard')}
        />
        <ChoiceGrid
          legend="Densidade"
          options={{ comfortable: 'Confortável', compact: 'Compacta' }}
          value={[draft.density]}
          onChange={(v) => set('density', v[0] ?? 'comfortable')}
        />
        <ChoiceGrid
          legend="Fonte dos títulos"
          options={{ thematic: 'Temática', readable: 'Legível (sem serifa)' }}
          value={[draft.fontMode]}
          onChange={(v) => set('fontMode', v[0] ?? 'thematic')}
        />
        <ChoiceGrid
          legend="Tamanho do texto"
          options={{ small: 'Pequeno', normal: 'Normal', large: 'Grande', extraLarge: 'Muito grande' }}
          value={[draft.fontScale]}
          onChange={(v) => set('fontScale', v[0] ?? 'normal')}
        />
        <YesNo
          legend="Texturas e ornamentos"
          value={draft.textures}
          onChange={(v) => set('textures', v)}
          yes="Ativadas"
          no="Desativadas (modo leitura)"
        />
        <YesNo
          legend="Animações"
          value={draft.animations}
          onChange={(v) => set('animations', v)}
          yes="Ativadas"
          no="Desativadas"
        />
        <YesNo
          legend="Movimento reduzido"
          value={draft.reducedMotion}
          onChange={(v) => set('reducedMotion', v)}
          yes="Reduzir movimento"
          no="Seguir o sistema"
        />
        <fieldset aria-describedby="som-indisponivel">
          <legend className="mb-2 font-display text-lg font-bold text-ink">Som ambiente</legend>
          <div className="flex flex-col gap-2 border-2 border-dashed border-parchment-3 bg-paper-soft p-3">
            <label className="flex min-h-[44px] items-center gap-2 font-semibold text-ink-soft">
              <input type="checkbox" checked={false} disabled className="h-5 w-5" />
              Ativar som ambiente
            </label>
            <label className="flex min-h-[44px] items-center gap-2 text-sm text-ink-soft">
              Volume
              <input type="range" min={0} max={100} value={draft.volume} disabled className="flex-1" />
            </label>
            <p id="som-indisponivel" className="text-sm text-ink-soft">
              Indisponível nesta versão: ainda não há trilhas com licença de uso. O som fica desligado.
            </p>
          </div>
        </fieldset>
      </div>
      {draft.contrast === 'high' && draft.textures ? (
        <p className="text-sm text-ink-soft">
          Com alto contraste, as texturas ficam ocultas para preservar a leitura.
        </p>
      ) : null}

      <section aria-label="Prévia do rascunho" className="flex flex-col gap-2">
        <h3 className="font-display text-lg font-bold text-ink">Prévia</h3>
        <div className="max-w-md">
          <ThemeMiniature a={draft} />
        </div>
        {previewing ? (
          <p className="text-sm font-semibold text-ink" role="status">
            Prévia ativa em toda a aplicação — ainda não salva. Aplique para manter ou cancele para desfazer.
          </p>
        ) : null}
      </section>

      {m.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 border-2 border-ruby-dark bg-[#fbe1de] p-3 text-ink"
        >
          <PixelIcon name="warning" size={20} />
          <span className="flex-1">
            Não foi possível salvar a aparência: {errorMessage(m.error)} Suas escolhas continuam aqui.
          </span>
          <PixelButton size="sm" variant="secondary" onClick={() => m.mutate(draft)} loading={m.isPending}>
            Tentar novamente
          </PixelButton>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <PixelButton variant="ghost" onClick={() => setConfirmReset(true)} disabled={m.isPending}>
          Restaurar padrão
        </PixelButton>
        <PixelButton variant="ghost" onClick={cancel} disabled={!dirty && !previewing}>
          Cancelar
        </PixelButton>
        <PixelButton
          variant="secondary"
          icon="eye"
          onClick={togglePreview}
          aria-pressed={previewing}
          disabled={!previewing && !dirty}
        >
          {previewing ? 'Encerrar prévia' : 'Visualizar no app'}
        </PixelButton>
        <PixelButton icon="check" onClick={() => m.mutate(draft)} loading={m.isPending} disabled={!dirty}>
          Aplicar
        </PixelButton>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Restaurar aparência padrão?"
        description="Tema Reino Legacy, contraste padrão, densidade confortável, texto normal, texturas e animações ativadas. A mudança é salva na sua conta."
        confirmLabel="Restaurar"
        variant="primary"
        loading={m.isPending}
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setDraft(DEFAULT_APPEARANCE);
          m.mutate(DEFAULT_APPEARANCE, { onSettled: () => setConfirmReset(false) });
        }}
      />
    </div>
  );
}
