import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ContestSummary } from '@shared/api';
import { contestCreateSchema, POSITION_LEVELS } from '@shared/schemas/contest';
import { api, ApiRequestError, fieldErrors } from '@/lib/api';
import { keys } from '@/lib/session';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { PageHeader } from '@/components/ui/Navigation';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { Checkbox, FormField, Input, Select } from '@/components/ui/Form';
import { FutureButton, PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Feedback';
import { OracleSprite } from '@/components/pixel/HeroSprite';

/** T17 — Cadastro manual de concurso e cargo. */
export function NewContestPage() {
  useDocumentTitle('Cadastrar concurso');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({
    agency: '',
    title: '',
    positionName: '',
    level: '',
    boardName: '',
    examDate: '',
    makePrimary: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors(({ [k]: _removed, ...rest }) => rest);
  };

  const m = useMutation({
    mutationFn: (body: unknown) => api<ContestSummary>('/api/contests', { body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.contests });
      qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.push('success', 'Concurso cadastrado no seu Atlas!');
      navigate('/app');
    },
    onError: (e) => setErrors(fieldErrors(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = {
      agency: form.agency,
      title: form.title.trim() || null,
      positionName: form.positionName,
      level: form.level || null,
      boardName: form.boardName.trim() || null,
      examDate: form.examDate || null,
      makePrimary: form.makePrimary,
    };
    const p = contestCreateSchema.safeParse(body);
    if (!p.success) {
      const f: Record<string, string> = {};
      p.error.issues.forEach((i) => (f[String(i.path[0])] ??= i.message));
      return setErrors(f);
    }
    setErrors({});
    m.mutate(body);
  };

  return (
    <>
      <PageHeader
        icon="flag"
        title="Cadastrar Concurso"
        subtitle="Defina o concurso e o cargo da sua campanha."
        breadcrumb={[
          { label: 'Central', to: '/app' },
          { label: 'Meus Concursos', to: '/app/concursos' },
          { label: 'Cadastrar' },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <ParchmentCard title="Detalhes do concurso" icon="temple">
          {m.error && !(m.error instanceof ApiRequestError && m.error.fields) ? (
            <p role="alert" className="mb-3 border-2 border-ruby-dark bg-[#fbe1de] p-2 font-semibold">
              {m.error instanceof ApiRequestError ? m.error.message : 'Não foi possível salvar.'}
            </p>
          ) : null}
          <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
            <FormField label="Órgão / Instituição" error={errors.agency} required className="sm:col-span-2">
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  value={form.agency}
                  onChange={(e) => set('agency', e.target.value)}
                  placeholder="Ex.: Tribunal Regional do Trabalho"
                  maxLength={160}
                  aria-describedby={describedBy}
                  invalid={invalid}
                />
              )}
            </FormField>
            <FormField label="Cargo pretendido" error={errors.positionName} required>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  value={form.positionName}
                  onChange={(e) => set('positionName', e.target.value)}
                  placeholder="Ex.: Analista Judiciário"
                  maxLength={160}
                  aria-describedby={describedBy}
                  invalid={invalid}
                />
              )}
            </FormField>
            <FormField label="Nível" error={errors.level}>
              {({ id, describedBy }) => (
                <Select
                  id={id}
                  value={form.level}
                  onChange={(e) => set('level', e.target.value)}
                  aria-describedby={describedBy}
                >
                  <option value="">Não informado</option>
                  {Object.entries(POSITION_LEVELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField
              label="Banca organizadora"
              hint="Opcional. Será confirmada pelo edital."
              error={errors.boardName}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  value={form.boardName}
                  onChange={(e) => set('boardName', e.target.value)}
                  maxLength={120}
                  aria-describedby={describedBy}
                  invalid={invalid}
                />
              )}
            </FormField>
            <FormField
              label="Data da prova (prevista)"
              hint="Opcional. Pode mudar com retificações."
              error={errors.examDate}
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  type="date"
                  value={form.examDate}
                  onChange={(e) => set('examDate', e.target.value)}
                  aria-describedby={describedBy}
                  invalid={invalid}
                />
              )}
            </FormField>
            <FormField
              label="Nome do concurso / edital"
              hint="Opcional. Ex.: Edital nº 01/2026."
              error={errors.title}
              className="sm:col-span-2"
            >
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  value={form.title}
                  onChange={(e) => set('title', e.target.value)}
                  maxLength={160}
                  aria-describedby={describedBy}
                  invalid={invalid}
                />
              )}
            </FormField>
            <Checkbox
              className="sm:col-span-2"
              label="Definir como meu concurso principal"
              checked={form.makePrimary}
              onChange={(e) => set('makePrimary', e.target.checked)}
            />
            <div className="flex flex-wrap justify-between gap-2 sm:col-span-2">
              <PixelLinkButton to="/app/concursos" variant="ghost" icon="arrowleft">
                Cancelar
              </PixelLinkButton>
              <PixelButton type="submit" variant="primary" icon="check" loading={m.isPending}>
                Salvar concurso
              </PixelButton>
            </div>
          </form>
        </ParchmentCard>
        <PixelPanel variant="violet" title="Dica do Oráculo" icon="wizard" as="aside">
          <div className="flex flex-col items-center gap-3 text-center">
            <OracleSprite scale={4} />
            <p>
              Os dados informados aqui são provisórios: quando o edital for importado, as informações oficiais
              e suas retificações prevalecerão.
            </p>
            <FutureButton release="v0.2" icon="scroll" full>
              Importar edital (PDF)
            </FutureButton>
          </div>
        </PixelPanel>
      </div>
    </>
  );
}
