import { sql } from 'drizzle-orm';
import {
  blob,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

/** Timestamps em ISO-8601 UTC gerados no servidor. Datas civis (prova) em AAAA-MM-DD sem fuso. */
const createdAt = () =>
  text('created_at')
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  emailVerifiedAt: text('email_verified_at'),
  /** Data de nascimento (AAAA-MM-DD): a plataforma é só para maiores de 18 anos (termos da Gemini API). */
  birthDate: text('birth_date'),
  /** Papel (RBAC). Promoção a admin só por comando de operador (npm run admin:grant). */
  role: text('role', { enum: ['user', 'admin'] })
    .notNull()
    .default('user'),
  createdAt: createdAt(),
  updatedAt: text('updated_at').notNull(),
});

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    persistent: integer('persistent', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
    expiresAt: text('expires_at').notNull(),
    lastSeenAt: text('last_seen_at').notNull(),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
);

export const authTokens = sqliteTable(
  'auth_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['password_reset', 'email_verify'] }).notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: text('expires_at').notNull(),
    usedAt: text('used_at'),
    createdAt: createdAt(),
  },
  (t) => [index('auth_tokens_user_kind_idx').on(t.userId, t.kind)],
);

export const contests = sqliteTable(
  'contests',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    agency: text('agency').notNull(),
    title: text('title'),
    boardName: text('board_name'),
    status: text('status', { enum: ['active', 'archived'] })
      .notNull()
      .default('active'),
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('contests_owner_idx').on(t.ownerId, t.status)],
);

export const positions = sqliteTable(
  'positions',
  {
    id: text('id').primaryKey(),
    contestId: text('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    level: text('level', { enum: ['medio', 'tecnico', 'superior'] }),
    examDate: text('exam_date'),
    createdAt: createdAt(),
  },
  (t) => [index('positions_contest_idx').on(t.contestId)],
);

export const profiles = sqliteTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  timezone: text('timezone').notNull().default('America/Sao_Paulo'),
  education: text('education'),
  experience: text('experience'),
  interestsJson: text('interests_json').notNull().default('[]'),
  goal: text('goal'),
  goalNote: text('goal_note'),
  availabilityJson: text('availability_json'),
  avatarJson: text('avatar_json'),
  preferencesJson: text('preferences_json'),
  fullName: text('full_name'),
  bio: text('bio'),
  city: text('city'),
  state: text('state'),
  occupation: text('occupation'),
  studyField: text('study_field'),
  avatarDisplay: text('avatar_display', { enum: ['avatar', 'photo'] })
    .notNull()
    .default('avatar'),
  activePositionId: text('active_position_id').references(() => positions.id, { onDelete: 'set null' }),
  onboardingCompletedAt: text('onboarding_completed_at'),
  createdAt: createdAt(),
  updatedAt: text('updated_at').notNull(),
});

/** Eventos reais de progresso; dedupe_key garante idempotência por usuário. */
export const progressEvents = sqliteTable(
  'progress_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    kind: text('kind').notNull(),
    occurredAt: text('occurred_at').notNull(),
    dedupeKey: text('dedupe_key').notNull(),
  },
  (t) => [
    uniqueIndex('progress_events_dedupe_uq').on(t.userId, t.dedupeKey),
    index('progress_events_user_idx').on(t.userId, t.occurredAt),
  ],
);

export const xpEvents = sqliteTable(
  'xp_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sourceEventId: text('source_event_id')
      .notNull()
      .references(() => progressEvents.id, { onDelete: 'cascade' }),
    xp: integer('xp').notNull(),
    ruleVersion: text('rule_version').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('xp_events_uq').on(t.userId, t.sourceEventId, t.ruleVersion),
    index('xp_events_user_idx').on(t.userId),
  ],
);

export const achievements = sqliteTable('achievements', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  rulesJson: text('rules_json').notNull().default('{}'),
});

