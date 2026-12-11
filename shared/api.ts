import type { AvatarConfig } from './domain/avatar.js';
import type { BoardReport, LessonContent, LessonLevel, LessonStep, PlanItem } from './schemas/academia.js';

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
  age: 'adult' | 'pending' | 'minor';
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
  preferences: {
    sound: boolean;
    motion: string;
    textSize: string;
    decorations: string;
    studyStart: string;
    appearance: import('./schemas/appearance.js').Appearance;
  };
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
    lessonsCompleted: { done: number; total: number } | null;
    syllabusCoverage: number | null;
    /** Minutos estimados de estudo por dia (etapas de aula + avaliações + revisões); null = nenhum registro. */
    last7Days: Array<{ date: string; minutes: number }> | null;
  };
  achievements: Array<{ code: string; title: string; earnedAt: string }>;
  /** Atividades recentes reais (aulas, avaliações, editais, conquistas, missões). */
  activity: Array<{
    kind: 'aula' | 'questoes' | 'edital' | 'conquista' | 'missao';
    text: string;
    at: string;
  }>;
  /** Progressão pelas aulas e módulos (campanha). */
  campaign: {
    continue: {
      lessonId: string;
      title: string;
      subjectId: string;
      subjectName: string;
      moduleTitle: string;
      moduleIndex: number;
      lessonIndex: number;
      stepsDone: number;
      totalSteps: number;
      status: 'planned' | 'generating' | 'ready' | 'failed';
      started: boolean;
    } | null;
    subjects: Array<{
      id: string;
      name: string;
      structured: boolean;
      progress: number | null;
      lessonsDone: number;
      lessons: number;
      accuracy: number | null;
      modules: Array<{ title: string; done: number; total: number }>;
    }>;
    xpByDay: Array<{ date: string; xp: number }>;
    streak: number;
    flashcardsDue: number;
    monsters: number;
  };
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

// ---------- Salão dos Mestres (D024) ----------
export interface TutorDto {
  id: string;
  name: string;
  epithet: string;
  specialty: string;
  avatar: AvatarConfig;
  persona: import('./schemas/tutor.js').TutorPersona;
  /** Disciplinas (de qualquer concurso do usuário) que este Mestre leciona. */
  teaches: Array<{ subjectId: string; subjectName: string; agency: string; positionName: string }>;
  /** Vínculo (0–5) calculado de interações reais: perguntas feitas e duelos respondidos/vencidos. */
  bond: { level: number; points: number; nextAt: number | null; duelsWon: number; duelsPlayed: number };
  teaching: import('./schemas/tutor.js').TeachingPrefs;
  createdAt: string;
}
export interface DuelDto {
  id: string;
  tutorId: string;
  topic: string;
  statement: string;
  options: string[];
  provocation: string | null;
}
export interface DuelResultDto {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  reaction: string;
  reward: RewardDto;
  bond: TutorDto['bond'];
}
export interface HallSubjectDto {
  subjectId: string;
  name: string;
  weight: number | null;
  topicCount: number;
  tutorId: string | null;
  /** Mestre de outro concurso com especialidade equivalente (reaproveitável sem IA). */
  reuseTutorId: string | null;
  reused: boolean;
}
export interface HallDto {
  position: {
    positionId: string;
    agency: string;
    positionName: string;
    boardName: string | null;
    examDate: string | null;
  } | null;
  /** O programa (disciplinas) do cargo ainda não foi aprovado. */
  hasSyllabus: boolean;
  subjects: HallSubjectDto[];
  /** Todos os Mestres do usuário (o salão mostra os do concurso; a guilda, todos). */
  tutors: TutorDto[];
  ai: { available: boolean; reason: 'no_key' | 'no_model' | null };
}
export interface ConvokeResultDto {
  reused: number;
  created: number;
  /** Disciplinas que a IA não conseguiu atender nesta convocação (convocar de novo completa). */
  failed: number;
  hall: HallDto;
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
  /** PDF apagado pela política de retenção (dados extraídos continuam). */
  pdfPurgedAt: string | null;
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
  wrong: number | null;
  /** Acerto por semana do período (null = semana sem questões). */
  weekly: Array<{ label: string; answered: number; accuracy: number | null }>;
  subjects: Array<{
    name: string;
    topics: number;
    weight: number | null;
    questions: number | null;
    answered: number;
    wrong: number;
    accuracy: number | null;
    lessonsDone: number;
    lessonsTotal: number;
    topicsCovered: number;
  }>;
  attention: Array<{ label: string; detail: string; href: string }>;
  dueReviews: number;
}

