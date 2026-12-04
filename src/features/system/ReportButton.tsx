import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { ReportCategory, ReportDto } from '@shared/api';
import { api, errorMessage, fieldErrors } from '@/lib/api';
import { Modal } from '@/components/ui/Overlay';
import { PixelButton } from '@/components/ui/Button';
import { FormField, Select } from '@/components/ui/Form';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';

export const REPORT_LABEL: Record<ReportCategory, string> = {
  gabarito: 'Gabarito errado',
  conteudo_errado: 'Conteúdo incorreto',
  desatualizado: 'Lei/conteúdo desatualizado',
  ambiguo: 'Enunciado ambíguo',
  digitacao: 'Erro de digitação/formatação',
  video: 'Vídeo com problema',
  outro: 'Outro',
};
const L = 'ABCDE';

/** "Reportar erro" em aulas e questões. Questões passam na hora pelo Revisor (IA). */
export function ReportButton({
  targetType,
  targetId,
  className,
  compact,
}: {
  targetType: 'lesson' | 'question';
  targetId: string;
  className?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<ReportCategory>(
    targetType === 'question' ? 'gabarito' : 'conteudo_errado',
  );
  const [message, setMessage] = useState('');
  const send = useMutation({
    mutationFn: () => api<ReportDto>('/api/reports', { body: { targetType, targetId, category, message } }),
  });
  const r = send.data;
  const close = () => {
    setOpen(false);
    send.reset();
    setMessage('');
  };
  const cats = (Object.keys(REPORT_LABEL) as ReportCategory[]).filter((c) =>
    targetType === 'question' ? c !== 'video' : c !== 'gabarito',
  );
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'inline-flex items-center gap-1 border-2 border-outline bg-surface-2 px-2 py-1 font-display text-xs font-bold text-parchment hover:bg-ruby-dark',
          className,
        )}
      >
        <PixelIcon name="flag" size={16} /> {compact ? 'Reportar' : 'Reportar erro'}
      </button>
      <Modal
        open={open}
        onClose={close}
        title={targetType === 'question' ? 'Reportar erro na questão' : 'Reportar erro na aula'}
      >
        {r ? (
          <div className="flex flex-col gap-2">
            {r.status === 'confirmed' ? (
              <p className="border-2 border-emerald-dark bg-emerald-dark/30 p-2">
                <strong>O Revisor confirmou o problema.</strong> A questão foi retirada das próximas
                avaliações e o administrador foi avisado.
                {r.review?.correctIndex != null
                  ? ` Resposta indicada pelo Revisor: ${L[r.review.correctIndex]}.`
                  : ''}
              </p>
            ) : r.status === 'rejected' ? (
              <p className="border-2 border-blue-dark bg-blue-dark/30 p-2">
                <strong>O Revisor considera a questão correta.</strong> Seu relato fica registrado para o
                administrador.
              </p>
            ) : (
              <p className="border-2 border-gold-dark bg-gold/20 p-2">
                <strong>Relato enviado.</strong> O administrador vai analisar. Obrigado por ajudar a melhorar
                o reino!
              </p>
            )}
            {r.review ? <p className="text-sm">{r.review.explanation}</p> : null}
            <PixelButton onClick={close}>Fechar</PixelButton>
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              send.mutate();
            }}
          >
            <FormField label="Tipo de problema">
              {({ id }) => (
                <Select
                  id={id}
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ReportCategory)}
                >
                  {cats.map((c) => (
                    <option key={c} value={c}>
                      {REPORT_LABEL[c]}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
            <FormField
              label="O que está errado?"
              hint="Se puder, cite a lei, súmula ou trecho do edital."
              error={fieldErrors(send.error).message}
              required
            >
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                  maxLength={1500}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  className="pixel-input min-h-[96px]"
                />
              )}
            </FormField>
            {send.error && !fieldErrors(send.error).message ? (
              <p role="alert" className="text-sm font-semibold text-ruby">
                {errorMessage(send.error)}
              </p>
            ) : null}
            {targetType === 'question' ? (
              <p className="text-xs text-muted">
                O Revisor (IA) confere a questão na hora, usando a sua chave Gemini.
              </p>
            ) : null}
            <div className="flex gap-2">
              <PixelButton
                type="submit"
                icon="flag"
                loading={send.isPending}
                disabled={message.trim().length < 10}
              >
                {send.isPending && targetType === 'question' ? 'Revisor analisando…' : 'Enviar relato'}
              </PixelButton>
              <PixelButton type="button" variant="ghost" onClick={close}>
                Cancelar
              </PixelButton>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