export const userAchievements = sqliteTable(
  'user_achievements',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    achievementId: text('achievement_id')
      .notNull()
      .references(() => achievements.id, { onDelete: 'cascade' }),
    earnedAt: text('earned_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.achievementId] })],
);

/** Auditoria sem dados sensíveis (sem senhas, tokens ou conteúdo). */
export const auditEvents = sqliteTable(
  'audit_events',
  {
    id: text('id').primaryKey(),
    actorId: text('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    resourceType: text('resource_type').notNull(),
    resourceId: text('resource_id'),
    metadataJson: text('metadata_json').notNull().default('{}'),
    createdAt: createdAt(),
  },
  (t) => [index('audit_events_actor_idx').on(t.actorId, t.createdAt)],
);

/** Janela fixa de rate limit persistida (funções serverless não compartilham memória). */
export const rateLimits = sqliteTable('rate_limits', {
  key: text('key').primaryKey(),
  windowStart: integer('window_start').notNull(),
  count: integer('count').notNull(),
});

/**
 * Configurações NÃO secretas editáveis pelo administrador (ex.: modelo Gemini ativo).
 * Segredos nunca ficam aqui (D012): apenas em variáveis de ambiente.
 */
export const systemSettings = sqliteTable('system_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedBy: text('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: text('updated_at').notNull(),
});

/** Consumo de IA para controle de custos (11_INTEGRACAO_GEMINI / 08_BANCO_DE_DADOS). */
export const aiUsage = sqliteTable(
  'ai_usage',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    provider: text('provider', { enum: ['gemini', 'youtube', 'wikipedia'] }).notNull(),
    operation: text('operation').notNull(),
    model: text('model'),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    thoughtsTokens: integer('thoughts_tokens'),
    quotaUnits: integer('quota_units'),
    status: text('status', { enum: ['ok', 'error'] }).notNull(),
    errorCode: text('error_code'),
    latencyMs: integer('latency_ms').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('ai_usage_created_idx').on(t.createdAt),
    index('ai_usage_provider_idx').on(t.provider, t.createdAt),
  ],
);

/**
 * Segredos de integrações cadastrados pelo administrador (D013).
 * Valor cifrado com AES-256-GCM; a chave de cifra fica fora do banco (SECRETS_ENCRYPTION_KEY ou derivada de AUTH_SECRET).
 * Somente os 4 últimos caracteres são guardados em claro para identificação.
 */
export const appSecrets = sqliteTable('app_secrets', {
  name: text('name').primaryKey(),
  ciphertext: text('ciphertext').notNull(),
  iv: text('iv').notNull(),
  tag: text('tag').notNull(),
  keySource: text('key_source', { enum: ['dedicated', 'derived'] }).notNull(),
  last4: text('last4').notNull(),
  updatedBy: text('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: text('updated_at').notNull(),
});

/** Foto de perfil (já recortada/reduzida no navegador, até 400 KB), separada para não pesar as consultas de perfil. */
export const profilePhotos = sqliteTable('profile_photos', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  mime: text('mime', { enum: ['image/webp', 'image/jpeg', 'image/png'] }).notNull(),
  data: blob('data', { mode: 'buffer' }).notNull(),
  bytes: integer('bytes').notNull(),
  updatedAt: text('updated_at').notNull(),
});

/** Oráculo (Mentor): conversas de tutoria do usuário. */
export const oracleConversations = sqliteTable(
  'oracle_conversations',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** Conversa com um Mestre do Salão (D024); nulo = Oráculo. */
    tutorId: text('tutor_id').references(() => tutors.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('oracle_conv_user_idx').on(t.userId, t.updatedAt),
    index('oracle_conv_tutor_idx').on(t.tutorId, t.updatedAt),
  ],
);

/** Mensagens do Oráculo. As do modelo guardam modelo e tokens para auditoria de custo. */
export const oracleMessages = sqliteTable(
  'oracle_messages',
  {
    id: text('id').primaryKey(),
    conversationId: text('conversation_id')
      .notNull()
      .references(() => oracleConversations.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['user', 'model'] }).notNull(),
    content: text('content').notNull(),
    model: text('model'),
    promptVersion: text('prompt_version'),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    finishReason: text('finish_reason'),
    createdAt: text('created_at').notNull(),
  },
  (t) => [index('oracle_msg_conv_idx').on(t.conversationId, t.createdAt)],
);

