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
    provider: text('provider', { enum: ['gemini', 'youtube'] }).notNull(),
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
    createdAt: createdAt(),
    updatedAt: text('updated_at').notNull(),
  },
  (t) => [index('oracle_conv_user_idx').on(t.userId, t.updatedAt)],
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
