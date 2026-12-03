/** Envelope padrão das respostas da API (07_ARQUITETURA.md). */
export interface ApiError {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
export type ApiEnvelope<T> =
  { data: T; error: null; requestId: string } | { data: null; error: ApiError; requestId: string };

export interface SessionUser {
  id: string;
  email: string;
  emailVerified: boolean;
  role: 'user' | 'admin';
  displayName: string;
  onboardingCompleted: boolean;
}

export interface ContestSummary {
  contestId: string;
  positionId: string;
  agency: string;
  title: string | null;
  positionName: string;
  level: 'medio' | 'tecnico' | 'superior' | null;
  boardName: string | null;
  examDate: string | null;
  status: 'active' | 'archived';
  isPrimary: boolean;
  createdAt: string;
}

export interface ProfileDto {
  displayName: string;
  timezone: string;
  education: string | null;
  experience: string | null;
  interests: string[];
  goal: string | null;
  goalNote: string | null;
  availability: { minutesByWeekday: number[] } | null;
  avatar: { skin: string; hair: string; cape: string } | null;
  preferences: { sound: boolean; motion: string; textSize: string; decorations: string };
  onboardingCompletedAt: string | null;
}

export interface DashboardDto {
  hero: {
    displayName: string;
    avatar: ProfileDto['avatar'];
    xp: number;
    level: number;
    title: string;
    currentLevelXp: number;
    nextLevelXp: number;
    coins: number | null;
    crystals: number | null;
  };
  primaryContest: (ContestSummary & { daysUntilExam: number | null }) | null;
  availability: { minutesByWeekday: number[]; weeklyMinutes: number } | null;
  /** Indicadores reais; null = sem evidências ainda (não é desempenho zero). */
  performance: {
    accuracy: { correct: number; answered: number } | null;
    lessonsCompleted: number | null;
    syllabusCoverage: number | null;
  };
  achievements: Array<{ code: string; title: string; earnedAt: string }>;
  setupMissions: Array<{ id: string; title: string; done: boolean; available: boolean; href: string | null }>;
}

export interface AdminOverviewDto {
  generatedAt: string;
  database: 'ok';
  counts: {
    users: number;
    admins: number;
    activeSessions: number;
    contests: number;
    onboardingCompleted: number;
  };
  /** Auditoria recente sem dados pessoais (sem e-mail, sem conteúdo). */
  recentActivity: Array<{ action: string; resourceType: string; createdAt: string }>;
}