/**
 * Arquivo Real: editais importados (PDF ou link), com processamento em etapas retomáveis.
 * O arquivo fica em edital_chunks até a aprovação (armazenamento privado no próprio banco).
 */
export const editais = sqliteTable(
  'editais',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    positionId: text('position_id')
      .notNull()
      .references(() => positions.id, { onDelete: 'cascade' }),
    source: text('source', { enum: ['upload', 'link'] }).notNull(),
    sourceUrl: text('source_url'),
    fileName: text('file_name').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    totalChunks: integer('total_chunks').notNull(),
    status: text('status', {
      enum: ['uploading', 'ready', 'extracting', 'review', 'approved', 'failed', 'canceled'],
    }).notNull(),
    /** true = edital vigente (concurso aberto); false = edital anterior usado como referência. */
    isCurrent: integer('is_current', { mode: 'boolean' }).notNull(),
    positionHint: text('position_hint'),
    model: text('model'),
    promptVersion: text('prompt_version'),
    extractionJson: text('extraction_json'),
    reviewedAt: text('reviewed_at'),
    error: text('error'),
    attempts: integer('attempts').notNull().default(0),
    extractStartedAt: text('extract_started_at'),
    /** PDF apagado pela política de retenção (os dados extraídos e aprovados continuam). */
    pdfPurgedAt: text('pdf_purged_at'),
    approvedAt: text('approved_at'),
    approvedPositionIndex: integer('approved_position_index'),
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('editais_owner_idx').on(t.ownerId, t.createdAt),
    index('editais_position_idx').on(t.positionId),
  ],
);

export const editalChunks = sqliteTable(
  'edital_chunks',
  {
    editalId: text('edital_id')
      .notNull()
      .references(() => editais.id, { onDelete: 'cascade' }),
    idx: integer('idx').notNull(),
    data: blob('data', { mode: 'buffer' }).notNull(),
    bytes: integer('bytes').notNull(),
  },
  (t) => [primaryKey({ columns: [t.editalId, t.idx] })],
);

