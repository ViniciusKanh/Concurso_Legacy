/**
 * Salão dos Mestres (D024) — dentro da Central do Concurso: um Mestre-tutor por disciplina do edital,
 * criado pela Gemini uma única vez e reaproveitado em outros concursos com disciplina equivalente.
 */
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ContestSummary, ConvokeResultDto, HallDto, TutorDto } from '@shared/api';
import { api, errorMessage } from '@/lib/api';
import { tutorKeys, useHall } from '@/lib/tutors';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { useProfile } from '@/lib/session';
import { RealmBanner, StatusChip } from '@/components/ui/Realm';
import { ParchmentCard, PixelPanel } from '@/components/ui/Panel';
import { PixelButton, PixelLinkButton } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton, useToast } from '@/components/ui/Feedback';
import { HeroSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon } from '@/components/pixel/PixelIcon';
import { cn } from '@/lib/cn';
import { HallRoom } from './HallRoom';
import { TutorChat } from './TutorChat';
import { TutorEditor } from './TutorEditor';
import { DialogueBox } from './DialogueBox';
import { TEACHING_LENGTHS, TEACHING_LEVELS, TEACHING_METHODS } from '@shared/schemas/tutor';

export function TutorHallPage() {
  useDocumentTitle('Salão dos Mestres');
  const toast = useToast();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const positionId = params.get('c');
  const contests = useQuery({
    queryKey: ['contests'] as const,
    queryFn: () => api<ContestSummary[]>('/api/contests'),
  });
  const hall = useHall(positionId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [talkId, setTalkId] = useState<string | null>(null);
  const profile = useProfile();
  const talk = (id: string) => {
    setTalkId(id);
    setSelectedId(id);
  };

  const setHall = (h: HallDto) => {
    qc.setQueryData(tutorKeys.hall(positionId), h);
    void qc.invalidateQueries({ queryKey: ['tutors'], refetchType: 'none' });
  };

  const convoke = useMutation({
    mutationFn: (v: { positionId: string; newFor?: string[] }) =>
      api<ConvokeResultDto>('/api/tutors/convoke', { body: v }),
    onSuccess: (r) => {
      setHall(r.hall);
      const parts = [
        r.created ? `${r.created} novo${r.created > 1 ? 's' : ''}` : null,
        r.reused ? `${r.reused} reaproveitado${r.reused > 1 ? 's' : ''} (sem IA)` : null,
      ].filter(Boolean);
      if (parts.length) toast.push('success', `Mestres convocados: ${parts.join(' e ')}.`);
      if (r.failed)
        toast.push(
          'error',
          `${r.failed} disciplina(s) ficaram sem Mestre desta vez. Clique em Convocar de novo para completar.`,
        );
      if (!parts.length && !r.failed) toast.push('success', 'Nenhum Mestre novo.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const assign = useMutation({
    mutationFn: (v: { subjectId: string; tutorId: string | null }) =>
      api<HallDto>(`/api/tutors/subjects/${v.subjectId}`, { method: 'PUT', body: { tutorId: v.tutorId } }),
    onSuccess: (h) => {
      setHall(h);
      toast.push('success', 'Salão atualizado.');
    },
    onError: (e) => toast.push('error', errorMessage(e)),
  });

  const h = hall.data;
  const byId = useMemo(() => new Map((h?.tutors ?? []).map((t) => [t.id, t])), [h]);
  // Mestres presentes neste concurso (um Mestre pode lecionar mais de uma disciplina).
  const present = useMemo(() => {
    const ids = [...new Set((h?.subjects ?? []).map((s) => s.tutorId).filter((x): x is string => !!x))];
    return ids.map((id) => byId.get(id)).filter((t): t is TutorDto => !!t);
  }, [h, byId]);
  const subjectOf = (tutorId: string) =>
    (h?.subjects ?? [])
      .filter((s) => s.tutorId === tutorId)
      .map((s) => s.name)
      .join(' e ') || 'sem disciplina neste concurso';
  const selected = (selectedId && byId.get(selectedId)) || present[0] || null;
  const missing = (h?.subjects ?? []).filter((s) => !s.tutorId);
  const reusable = missing.filter((s) => s.reuseTutorId).length;
  const toCreate = missing.length - reusable;

  const active = (contests.data ?? []).filter((c) => c.status === 'active');
  const currentPos = h?.position?.positionId ?? '';

  return (
    <div className="flex flex-col gap-4">
      <RealmBanner
        icon="users"
        title="Salão dos Mestres"
        scene="study"
        subtitle="Cada disciplina do edital ganha um Mestre-tutor. Converse, personalize e leve-os para outros concursos."
        right={
          active.length > 1 ? (
            <div className="flex flex-col gap-1 text-left">
              <label htmlFor="hall-contest" className="text-sm font-semibold">
                Concurso
              </label>
              <select
                id="hall-contest"
                className="pixel-input min-h-[40px] text-ink"
                value={currentPos}
                onChange={(e) => {
                  setSelectedId(null);
                  setParams(e.target.value ? { c: e.target.value } : {});
                }}
              >
                {active.map((c) => (
                  <option key={c.positionId} value={c.positionId}>
                    {c.agency} — {c.positionName}
                  </option>
                ))}
              </select>
            </div>
          ) : null
        }
      />

      {hall.isLoading ? (
        <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
          <Skeleton className="aspect-[16/9] w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      ) : hall.isError ? (
        <PixelPanel>
          <ErrorState message={errorMessage(hall.error)} onRetry={() => void hall.refetch()} />
        </PixelPanel>
      ) : !h?.position ? (
        <PixelPanel>
          <EmptyState
            icon="flag"
            title="Nenhum concurso no radar"
            description="Cadastre o concurso (mesmo que o edital novo ainda não tenha saído, você pode usar o anterior) para abrir o salão."
            action={
              <PixelLinkButton to="/app/concursos/novo" icon="plus">
                Cadastrar concurso
              </PixelLinkButton>
            }
          />
        </PixelPanel>
      ) : !h.hasSyllabus ? (
        <PixelPanel>
          <EmptyState
            icon="scroll"
            title="O salão espera o edital"
            description={
              <>
                Importe e aprove o conteúdo programático de <strong>{h.position.agency}</strong> no Arquivo
                Real. Sem edital novo? Use o edital anterior: depois é só importar o novo e reconvocar só o
                que mudou.
              </>
            }
            action={
              <PixelLinkButton to="/app/editais" icon="scroll">
                Ir ao Arquivo Real
              </PixelLinkButton>
            }
          />
        </PixelPanel>
      ) : (
        <>
          {missing.length ? (
            <ParchmentCard
              title="Convocação dos Mestres"
              icon="bell"
              ribbon="violet"
              action={
                <PixelButton
                  variant="ai"
                  icon="wizard"
                  loading={convoke.isPending}
                  disabled={toCreate > 0 && !h.ai.available}
                  onClick={() => convoke.mutate({ positionId: h.position!.positionId })}
                >
                  Convocar {missing.length} Mestre{missing.length > 1 ? 's' : ''}
                </PixelButton>
              }
            >
              <ul className="flex flex-wrap gap-2 text-sm">
                {reusable ? (
                  <li>
                    <StatusChip tone="done">{reusable} reaproveitável(is) — sem IA</StatusChip>
                  </li>
                ) : null}
                {toCreate ? (
                  <li>
                    <StatusChip tone="processing">
                      {toCreate} novo(s) — 1 chamada à Gemini com a sua chave
                    </StatusChip>
                  </li>
                ) : null}
              </ul>
              {toCreate > 0 && !h.ai.available ? (
                <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-ruby-dark">
                  <PixelIcon name="warning" size={16} />
                  {h.ai.reason === 'no_key' ? (
                    <>
                      Cadastre sua chave Gemini em{' '}
                      <Link to="/app/configuracoes" className="underline">
                        Configurações
                      </Link>{' '}
                      para criar Mestres novos.
                    </>
                  ) : (
                    'Nenhum modelo Gemini ativo. Peça ao administrador para escolher em Configurações.'
                  )}
                </p>
              ) : null}
              {convoke.isPending ? (
                <p className="mt-2 text-sm text-ink-soft" role="status">
                  O Coordenador está desenhando os Mestres… isso leva alguns segundos.
                </p>
              ) : null}
            </ParchmentCard>
          ) : null}

          <div className="grid gap-3 xl:grid-cols-[2fr_1fr]">
            <PixelPanel
              variant="gold-night"
              title={`${h.position.agency} — ${h.position.positionName}`}
              icon="castle"
              action={
                <StatusChip
                  tone={missing.length ? 'progress' : 'done'}
                >{`${h.subjects.length - missing.length}/${h.subjects.length} disciplinas`}</StatusChip>
              }
            >
              {present.length ? (
                <HallRoom
                  key={present.map((t) => t.id).join('|')}
                  tutors={present}
                  hero={profile.data?.avatar ?? null}
                  heroName={profile.data?.displayName ?? 'Você'}
                  subjectOf={subjectOf}
                  engagedId={talkId}
                  onTalk={talk}
                  dialog={
                    talkId && byId.get(talkId) ? (
                      <DialogueBox
                        key={talkId}
                        tutor={byId.get(talkId)!}
                        subjectName={subjectOf(talkId)}
                        onClose={() => setTalkId(null)}
                        onLearn={() => {
                          setChatId(talkId);
                          setTalkId(null);
                        }}
                        onStudio={() => {
                          setEditId(talkId);
                          setTalkId(null);
                        }}
                      />
                    ) : null
                  }
                />
              ) : (
                <EmptyState
                  icon="users"
                  title="Salão vazio"
                  description="Convoque os Mestres para ocupar o salão."
                />
              )}
            </PixelPanel>

            {selected ? (
              <TutorSheet
                tutor={selected}
                subject={subjectOf(selected.id)}
                onTalk={() => talk(selected.id)}
                onChat={() => setChatId(selected.id)}
                onEdit={() => setEditId(selected.id)}
              />
            ) : null}
          </div>

          <PixelPanel title="Disciplinas do edital" icon="books">
            <ul className="grid gap-2 md:grid-cols-2">
              {h.subjects.map((s) => {
                const t = s.tutorId ? byId.get(s.tutorId) : null;
                const reuse = s.reuseTutorId ? byId.get(s.reuseTutorId) : null;
                return (
                  <li
                    key={s.subjectId}
                    className={cn(
                      'flex min-w-0 flex-wrap items-center gap-2 border-2 bg-surface p-2',
                      t && selected?.id === t.id ? 'border-gold' : 'border-outline',
                    )}
                  >
                    <span className="flex h-14 w-12 shrink-0 items-end justify-center border-2 border-outline bg-night">
                      {t ? <HeroSprite avatar={t.avatar} scale={1} /> : <PixelIcon name="lock" size={22} />}
                    </span>
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate font-bold text-parchment">{s.name}</p>
                      <p className="truncate text-xs text-muted">
                        {t ? (
                          <>
                            {t.name}, {t.epithet}
                            {s.reused ? ' · reaproveitado' : ''}
                          </>
                        ) : reuse ? (
                          `${reuse.name} pode assumir (já ensina disciplina equivalente)`
                        ) : (
                          'Aguardando convocação'
                        )}
                      </p>
                    </div>
                    <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
                      {t ? (
                        <PixelButton
                          size="sm"
                          variant="secondary"
                          icon="chat"
                          onClick={() => setChatId(t.id)}
                        >
                          Conversar
                        </PixelButton>
                      ) : (
                        <>
                          {reuse ? (
                            <PixelButton
                              size="sm"
                              variant="gold"
                              icon="users"
                              loading={assign.isPending && assign.variables?.subjectId === s.subjectId}
                              onClick={() => assign.mutate({ subjectId: s.subjectId, tutorId: reuse.id })}
                              aria-label={`Trazer ${reuse.name} para ${s.name} (sem IA)`}
                            >
                              Trazer
                            </PixelButton>
                          ) : null}
                          <PixelButton
                            size="sm"
                            variant="ai"
                            icon="wizard"
                            disabled={!h.ai.available || convoke.isPending}
                            loading={convoke.isPending && convoke.variables?.newFor?.[0] === s.subjectId}
                            onClick={() =>
                              convoke.mutate({ positionId: h.position!.positionId, newFor: [s.subjectId] })
                            }
                            aria-label={`Criar um Mestre novo para ${s.name}`}
                          >
                            Novo
                          </PixelButton>
                        </>
                      )}
                      {h.tutors.length > 1 || t ? (
                        <select
                          aria-label={`Trocar o Mestre de ${s.name}`}
                          className="pixel-input max-w-[8.5rem] min-h-[40px] text-xs text-ink"
                          value={s.tutorId ?? ''}
                          disabled={assign.isPending}
                          onChange={(e) =>
                            assign.mutate({ subjectId: s.subjectId, tutorId: e.target.value || null })
                          }
                        >
                          <option value="">{t ? 'Dispensar' : 'Escolher…'}</option>
                          {h.tutors.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </PixelPanel>

          <Guild tutors={h.tutors} presentIds={new Set(present.map((p) => p.id))} onEdit={setEditId} />
        </>
      )}

      <TutorChat
        key={`chat-${chatId ?? ''}`}
        tutor={chatId ? (byId.get(chatId) ?? null) : null}
        subjectName={chatId ? subjectOf(chatId) : ''}
        onClose={() => setChatId(null)}
      />
      <TutorEditor
        key={`edit-${editId ?? ''}`}
        tutor={editId ? (byId.get(editId) ?? null) : null}
        onClose={() => setEditId(null)}
      />
    </div>
  );
}

function TutorSheet({
  tutor,
  subject,
  onTalk,
  onChat,
  onEdit,
}: {
  tutor: TutorDto;
  subject: string;
  onTalk: () => void;
  onChat: () => void;
  onEdit: () => void;
}) {
  const contests = [...new Set(tutor.teaches.map((x) => `${x.agency} — ${x.positionName}`))];
  return (
    <ParchmentCard as="article" title={tutor.name} icon="crown" ribbon="violet" headingLevel={2}>
      <div className="flex gap-3">
        <span className="flex h-[96px] w-[76px] shrink-0 items-end justify-center border-2 border-outline bg-[#2a2f4d]">
          <HeroSprite avatar={tutor.avatar} scale={2} title={`Aparência de ${tutor.name}`} />
        </span>
        <div className="min-w-0 text-sm">
          <p className="font-bold">{tutor.epithet}</p>
          <p className="text-ink-soft">Mestre de {subject}</p>
          <p className="mt-1">
            <span className="font-semibold">Temperamento:</span> {tutor.persona.temperament}
          </p>
        </div>
      </div>
      <p className="mt-2 text-sm">{tutor.persona.bio}</p>
      <p className="mt-2 text-sm">
        <span className="font-semibold">Como ensina:</span> {tutor.persona.teachingStyle}
      </p>
      <p className="mt-2 text-sm">
        <span className="font-semibold">Vínculo:</span>{' '}
        <span className="text-ruby-dark" aria-label={`${tutor.bond.level} de 5`}>
          {'♥'.repeat(tutor.bond.level)}
          {'♡'.repeat(5 - tutor.bond.level)}
        </span>{' '}
        <span className="text-xs text-ink-soft">
          ({tutor.bond.duelsWon}/{tutor.bond.duelsPlayed} duelos
          {tutor.bond.nextAt ? ` · próximo nível em ${tutor.bond.nextAt - tutor.bond.points} pts` : ''})
        </span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        Ensino: {TEACHING_LEVELS[tutor.teaching.level]} ·{' '}
        {TEACHING_METHODS[tutor.teaching.method].split(' — ')[0]} ·{' '}
        {TEACHING_LENGTHS[tutor.teaching.length].toLowerCase()}
      </p>
      <blockquote className="mt-2 border-l-4 border-violet-dark pl-2 text-sm italic">
        “{tutor.persona.catchphrase}”
      </blockquote>
      {contests.length > 1 ? (
        <p className="mt-2 text-xs text-ink-soft">Também leciona em: {contests.join(' · ')}</p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <PixelButton variant="gold" icon="swords" onClick={onTalk}>
          Falar no salão
        </PixelButton>
        <PixelButton variant="ai" icon="chat" onClick={onChat}>
          Conversar
        </PixelButton>
        <PixelButton variant="secondary" icon="gear" onClick={onEdit}>
          Estúdio
        </PixelButton>
      </div>
    </ParchmentCard>
  );
}

/** Guilda: todos os Mestres do usuário, inclusive os de outros concursos (reaproveitáveis). */
function Guild({
  tutors,
  presentIds,
  onEdit,
}: {
  tutors: TutorDto[];
  presentIds: Set<string>;
  onEdit: (id: string) => void;
}) {
  const away = tutors.filter((t) => !presentIds.has(t.id));
  if (!away.length) return null;
  return (
    <PixelPanel title="Guilda — Mestres de outros concursos" icon="users" variant="stone">
      <p className="mb-2 text-sm text-muted">
        Eles podem lecionar aqui sem gastar tokens: use “Trocar o Mestre” na disciplina desejada.
      </p>
      <ul className="flex flex-wrap gap-2">
        {away.map((t) => (
          <li key={t.id} className="flex items-center gap-2 border-2 border-outline bg-surface p-2">
            <HeroSprite avatar={t.avatar} scale={1} />
            <div className="text-sm">
              <p className="font-bold text-parchment">{t.name}</p>
              <p className="text-xs text-muted">{t.specialty}</p>
            </div>
            <PixelButton
              size="sm"
              variant="ghost"
              icon="gear"
              onClick={() => onEdit(t.id)}
              aria-label={`Personalizar ${t.name}`}
            >
              Editar
            </PixelButton>
          </li>
        ))}
      </ul>
    </PixelPanel>
  );
}
