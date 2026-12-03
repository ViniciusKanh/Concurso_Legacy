import type { AvatarConfig } from './domain/avatar.js';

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
  avatar: AvatarConfig | null;
  preferences: { sound: boolean; motion: string; textSize: string; decorations: string };
  onboardingCompletedAt: string | null;
  fullName: string | null;
  bio: string | null;
  city: string | null;
  state: string | null;
  occupation: string | null;
  studyField: string | null;
  avatarDisplay: 'avatar' | 'photo';
  /** Data da última foto enviada (versão para cache); null = sem foto. */
  photoUpdatedAt: string | null;
}

export interface DashboardDto {
  hero: {
    displayName: string;
    avatar: ProfileDto['avatar'];
    avatarDisplay: 'avatar' | 'photo';
    photoUpdatedAt: string | null;
    xp: number;
    level: number;
    title: string;
    currentLevelXp: number;
    nextLevelXp: number;
    coins: number | null;
    crystals: number | null;
    /** Estatísticas reais exibidas como "atributos" do herói. */
    stats: { daysOnJourney: number; contests: number; weeklyMinutes: number | null; achievements: number };
  };
  primaryContest: (ContestSummary & { daysUntilExam: number | null }) | null;
  availability: { minutesByWeekday: number[]; weeklyMinutes: number } | null;
  /** Indicadores reais; null = sem evidências ainda (não é desempenho zero). */
  performance: {
    accuracy: { correct: number; answered: number } | null;
    lessonsCompleted: number | null;
    syllabusCoverage: number | null;
    /** Minutos estudados por dia (últimos 7); null = registro de estudo ainda não existe. */
    last7Days: Array<{ date: string; minutes: number }> | null;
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

// ---------- Oráculo ----------
export interface OracleStatusDto {
  available: boolean;
  reason: 'no_key' | 'no_model' | null;
  model: string | null;
}
export interface OracleConversationDto {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}
export interface OracleMessageDto {
  id: string;
  role: 'user' | 'model';
  content: string;
  createdAt: string;
  /** Resposta interrompida pelo limite de tamanho. */
  truncated: boolean;
}
export interface OracleSendResultDto {
  conversationId: string;
  userMessage: OracleMessageDto;
  reply: OracleMessageDto;
}