// ======================= Academia, Arena, Revisões e Gamificação =======================

export type CourseStatus = 'none' | 'generating' | 'ready' | 'failed';
export type LessonStatus = 'planned' | 'generating' | 'ready' | 'failed';
export type QuizStatus = 'none' | 'generating' | 'ready' | 'failed';

export interface RewardDto {
  xp: number;
  coins: number;
  crystals: number;
  achievements: string[];
}

export interface CourseSubjectDto {
  id: string;
  name: string;
  weight: number | null;
  editalQuestions: number | null;
  topics: number;
  status: CourseStatus;
  error: string | null;
  modules: number;
  lessons: number;
  lessonsReady: number;
  lessonsDone: number;
  totalMinutes: number;
  bankQuestions: number;
  answered: number;
  accuracy: number | null;
  /** Aulas concluídas / aulas planejadas (0–1); null se o curso ainda não foi estruturado. */
  progress: number | null;
  nextLesson: { id: string; title: string } | null;
  lastActivityAt: string | null;
  /** Curso equivalente já pronto em outro concurso do usuário (só para disciplinas ainda sem curso). */
  reuse?: CourseReuseDto | null;
}

/** Origem possível para reaproveitar um curso (D023): cobertura determinística dos tópicos do edital-alvo. */
export interface CourseReuseDto {
  sourceSubjectId: string;
  sourceSubjectName: string;
  sourceContest: string;
  lessons: number;
  lessonsReady: number;
  topicsCovered: number;
  topicsTotal: number;
  missingTopics: string[];
}

export interface AcademiaDto {
  contest: { agency: string; positionName: string; boardName: string | null } | null;
  subjects: CourseSubjectDto[];
  plans: Array<{
    lessonId: string;
    title: string;
    subjectId: string;
    subjectName: string;
    moduleTitle: string;
    durationMin: number;
    status: LessonStatus;
    done: boolean;
  }>;
}

export interface LessonSummaryDto {
  id: string;
  title: string;
  sortOrder: number;
  durationMin: number;
  status: LessonStatus;
  quizStatus: QuizStatus;
  done: boolean;
  stepsDone: number;
  bestScore: number | null;
}

export interface ModuleDto {
  id: string;
  title: string;
  summary: string | null;
  sortOrder: number;
  lessons: LessonSummaryDto[];
  progress: number;
  minutes: number;
  bankQuestions: number;
}

export interface SubjectCourseDto {
  subject: CourseSubjectDto;
  modules: ModuleDto[];
  warnings: string[];
  topics: Array<{ label: string; page: number | null }>;
  contest: AcademiaDto['contest'];
}

export interface VideoDto {
  videoId: string;
  title: string;
  channelTitle: string;
  durationSeconds: number | null;
  publishedAt: string | null;
  thumbnailUrl: string | null;
}