/** Conteúdo programático aprovado do cargo (base para planejamento, árvore e cursos). */
export const syllabusSubjects = sqliteTable(
  'syllabus_subjects',
  {
    id: text('id').primaryKey(),
    positionId: text('position_id')
      .notNull()
      .references(() => positions.id, { onDelete: 'cascade' }),
    editalId: text('edital_id').references(() => editais.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    weight: real('weight'),
    questions: integer('questions'),
    page: integer('page'),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [index('syllabus_subjects_position_idx').on(t.positionId, t.sortOrder)],
);

export const syllabusTopics = sqliteTable(
  'syllabus_topics',
  {
    id: text('id').primaryKey(),
    subjectId: text('subject_id')
      .notNull()
      .references(() => syllabusSubjects.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    page: integer('page'),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [index('syllabus_topics_subject_idx').on(t.subjectId, t.sortOrder)],
);

// ======================= Academia Legacy (v0.5) =======================

/** Estado da estruturação do curso de uma disciplina (Pedagogo). Uma linha por disciplina do programa. */
export const courseSubjects = sqliteTable('course_subjects', {
  subjectId: text('subject_id')
    .primaryKey()
    .references(() => syllabusSubjects.id, { onDelete: 'cascade' }),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['generating', 'ready', 'failed'] }).notNull(),
  startedAt: text('started_at'),
  error: text('error'),
  model: text('model'),
  promptVersion: text('prompt_version'),
  warningsJson: text('warnings_json').notNull().default('[]'),
  updatedAt: text('updated_at').notNull(),
});

export const courseModules = sqliteTable(
  'course_modules',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    subjectId: text('subject_id')
      .notNull()
      .references(() => syllabusSubjects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    summary: text('summary'),
    sortOrder: integer('sort_order').notNull(),
  },
  (t) => [index('course_modules_subject_idx').on(t.subjectId, t.sortOrder)],
);

/** Plano de aula + conteúdo gerado (Professor) + estado da avaliação (Examinador). */
export const lessons = sqliteTable(
  'lessons',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    subjectId: text('subject_id')
      .notNull()
      .references(() => syllabusSubjects.id, { onDelete: 'cascade' }),
    moduleId: text('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    title: text('title').notNull(),
    topicsJson: text('topics_json').notNull().default('[]'),
    objectivesJson: text('objectives_json').notNull().default('[]'),
    prerequisitesJson: text('prerequisites_json').notNull().default('[]'),
    planJson: text('plan_json').notNull().default('[]'),
    durationMin: integer('duration_min').notNull(),
    status: text('status', { enum: ['planned', 'generating', 'ready', 'failed'] })
      .notNull()
      .default('planned'),
    contentJson: text('content_json'),
    version: integer('version').notNull().default(0),
    model: text('model'),
    promptVersion: text('prompt_version'),
    genStartedAt: text('gen_started_at'),
    generatedAt: text('generated_at'),
    error: text('error'),
    /** Nível em que a aula foi escrita (adaptado ao candidato ou escolhido por ele). */
    level: text('level', { enum: ['basico', 'intermediario', 'avancado'] }),
    quizStatus: text('quiz_status', { enum: ['none', 'generating', 'ready', 'failed'] })
      .notNull()
      .default('none'),
    quizStartedAt: text('quiz_started_at'),
    quizError: text('quiz_error'),
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('lessons_module_idx').on(t.moduleId, t.sortOrder),
    index('lessons_subject_idx').on(t.subjectId),
  ],
);

/**
 * Histórico de versões do conteúdo de cada aula (D023). Toda geração do Professor é guardada aqui: reescrever
 * em outro nível nunca descarta a versão anterior, e o estudante pode restaurá-la sem gastar tokens.
 */
export const lessonVersions = sqliteTable(
  'lesson_versions',
  {
    id: text('id').primaryKey(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    level: text('level', { enum: ['basico', 'intermediario', 'avancado'] }),
    contentJson: text('content_json').notNull(),
    model: text('model'),
    promptVersion: text('prompt_version'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('lesson_versions_uq').on(t.lessonId, t.version)],
);

export const lessonProgress = sqliteTable(
  'lesson_progress',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    stepsJson: text('steps_json').notNull().default('[]'),
    completedAt: text('completed_at'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.lessonId] })],
);

/** Videoaulas reais (YouTube Data API) selecionadas pelo Curador para a aula. */
export const lessonVideos = sqliteTable(
  'lesson_videos',
  {
    id: text('id').primaryKey(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    videoId: text('video_id').notNull(),
    title: text('title').notNull(),
    channelTitle: text('channel_title').notNull(),
    durationSeconds: integer('duration_seconds'),
    publishedAt: text('published_at'),
    thumbnailUrl: text('thumbnail_url'),
    sortOrder: integer('sort_order').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('lesson_videos_uq').on(t.lessonId, t.videoId)],
);

/** Banco de questões do usuário. O gabarito (correct_index) nunca sai do servidor antes da correção. */
export const questions = sqliteTable(
  'questions',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    subjectId: text('subject_id')
      .notNull()
      .references(() => syllabusSubjects.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id').references(() => lessons.id, { onDelete: 'set null' }),
    topic: text('topic'),
    stem: text('stem').notNull(),
    optionsJson: text('options_json').notNull(),
    correctIndex: integer('correct_index').notNull(),
    explanation: text('explanation').notNull(),
    distractorsJson: text('distractors_json').notNull().default('[]'),
    examTip: text('exam_tip'),
    difficulty: text('difficulty', { enum: ['facil', 'media', 'dificil'] }).notNull(),
    origin: text('origin', { enum: ['oficial', 'adaptada', 'inedita'] }).notNull(),
    /** suspended = retirada após o Revisor confirmar erro (não entra em novas avaliações). */
    status: text('status', { enum: ['active', 'suspended'] })
      .notNull()
      .default('active'),
    /** Origem legível das questões oficiais (banca, ano, órgão, cargo, nº). */
    sourceLabel: text('source_label'),
    pastExamId: text('past_exam_id'),
    model: text('model'),
    promptVersion: text('prompt_version'),
    createdAt: createdAt(),
  },
  (t) => [
    index('questions_owner_subject_idx').on(t.ownerId, t.subjectId),
    index('questions_lesson_idx').on(t.lessonId),
  ],
);

export const attempts = sqliteTable(
  'attempts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: ['licao', 'treino', 'simulado', 'revisao'] }).notNull(),
    lessonId: text('lesson_id').references(() => lessons.id, { onDelete: 'set null' }),
    subjectId: text('subject_id').references(() => syllabusSubjects.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    questionIdsJson: text('question_ids_json').notNull(),
    timeLimitSec: integer('time_limit_sec'),
    penalty: integer('penalty', { mode: 'boolean' }).notNull().default(false),
    startedAt: text('started_at').notNull(),
    submittedAt: text('submitted_at'),
    durationSec: integer('duration_sec'),
    correct: integer('correct'),
    wrong: integer('wrong'),
    blank: integer('blank'),
    total: integer('total').notNull(),
    scorePct: real('score_pct'),
    netScore: real('net_score'),
    rewardJson: text('reward_json'),
  },
  (t) => [index('attempts_user_idx').on(t.userId, t.startedAt), index('attempts_lesson_idx').on(t.lessonId)],
);

export const attemptAnswers = sqliteTable(
  'attempt_answers',
  {
    attemptId: text('attempt_id')
      .notNull()
      .references(() => attempts.id, { onDelete: 'cascade' }),
    questionId: text('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    chosenIndex: integer('chosen_index'),
    flagged: integer('flagged', { mode: 'boolean' }).notNull().default(false),
    correct: integer('correct', { mode: 'boolean' }),
    answeredAt: text('answered_at'),
  },
  (t) => [
    primaryKey({ columns: [t.attemptId, t.questionId] }),
    index('attempt_answers_q_idx').on(t.questionId),
  ],
);

/** Flashcards com revisão espaçada (SM-2 simplificado). due_on é data civil no fuso do usuário. */
export const flashcards = sqliteTable(
  'flashcards',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    subjectId: text('subject_id')
      .notNull()
      .references(() => syllabusSubjects.id, { onDelete: 'cascade' }),
    front: text('front').notNull(),
    back: text('back').notNull(),
    intervalDays: integer('interval_days').notNull().default(0),
    ease: real('ease').notNull().default(2.5),
    reps: integer('reps').notNull().default(0),
    lapses: integer('lapses').notNull().default(0),
    dueOn: text('due_on').notNull(),
    lastReviewedAt: text('last_reviewed_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('flashcards_user_due_idx').on(t.userId, t.dueOn),
    index('flashcards_lesson_idx').on(t.lessonId),
  ],
);

/** Moedas e cristais virtuais (sem valor real), sempre vinculados a um evento de progresso. */
export const walletEvents = sqliteTable(
  'wallet_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sourceEventId: text('source_event_id')
      .notNull()
      .references(() => progressEvents.id, { onDelete: 'cascade' }),
    coins: integer('coins').notNull().default(0),
    crystals: integer('crystals').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('wallet_events_uq').on(t.userId, t.sourceEventId)],
);

/** Inteligência de Bancas: relatório pesquisado com busca do Google (fontes registradas). */
export const boardReports = sqliteTable(
  'board_reports',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    positionId: text('position_id')
      .notNull()
      .references(() => positions.id, { onDelete: 'cascade' }),
    board: text('board').notNull(),
    status: text('status', { enum: ['generating', 'ready', 'failed'] }).notNull(),
    reportJson: text('report_json'),
    sourcesJson: text('sources_json').notNull().default('[]'),
    queriesJson: text('queries_json').notNull().default('[]'),
    model: text('model'),
    promptVersion: text('prompt_version'),
    startedAt: text('started_at').notNull(),
    error: text('error'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('board_reports_owner_idx').on(t.ownerId, t.positionId)],
);

// ======================= v0.3 — leituras e provas anteriores =======================

/** Leitura complementar de fontes públicas e gratuitas (Wikipédia em português, CC BY-SA). */
export const lessonReadings = sqliteTable(
  'lesson_readings',
  {
    id: text('id').primaryKey(),
    lessonId: text('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    source: text('source', { enum: ['wikipedia'] }).notNull(),
    title: text('title').notNull(),
    extract: text('extract').notNull(),
    url: text('url').notNull(),
    sortOrder: integer('sort_order').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('lesson_readings_lesson_idx').on(t.lessonId)],
);

/** Provas anteriores importadas (PDF ou link) para o Mapa de Incidência. O arquivo é apagado após a análise. */
export const pastExams = sqliteTable(
  'past_exams',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    positionId: text('position_id')
      .notNull()
      .references(() => positions.id, { onDelete: 'cascade' }),
    source: text('source', { enum: ['upload', 'link'] }).notNull(),
    sourceUrl: text('source_url'),
    fileName: text('file_name').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    totalChunks: integer('total_chunks').notNull(),
    status: text('status', { enum: ['uploading', 'ready', 'analyzing', 'analyzed', 'failed'] }).notNull(),
    year: integer('year'),
    board: text('board'),
    agency: text('agency'),
    positionName: text('position_name'),
    questionCount: integer('question_count'),
    /** Usuário pediu para importar as questões (com gabarito oficial) para o próprio banco. */
    importQuestions: integer('import_questions', { mode: 'boolean' }).notNull().default(false),
    importedCount: integer('imported_count'),
    /** Gabarito oficial digitado/colado pelo usuário (ex.: "1-A 2-C 3-E"); a correção nunca vem da IA. */
    answerKey: text('answer_key'),
    importNote: text('import_note'),
    model: text('model'),
    promptVersion: text('prompt_version'),
    error: text('error'),
    startedAt: text('started_at'),
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('past_exams_owner_idx').on(t.ownerId, t.positionId)],
);

export const pastExamChunks = sqliteTable(
  'past_exam_chunks',
  {
    examId: text('exam_id')
      .notNull()
      .references(() => pastExams.id, { onDelete: 'cascade' }),
    idx: integer('idx').notNull(),
    data: blob('data', { mode: 'buffer' }).notNull(),
    bytes: integer('bytes').notNull(),
  },
  (t) => [primaryKey({ columns: [t.examId, t.idx] })],
);

/** Classificação de cada questão da prova (sem copiar o enunciado: só número, disciplina, assunto e dificuldade). */
export const pastQuestions = sqliteTable(
  'past_questions',
  {
    id: text('id').primaryKey(),
    examId: text('exam_id')
      .notNull()
      .references(() => pastExams.id, { onDelete: 'cascade' }),
    number: integer('number'),
    subjectId: text('subject_id').references(() => syllabusSubjects.id, { onDelete: 'set null' }),
    subjectName: text('subject_name').notNull(),
    topic: text('topic').notNull(),
    difficulty: text('difficulty', { enum: ['facil', 'media', 'dificil'] }).notNull(),
    annulled: integer('annulled', { mode: 'boolean' }).notNull().default(false),
  },
  (t) => [index('past_questions_exam_idx').on(t.examId), index('past_questions_subject_idx').on(t.subjectId)],
);

/** Chaves de API do próprio usuário (cada um usa a sua Gemini). Cifradas como app_secrets. */
export const userSecrets = sqliteTable(
  'user_secrets',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name', { enum: ['GEMINI_API_KEY', 'YOUTUBE_API_KEY'] }).notNull(),
    ciphertext: text('ciphertext').notNull(),
    iv: text('iv').notNull(),
    tag: text('tag').notNull(),
    keySource: text('key_source', { enum: ['dedicated', 'derived'] }).notNull(),
    last4: text('last4').notNull(),
    lastTestOk: integer('last_test_ok', { mode: 'boolean' }),
    lastTestAt: text('last_test_at'),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.name] })],
);

