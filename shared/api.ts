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
  primaryContest:
    | (ContestSummary & {
        daysUntilExam: number | null;
        edital: { status: EditalStatus | null; isCurrent: boolean | null; subjects: number; topics: number };
      })
    | null;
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

// ---------- Arquivo Real ----------
export type EditalStatus =
  'uploading' | 'ready' | 'extracting' | 'review' | 'approved' | 'failed' | 'canceled';
export interface EditalSummaryDto {
  id: string;
  positionId: string;
  contestLabel: string;
  source: 'upload' | 'link';
  sourceUrl: string | null;
  fileName: string;
  sizeBytes: number;
  status: EditalStatus;
  isCurrent: boolean;
  positionHint: string | null;
  uploadedChunks: number;
  totalChunks: number;
  attempts: number;
  error: string | null;
  model: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
}
export interface EditalDetailDto extends EditalSummaryDto {
  extraction: import('./schemas/edital.js').EditalExtraction | null;
  approvedPositionIndex: number | null;
}
export interface SyllabusDto {
  positionId: string;
  editalId: string | null;
  isCurrent: boolean | null;
  subjects: Array<{
    id: string;
    name: string;
    weight: number | null;
    questions: number | null;
    page: number | null;
    topics: Array<{ id: string; label: string; page: number | null }>;
  }>;
}

// ---------- Mapa da Jornada e Observatório ----------
export interface JourneyStop {
  key:
    | 'edital'
    | 'plano'
    | 'fundamentos'
    | 'disciplinas'
    | 'questoes'
    | 'revisoes'
    | 'simulados'
    | 'reta_final'
    | 'aprovacao';
  title: string;
  description: string;
  status: 'done' | 'current' | 'locked';
  release: string | null;
  missions: Array<{ title: string; done: boolean; available: boolean; href: string | null }>;
}
export interface JourneyDto {
  contest: {
    agency: string;
    positionName: string;
    boardName: string | null;
    examDate: string | null;
    daysUntilExam: number | null;
    isCurrent: boolean | null;
  } | null;
  stops: JourneyStop[];
  progress: { done: number; total: number };
}
export interface ObservatoryDto {
  periodDays: number;
  oracleQuestions: number;
  oracleDays: number;
  oracleStreak: number;
  oracleByDay: Array<{ date: string; count: number }>;
  /** null = recurso ainda não registra dados (não é desempenho zero). */
  questionsAnswered: number | null;
  accuracy: number | null;
  studyMinutes: number | null;
  topicsStudied: number;
  topicsTotal: number;
  subjects: Array<{ name: string; topics: number; weight: number | null; questions: number | null }>;
}