export interface LessonDto {
  id: string;
  subjectId: string;
  subjectName: string;
  moduleId: string;
  moduleTitle: string;
  moduleIndex: number;
  lessonIndex: number;
  title: string;
  topics: string[];
  objectives: string[];
  prerequisites: string[];
  prerequisiteLessons: Array<{ id: string; title: string; done: boolean }>;
  plan: PlanItem[];
  durationMin: number;
  status: LessonStatus;
  error: string | null;
  content: LessonContent | null;
  version: number;
  level: LessonLevel | null;
  /** Todas as versões salvas do conteúdo (D023): nenhuma geração é descartada. */
  versions: Array<{ version: number; level: LessonLevel | null; createdAt: string; current: boolean }>;
  /** O Estúdio (mapa mental, infográfico, checkpoints) já existe para a versão atual. */
  hasStudio: boolean;
  suggestedLevel: { level: LessonLevel; reason: string };
  /** Leitura complementar de fontes públicas (Wikipédia), com link e licença CC BY-SA. */
  readings: Array<{ title: string; extract: string; url: string; source: 'wikipedia' }>;
  model: string | null;
  generatedAt: string | null;
  quizStatus: QuizStatus;
  quizError: string | null;
  quizQuestions: number;
  steps: LessonStep[];
  completedAt: string | null;
  videos: VideoDto[];
  modules: Array<{
    id: string;
    title: string;
    lessons: Array<{ id: string; title: string; done: boolean; status: LessonStatus; current: boolean }>;
  }>;
  prevLessonId: string | null;
  nextLessonId: string | null;
  bestAttempt: { id: string; scorePct: number } | null;
  openAttemptId: string | null;
  subjectProgress: number;
  moduleProgress: number;
  flashcards: number;
  rewards: { lesson: RewardDto; assessment: RewardDto };
  contest: AcademiaDto['contest'];
}

export type AttemptKind = 'licao' | 'treino' | 'simulado' | 'revisao';

export interface AttemptQuestionDto {
  id: string;
  stem: string;
  options: string[];
  topic: string | null;
  difficulty: 'facil' | 'media' | 'dificil';
  origin: 'oficial' | 'adaptada' | 'inedita';
  /** Prova de origem das questões oficiais (banca · ano · órgão · cargo — questão n). */
  sourceLabel: string | null;
  chosenIndex: number | null;
  flagged: boolean;
}

export interface AttemptDto {
  id: string;
  kind: AttemptKind;
  title: string;
  lessonId: string | null;
  subjectId: string | null;
  subjectName: string | null;
  startedAt: string;
  deadline: string | null;
  serverNow: string;
  submittedAt: string | null;
  penalty: boolean;
  total: number;
  questions: AttemptQuestionDto[];
  rewardPreview: RewardDto | null;
}

export interface ResultQuestionDto extends AttemptQuestionDto {
  correctIndex: number;
  correct: boolean | null;
  explanation: string;
  distractors: string[];
  tip: string | null;
  subjectName: string;
  /** true = retirada pelo Revisor após um relato de erro. */
  suspended: boolean;
}

export interface ResultDto {
  attempt: {
    id: string;
    kind: AttemptKind;
    title: string;
    startedAt: string;
    submittedAt: string;
    durationSec: number;
    total: number;
    correct: number;
    wrong: number;
    blank: number;
    scorePct: number;
    netScore: number;
    penalty: boolean;
  };
  questions: ResultQuestionDto[];
  reward: RewardDto | null;
  rewardNote: string | null;
  byTopic: Array<{ topic: string; correct: number; total: number }>;
  byDifficulty: Array<{ difficulty: 'facil' | 'media' | 'dificil'; correct: number; total: number }>;
  bySubject: Array<{ subjectId: string; name: string; correct: number; total: number }>;
  lesson: { id: string; title: string; moduleTitle: string } | null;
  subject: {
    id: string;
    name: string;
    lessonsDone: number;
    lessonsTotal: number;
    avgScore: number | null;
    progress: number | null;
  } | null;
  nextLesson: { id: string; title: string } | null;
  suggestedLessons: Array<{ id: string; title: string; topic: string }>;
}

export interface AttemptSummaryDto {
  id: string;
  kind: AttemptKind;
  title: string;
  startedAt: string;
  submittedAt: string | null;
  total: number;
  correct: number | null;
  scorePct: number | null;
}