/** "Reportar erro" em aulas e questões, com o parecer do Revisor (IA) quando aplicável. */
export const contentReports = sqliteTable(
  'content_reports',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    targetType: text('target_type', { enum: ['lesson', 'question'] }).notNull(),
    targetId: text('target_id').notNull(),
    title: text('title').notNull(),
    category: text('category', {
      enum: ['gabarito', 'conteudo_errado', 'desatualizado', 'ambiguo', 'digitacao', 'video', 'outro'],
    }).notNull(),
    message: text('message').notNull(),
    status: text('status', { enum: ['open', 'confirmed', 'rejected', 'resolved'] })
      .notNull()
      .default('open'),
    /** Parecer do Revisor: { verdict, correctIndex, explanation, model, promptVersion }. */
    reviewJson: text('review_json'),
    adminNote: text('admin_note'),
    resolvedBy: text('resolved_by').references(() => users.id, { onDelete: 'set null' }),
    resolvedAt: text('resolved_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('content_reports_status_idx').on(t.status, t.createdAt),
    index('content_reports_target_idx').on(t.targetType, t.targetId),
  ],
);

/** Plano de estudos aprovado e versionado (o anterior fica arquivado; o histórico nunca é reescrito). */
export const studyPlans = sqliteTable(
  'study_plans',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    positionId: text('position_id')
      .notNull()
      .references(() => positions.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    status: text('status', { enum: ['active', 'archived'] }).notNull(),
    mode: text('mode', { enum: ['edital', 'incidencia', 'adaptativo'] }).notNull(),
    weeklyMinutes: integer('weekly_minutes').notNull(),
    /** { subjects: [{ id, name, weeklyMinutes, share, priority, reasons[] }], minutesByWeekday, basis } */
    planJson: text('plan_json').notNull(),
    note: text('note'),
    approvedAt: text('approved_at').notNull(),
    archivedAt: text('archived_at'),
  },
  (t) => [index('study_plans_user_idx').on(t.userId, t.positionId, t.version)],
);

