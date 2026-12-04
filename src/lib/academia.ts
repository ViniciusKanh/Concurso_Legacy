import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AcademiaDto,
  AchievementDto,
  ArenaDto,
  AttemptDto,
  BestiaryDto,
  BoardDto,
  LessonDto,
  LibraryDto,
  MissionsDto,
  ResultDto,
  ReviewDeckDto,
  RewardDto,
  SimuladoSetupDto,
  SubjectCourseDto,
  TodayDto,
} from '@shared/api';
import { api, errorMessage } from './api';
import { keys } from './session';
import { useToast } from '@/components/ui/Feedback';

export const akeys = {
  academia: ['academia'] as const,
  course: (id: string) => ['course', id] as const,
  lesson: (id: string) => ['lesson', id] as const,
  arena: ['arena'] as const,
  simulados: ['simulados'] as const,
  bestiary: ['bestiary'] as const,
  deck: ['deck'] as const,
  missions: ['missions'] as const,
  achievements: ['achievements'] as const,
  today: ['today'] as const,
  library: ['library'] as const,
  board: ['board'] as const,
  attempt: (id: string) => ['attempt', id] as const,
  result: (id: string) => ['result', id] as const,
};

export const useAcademia = () =>
  useQuery({ queryKey: akeys.academia, queryFn: () => api<AcademiaDto>('/api/academia') });
export const useCourse = (id: string) =>
  useQuery({
    queryKey: akeys.course(id),
    queryFn: () => api<SubjectCourseDto>(`/api/academia/subjects/${id}`),
  });
export const useLesson = (id: string) =>
  useQuery({ queryKey: akeys.lesson(id), queryFn: () => api<LessonDto>(`/api/lessons/${id}`) });
export const useArena = () => useQuery({ queryKey: akeys.arena, queryFn: () => api<ArenaDto>('/api/arena') });
export const useSimuladoSetup = () =>
  useQuery({ queryKey: akeys.simulados, queryFn: () => api<SimuladoSetupDto>('/api/simulados') });
export const useBestiary = () =>
  useQuery({ queryKey: akeys.bestiary, queryFn: () => api<BestiaryDto>('/api/bestiary') });
export const useDeck = () =>
  useQuery({ queryKey: akeys.deck, queryFn: () => api<ReviewDeckDto>('/api/reviews') });
export const useMissions = () =>
  useQuery({ queryKey: akeys.missions, queryFn: () => api<MissionsDto>('/api/missions') });
export const useAchievements = () =>
  useQuery({ queryKey: akeys.achievements, queryFn: () => api<AchievementDto[]>('/api/achievements') });
export const useToday = (date?: string) =>
  useQuery({
    queryKey: [...akeys.today, date ?? 'hoje'],
    queryFn: () => api<TodayDto>(date ? `/api/today?date=${date}` : '/api/today'),
    placeholderData: (prev) => prev,
  });
export const useLibrary = () =>
  useQuery({ queryKey: akeys.library, queryFn: () => api<LibraryDto>('/api/library') });
export const useBoard = () =>
  useQuery({ queryKey: akeys.board, queryFn: () => api<BoardDto>('/api/bancas') });
export const useAttempt = (id: string) =>
  useQuery({
    queryKey: akeys.attempt(id),
    queryFn: () => api<AttemptDto>(`/api/attempts/${id}`),
    staleTime: Infinity,
  });
export const useResult = (id: string) =>
  useQuery({ queryKey: akeys.result(id), queryFn: () => api<ResultDto>(`/api/attempts/${id}/result`) });

/** Invalida tudo que depende de progresso/recompensas (HUD, Central, missões, conquistas...). */
export function useProgressRefresh() {
  const qc = useQueryClient();
  return () => {
    for (const k of [
      keys.dashboard,
      akeys.academia,
      akeys.arena,
      akeys.missions,
      akeys.achievements,
      akeys.today,
      akeys.deck,
      akeys.bestiary,
      akeys.library,
      ['observatory'],
      ['journey'],
    ])
      void qc.invalidateQueries({ queryKey: k });
  };
}

/** Mensagem amigável de recompensa concedida. */
export function rewardText(r: RewardDto | null | undefined): string | null {
  if (!r) return null;
  const parts = [
    r.xp ? `+${r.xp} XP` : '',
    r.coins ? `+${r.coins} moedas` : '',
    r.crystals ? `+${r.crystals} cristal${r.crystals > 1 ? 'is' : ''}` : '',
  ].filter(Boolean);
  const ach = r.achievements.length ? ` Conquista: ${r.achievements.join(', ')}!` : '';
  return parts.length || ach ? `${parts.join(' · ')}${ach}` : null;
}

/** Mutação padrão com toasts de erro/sucesso e atualização do progresso. */
export function useAction<TIn, TOut>(
  fn: (input: TIn) => Promise<TOut>,
  opts: {
    success?: (out: TOut) => string | null;
    /** Mensagem de falha quando a operação conclui mas o resultado indica erro (ex.: IA falhou). */
    failure?: (out: TOut) => string | null;
    onDone?: (out: TOut) => void;
    onFail?: () => void;
  } = {},
) {
  const toast = useToast();
  const refresh = useProgressRefresh();
  return useMutation({
    mutationFn: fn,
    onSuccess: (out) => {
      refresh();
      const bad = opts.failure?.(out);
      if (bad) toast.push('error', bad);
      else {
        const msg = opts.success?.(out);
        if (msg) toast.push('success', msg);
      }
      opts.onDone?.(out);
    },
    onError: (e) => {
      toast.push('error', errorMessage(e));
      opts.onFail?.();
    },
  });
}