export interface ArenaDto {
  assessments: Array<{
    lessonId: string;
    title: string;
    subjectName: string;
    moduleTitle: string;
    quizStatus: QuizStatus;
    lessonStatus: LessonStatus;
    bestScore: number | null;
    openAttemptId: string | null;
  }>;
  subjects: Array<{ id: string; name: string; bank: number; answered: number; accuracy: number | null }>;
  recent: AttemptSummaryDto[];
  totals: { answered: number; correct: number; bank: number };
  open: AttemptSummaryDto[];
}

export interface SimuladoSetupDto {
  contest: AcademiaDto['contest'];
  subjects: Array<{ id: string; name: string; editalQuestions: number | null; bank: number }>;
  editalTotal: number | null;
  suggestedPenalty: boolean;
  penaltyNote: string | null;
  durationNote: string | null;
  bankTotal: number;
  history: AttemptSummaryDto[];
}

export interface BestiaryDto {
  monsters: Array<{
    subjectId: string;
    subjectName: string;
    count: number;
    topics: Array<{ topic: string; count: number }>;
  }>;
  items: Array<{
    questionId: string;
    stem: string;
    subjectId: string;
    subjectName: string;
    topic: string | null;
    difficulty: 'facil' | 'media' | 'dificil';
    timesWrong: number;
    lastWrongAt: string;
    lessonId: string | null;
  }>;
  defeated: number;
}

export interface FlashcardDto {
  id: string;
  front: string;
  back: string;
  subjectName: string;
  lessonId: string;
  lessonTitle: string;
  reps: number;
  intervalDays: number;
  dueOn: string;
}

export interface ReviewDeckDto {
  today: string;
  due: FlashcardDto[];
  dueCount: number;
  total: number;
  reviewedToday: number;
  nextDueOn: string | null;
  bySubject: Array<{ subjectName: string; due: number; total: number }>;
  upcoming: Array<{ date: string; count: number }>;
}

export interface MissionDto {
  code: string;
  title: string;
  description: string;
  icon:
    'books' | 'swords' | 'cycle' | 'slime' | 'wizard' | 'calendar' | 'target' | 'scroll' | 'flame' | 'cap';
  href: string;
  progress: number;
  goal: number;
  done: boolean;
  claimed: boolean;
  available: boolean;
  /** daily: renova todo dia; weekly: renova na segunda-feira; special: uma única vez. */
  scope: 'daily' | 'weekly' | 'special';
  reward: { xp: number; coins: number; crystals?: number };
}

export interface MissionsDto {
  date: string;
  daily: MissionDto[];
  claimedCount: number;
  weekStart: string;
  weekly: MissionDto[];
  special: MissionDto[];
  /** Baú da semana: resgatar N missões diárias na semana. */
  chest: {
    progress: number;
    goal: number;
    claimed: boolean;
    reward: { xp: number; coins: number; crystals: number };
  };
  /** Sequência de dias com ao menos uma missão diária resgatada. */
  streak: {
    current: number;
    best: number;
    week: Array<{ date: string; claimed: boolean; today: boolean; future: boolean }>;
  };
}

export interface AchievementDto {
  code: string;
  title: string;
  description: string;
  icon: string;
  earnedAt: string | null;
  progress: { current: number; goal: number };
}

export interface TodayDto {
  date: string;
  /** Data real de hoje no fuso do usuário (a tela pode navegar para outros dias). */
  today: string;
  isToday: boolean;
  /** Horário de início da agenda (preferência do usuário). */
  studyStart: string;
  /** Realizado no dia (dias passados e hoje; null para dias futuros). */
  done: {
    lessonSteps: number;
    lessonsCompleted: number;
    questions: number;
    reviews: number;
    minutes: number;
  } | null;
  /** Próximo dia com estudo planejado (para "Próximos compromissos"). */
  next: {
    date: string;
    agenda: Array<{ subjectName: string; minutes: number; kind: 'Teoria' | 'Exercícios' | 'Revisão' }>;
  } | null;
  weekday: number;
  minutesToday: number;
  agenda: Array<{
    subjectId: string;
    subjectName: string;
    minutes: number;
    kind: 'Teoria' | 'Exercícios' | 'Revisão';
    lesson: { id: string; title: string; status: LessonStatus } | null;
    courseReady: boolean;
  }>;
  dueFlashcards: number;
  monsters: number;
  openAttempts: AttemptSummaryDto[];
  missions: MissionsDto;
  streak: number;
  studiedToday: boolean;
  contest: (AcademiaDto['contest'] & { examDate: string | null; daysUntilExam: number | null }) | null;
}