/** Erros do servidor e do navegador agrupados por assinatura (sem dados pessoais). */
export const errorEvents = sqliteTable(
  'error_events',
  {
    fingerprint: text('fingerprint').primaryKey(),
    source: text('source', { enum: ['server', 'client'] }).notNull(),
    route: text('route').notNull(),
    code: text('code').notNull(),
    message: text('message').notNull(),
    count: integer('count').notNull().default(1),
    firstAt: text('first_at').notNull(),
    lastAt: text('last_at').notNull(),
    alertedAt: text('alerted_at'),
    resolvedAt: text('resolved_at'),
  },
  (t) => [index('error_events_last_idx').on(t.lastAt)],
);

/** Central de Atendimento: chamados de suporte abertos pelos usuários (D020). */
export const supportTickets = sqliteTable(
  'support_tickets',
  {
    id: text('id').primaryKey(),
    /** Número sequencial exibido (#CL-01872). */
    number: integer('number').notNull().unique(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    subject: text('subject').notNull(),
    category: text('category', {
      enum: ['aulas', 'plano', 'edital', 'conta', 'bug', 'outro'],
    }).notNull(),
    priority: text('priority', { enum: ['alta', 'media', 'baixa'] }).notNull(),
    status: text('status', {
      enum: ['aberto', 'em_atendimento', 'aguardando_usuario', 'resolvido', 'cancelado'],
    }).notNull(),
    assigneeId: text('assignee_id').references(() => users.id, { onDelete: 'set null' }),
    /** Página em que o usuário estava (ajuda o atendimento; sem dados pessoais). */
    contextPath: text('context_path'),
    firstResponseAt: text('first_response_at'),
    resolvedAt: text('resolved_at'),
    rating: integer('rating'),
    ratingComment: text('rating_comment'),
    lastActivityAt: text('last_activity_at').notNull(),
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [
    index('support_tickets_user_idx').on(t.userId, t.createdAt),
    index('support_tickets_status_idx').on(t.status, t.priority, t.createdAt),
  ],
);

export const supportMessages = sqliteTable(
  'support_messages',
  {
    id: text('id').primaryKey(),
    ticketId: text('ticket_id')
      .notNull()
      .references(() => supportTickets.id, { onDelete: 'cascade' }),
    authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
    role: text('role', { enum: ['user', 'staff', 'system'] }).notNull(),
    body: text('body').notNull(),
    /** Nota interna da equipe (não aparece para o usuário). */
    internal: integer('internal', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('support_messages_ticket_idx').on(t.ticketId, t.createdAt)],
);

/** Base de Conhecimento (artigos de ajuda editáveis pelos administradores). */
export const kbArticles = sqliteTable('kb_articles', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category', { enum: ['aulas', 'plano', 'edital', 'conta', 'bug', 'outro'] }).notNull(),
  body: text('body').notNull(),
  published: integer('published', { mode: 'boolean' }).notNull().default(true),
  views: integer('views').notNull().default(0),
  helpfulYes: integer('helpful_yes').notNull().default(0),
  helpfulNo: integer('helpful_no').notNull().default(0),
  updatedBy: text('updated_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
  updatedAt: text('updated_at').notNull(),
});

// ======================= Salão dos Mestres (v0.9, D024) =======================

/**
 * Mestres: tutores-personagem do usuário, um por especialidade (disciplina). A persona e a aparência são
 * geradas uma única vez pela Gemini (prompt `mestres-v1`) e reaproveitadas entre concursos sem nova chamada.
 */
export const tutors = sqliteTable(
  'tutors',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    epithet: text('epithet').notNull(),
    /** Nome da disciplina de origem: base do reaproveitamento determinístico (subject-match). */
    specialty: text('specialty').notNull(),
    personaJson: text('persona_json').notNull(),
    avatarJson: text('avatar_json').notNull(),
    model: text('model'),
    promptVersion: text('prompt_version'),
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('tutors_owner_idx').on(t.ownerId)],
);

/** Qual Mestre leciona cada disciplina do programa (no máximo um por disciplina). */
export const tutorAssignments = sqliteTable(
  'tutor_assignments',
  {
    subjectId: text('subject_id')
      .primaryKey()
      .references(() => syllabusSubjects.id, { onDelete: 'cascade' }),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutors.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reused: integer('reused', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('tutor_assign_tutor_idx').on(t.tutorId), index('tutor_assign_owner_idx').on(t.ownerId)],
);

/**
 * Duelos do Mestre (D025): uma questão de treino gerada pela Gemini. O gabarito fica só no servidor até a
 * resposta; a correção é determinística. Não é avaliação formal (não entra em notas nem no Bestiário).
 */
export const tutorDuels = sqliteTable(
  'tutor_duels',
  {
    id: text('id').primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tutorId: text('tutor_id')
      .notNull()
      .references(() => tutors.id, { onDelete: 'cascade' }),
    subjectId: text('subject_id').references(() => syllabusSubjects.id, { onDelete: 'set null' }),
    topic: text('topic').notNull(),
    questionJson: text('question_json').notNull(),
    correctIndex: integer('correct_index').notNull(),
    chosenIndex: integer('chosen_index'),
    correct: integer('correct', { mode: 'boolean' }),
    model: text('model'),
    promptVersion: text('prompt_version'),
    createdAt: createdAt(),
    answeredAt: text('answered_at'),
  },
  (t) => [
    index('tutor_duels_tutor_idx').on(t.tutorId, t.createdAt),
    index('tutor_duels_owner_idx').on(t.ownerId),
  ],
);
