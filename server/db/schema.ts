import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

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