export interface LibraryDto {
  videos: Array<VideoDto & { lessonId: string; lessonTitle: string; subjectName: string }>;
  summaries: Array<{
    lessonId: string;
    title: string;
    subjectName: string;
    points: string[];
    generatedAt: string | null;
  }>;
  references: Array<{
    title: string;
    detail: string;
    lessonId: string;
    lessonTitle: string;
    subjectName: string;
  }>;
  flashcards: number;
  /** Baralhos por aula: total de cartões e devidos hoje. */
  decks: Array<{ lessonId: string; lessonTitle: string; subjectName: string; cards: number; due: number }>;
}

export interface BoardDto {
  contest: { agency: string; positionName: string; boardName: string | null; positionId: string } | null;
  report: {
    status: 'generating' | 'ready' | 'failed';
    error: string | null;
    report: BoardReport | null;
    sources: Array<{ uri: string; title: string }>;
    queries: string[];
    model: string | null;
    updatedAt: string;
    droppedExams: number;
  } | null;
  incidence: Array<{
    subjectId: string;
    name: string;
    questions: number | null;
    weight: number | null;
    share: number | null;
  }>;
  editalTotal: number | null;
  rules: Array<{ label: string; value: string; page: number | null }>;
  performance: Array<{ subjectId: string; name: string; answered: number; accuracy: number | null }>;
}

export interface SkillsDto {
  /** Por id de tópico do edital: nível 0–3 e a aula que o cobre (se houver). */
  topics: Record<string, { level: number; lessonId: string | null; bestScore: number | null }>;
}

export interface PastExamDto {
  id: string;
  source: 'upload' | 'link';
  sourceUrl: string | null;
  fileName: string;
  sizeBytes: number;
  status: 'uploading' | 'ready' | 'analyzing' | 'analyzed' | 'failed';
  error: string | null;
  year: number | null;
  board: string | null;
  agency: string | null;
  positionName: string | null;
  questionCount: number | null;
  /** Questões oficiais importadas para o banco do usuário (null = não pediu importação). */
  importQuestions: boolean;
  importedCount: number | null;
  importNote: string | null;
  model: string | null;
  totalChunks: number;
  uploadedChunks: number;
  createdAt: string;
}

export interface IncidenceDto {
  contest: { agency: string; positionName: string; boardName: string | null } | null;
  /** provas = calculado das provas analisadas; edital = distribuição oficial do edital; none = sem dados. */
  source: 'provas' | 'edital' | 'none';
  years: number[];
  exams: PastExamDto[];
  summary: { exams: number; questions: number; subjects: number; topics: number };
  bySubject: Array<{ subjectId: string | null; name: string; count: number; share: number }>;
  selected: { subjectId: string; name: string } | null;
  byTopic: Array<{ topic: string; count: number; share: number; trend: 'up' | 'down' | 'flat' | null }>;
  evolution: Array<{ year: number; share: number }>;
  difficulty: { facil: number; media: number; dificil: number };
  insights: string[];
}

// ---------------- v0.4: plano versionado, chaves do usuário, painel da plataforma ----------------
export type PlanModeId = 'edital' | 'incidencia' | 'adaptativo';
export interface PlanSubjectDto {
  id: string;
  name: string;
  weeklyMinutes: number;
  share: number;
  priority: 'Alta' | 'Média' | 'Baixa';
  /** Por que esta disciplina recebeu este tempo (edital, incidência, desempenho). */
  reasons: string[];
}
export interface PlanDto {
  id: string | null;
  version: number | null;
  mode: PlanModeId;
  status: 'active' | 'archived' | 'proposal';
  weeklyMinutes: number;
  minutesByWeekday: number[];
  approvedAt: string | null;
  archivedAt: string | null;
  note: string | null;
  basis: { exams: number; incidenceUsed: boolean; answers: number };
  subjects: PlanSubjectDto[];
}
export interface PlansDto {
  active: PlanDto | null;
  history: Array<
    Pick<
      PlanDto,
      'id' | 'version' | 'mode' | 'status' | 'weeklyMinutes' | 'approvedAt' | 'archivedAt' | 'note'
    >
  >;
  proposal: PlanDto | null;
  /** O plano ativo foi aprovado com outra disponibilidade ou outro programa. */
  stale: { subjectsChanged: boolean; availabilityChanged: boolean } | null;
}

export interface UserKeyDto {
  /** gemini (obrigatória para a IA) | youtube (opcional). */
  id: 'gemini' | 'youtube';
  configured: boolean;
  last4: string | null;
  lastTestOk: boolean | null;
  lastTestAt: string | null;
  updatedAt: string | null;
}
export interface AiReadinessDto {
  keys: UserKeyDto[];
  hasGeminiKey: boolean;
  usingPlatformKey: boolean;
  emailVerificationPending: boolean;
  aiEnabled: boolean;
  usedToday: number;
  userDailyLimit: number;
}

export interface PublicInfoDto {
  version: string;
  maintenance: boolean;
  maintenanceMessage: string;
  announcement: string;
  emailEnabled: boolean;
  turnstileSiteKey: string | null;
  aiEnabled: boolean;
  controller: {
    name: string | null;
    document: string | null;
    contactEmail: string | null;
    city: string | null;
  };
  retentionEditalPdfDays: number;
}

export interface AdminPlatformDto {
  settings: Record<string, string>;
  emailConfigured: boolean;
  gmailPasswordSet: boolean;
  turnstileSecretSet: boolean;
  cronSecretSet: boolean;
  usage: {
    today: { gemini: number; geminiErrors: number; youtubePlatform: number; users: number };
    limits: { global: number; perUser: number; youtube: number };
    byOperation: Array<{
      operation: string;
      calls: number;
      errors: number;
      inputTokens: number;
      outputTokens: number;
    }>;
    topUsers: Array<{ email: string; calls: number }>;
    last14Days: Array<{ date: string; calls: number; errors: number }>;
  };
}

export type ReportCategory =
  'gabarito' | 'conteudo_errado' | 'desatualizado' | 'ambiguo' | 'digitacao' | 'video' | 'outro';
export interface ReportDto {
  id: string;
  targetType: 'lesson' | 'question';
  targetId: string;
  title: string;
  category: ReportCategory;
  message: string;
  status: 'open' | 'confirmed' | 'rejected' | 'resolved';
  review: {
    verdict: 'correta' | 'incorreta' | 'ambigua';
    correctIndex: number | null;
    explanation: string;
    confidence: 'alta' | 'media' | 'baixa';
    model: string;
    promptVersion: string;
  } | null;
  reviewError: string | null;
  adminNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
  reporterEmail?: string | null;
  questionStatus?: 'active' | 'suspended' | null;
}
export interface ErrorEventDto {
  fingerprint: string;
  source: 'server' | 'client';
  route: string;
  code: string;
  message: string;
  count: number;
  firstAt: string;
  lastAt: string;
  alertedAt: string | null;
  resolvedAt: string | null;
}

// ---------------- Central de Atendimento (D020) ----------------
export type SupportCategoryDto = 'aulas' | 'plano' | 'edital' | 'conta' | 'bug' | 'outro';
export type SupportPriorityDto = 'alta' | 'media' | 'baixa';
export type SupportStatusDto = 'aberto' | 'em_atendimento' | 'aguardando_usuario' | 'resolvido' | 'cancelado';

export interface TicketSummaryDto {
  id: string;
  code: string;
  subject: string;
  category: SupportCategoryDto;
  priority: SupportPriorityDto;
  status: SupportStatusDto;
  createdAt: string;
  lastActivityAt: string;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  rating: number | null;
  /** Consumo do SLA de 1ª resposta (≤ 1 = dentro do prazo). */
  slaUsage: number;
  userName: string | null;
  assigneeId: string | null;
  assigneeName: string | null;
}

export interface TicketDetailDto extends TicketSummaryDto {
  contextPath: string | null;
  ratingComment: string | null;
  messages: Array<{
    id: string;
    role: 'user' | 'staff' | 'system';
    body: string;
    internal: boolean;
    authorName: string | null;
    createdAt: string;
  }>;
}

export interface SupportTeamMember {
  id: string;
  name: string;
  status: 'online' | 'em_atendimento' | 'ausente';
  lastSeenAt: string | null;
}

export interface SupportOverviewDto {
  mine: {
    open: number;
    inProgress: number;
    resolved7d: number;
    resolvedPrev7d: number;
    openedLast7d: number;
    openedPrev7d: number;
    total: number;
    tickets: TicketSummaryDto[];
  };
  platform: {
    slaRate: number | null;
    slaRatePrev: number | null;
    avgFirstResponseMin: number | null;
    avgFirstResponsePrevMin: number | null;
    csat: { avg: number | null; count: number };
    volume: Array<{ date: string; opened: number; resolved: number; sla: number | null }>;
    byCategory: Array<{ category: SupportCategoryDto; count: number }>;
    slaByPriority: Array<{ priority: SupportPriorityDto; rate: number | null }>;
    today: { new: number; responded: number; resolved: number; inAnalysis: number };
    total30d: number;
    resolved30d: number;
    avgResolutionMin: number | null;
  };
  team: SupportTeamMember[];
}

export interface SupportStaffDto {
  range: 7 | 30 | 90;
  kpis: {
    open: number;
    inProgress: number;
    waitingUser: number;
    resolvedToday: number;
    resolvedYesterday: number;
    overdue: number;
    avgFirstResponseMin: number | null;
    avgFirstResponsePrevMin: number | null;
    resolutionRate: number | null;
    resolutionRatePrev: number | null;
    total: number;
    totalPrev: number;
    csat: { avg: number | null; count: number };
  };
  byStatus: Array<{ status: SupportStatusDto | 'atrasado'; count: number }>;
  byPriority: Array<{ priority: SupportPriorityDto; count: number }>;
  byCategory: Array<{ category: SupportCategoryDto; count: number }>;
  sla: {
    firstResponse: number | null;
    resolution: number | null;
    overall: number | null;
    targets: Record<SupportPriorityDto, { firstResponse: number; resolution: number }>;
  };
  evolution: Array<{ date: string; opened: number; resolved: number; firstResponseMin: number | null }>;
  team: Array<{
    id: string;
    name: string;
    status: SupportTeamMember['status'];
    assigned: number;
    resolved: number;
    slaRate: number | null;
    avgFirstResponseMin: number | null;
  }>;
  queue: TicketSummaryDto[];
  activities: Array<{
    id: string;
    ticketId: string;
    code: string;
    subject: string;
    kind: 'status' | 'nota' | 'resposta' | 'mensagem';
    text: string;
    at: string;
  }>;
  alerts: Array<{ level: 'alta' | 'media' | 'info'; title: string; detail: string }>;
  summary: {
    total: number;
    resolutionRate: number | null;
    avgResolutionMin: number | null;
    activeAgents: number;
    volumeChange: number | null;
  };
}

export interface KbArticleDto {
  id: string;
  slug: string;
  title: string;
  category: SupportCategoryDto;
  body: string;
  published: boolean;
  views: number;
  helpfulYes: number;
  helpfulNo: number;
  updatedAt: string;
}

export interface ChangelogEntryDto {
  version: string;
  date: string;
  kind: 'novo' | 'atualizacao' | 'correcao';
  text: string;
}
