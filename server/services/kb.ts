/**
 * Base de Conhecimento: artigos de ajuda editáveis pelos administradores.
 * Na primeira leitura, os artigos iniciais (mesmo conteúdo da FAQ pública) são criados.
 */
import { and, desc, eq, like, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client.js';
import { kbArticles } from '../db/schema.js';
import { notFound } from '../http/errors.js';
import { newId, nowIso } from '../security/crypto.js';
import { SUPPORT_CATEGORIES, type SupportCategory } from '../../shared/domain/support.js';
import type { KbArticleDto } from '../../shared/api.js';

export const kbArticleSchema = z.object({
  title: z.string().trim().min(5).max(140),
  category: z.enum(SUPPORT_CATEGORIES),
  body: z.string().trim().min(20).max(20000),
  published: z.boolean().default(true),
});

const SEED: Array<{ slug: string; title: string; category: SupportCategory; body: string }> = [
  {
    slug: 'chave-gemini',
    title: 'Como cadastrar minha chave gratuita da Gemini',
    category: 'conta',
    body: 'As aulas, questões e o Oráculo usam a Gemini (Google), e cada estudante usa a própria chave gratuita.\n\n1. Acesse aistudio.google.com/apikey e crie uma chave.\n2. No Concurso Legacy, abra Configurações › Minhas chaves de IA.\n3. Cole a chave e salve: ela é testada, cifrada (AES-256-GCM) e nunca volta ao navegador.\n\nVocê pode remover a chave a qualquer momento.',
  },
  {
    slug: 'importar-edital',
    title: 'Como importar um edital (PDF ou link oficial)',
    category: 'edital',
    body: 'Em Arquivo Real — Editais, clique em "Importar Edital" e envie o PDF (até o limite indicado na tela) ou informe o link oficial.\n\nO Escriba lê o documento por etapas: validação, extração, revisão e aprovação. Confira os dados extraídos (cada item tem a página de origem), corrija o que for preciso e aprove. Retificações devem ser importadas como nova versão do mesmo concurso.',
  },
  {
    slug: 'gerar-aula',
    title: 'A aula não foi gerada. O que fazer?',
    category: 'aulas',
    body: 'Confira:\n\n- Sua chave Gemini está cadastrada e válida (Configurações › Minhas chaves de IA).\n- O limite diário de uso da IA não foi atingido (renova à meia-noite, horário de Brasília).\n- A plataforma não está em manutenção (aviso no topo da tela).\n\nSe o erro continuar, abra um chamado na Central de Atendimento informando a disciplina e o módulo.',
  },
  {
    slug: 'plano-de-estudos',
    title: 'Como ajustar meu plano de estudos',
    category: 'plano',
    body: 'O Planejador respeita a disponibilidade semanal que você informa em Meu Herói. Para mudar o plano:\n\n1. Atualize os dias e minutos disponíveis.\n2. No Planejador, gere uma nova versão do plano.\n3. Compare e aprove: o histórico do que você já estudou é preservado.',
  },
  {
    slug: 'email-confirmacao',
    title: 'Não recebi o e-mail de confirmação ou de senha',
    category: 'conta',
    body: 'Confira a caixa de spam e promoções. Em Configurações › Conta você pode reenviar o link de confirmação (válido por 48 horas). O link de redefinição de senha vale por 1 hora.',
  },
  {
    slug: 'reportar-erro',
    title: 'Encontrei um erro numa aula ou questão',
    category: 'bug',
    body: 'Use o botão "Reportar erro" na própria aula ou questão. Nas questões, o Revisor (IA) confere na hora; se o erro for confirmado, a questão é retirada das próximas avaliações. Para falhas da plataforma (telas, botões, carregamento), abra um chamado em Erros e Bugs.',
  },
  {
    slug: 'moedas-cristais',
    title: 'Para que servem moedas e cristais?',
    category: 'outro',
    body: 'São um registro do seu esforço: não têm valor monetário e não podem ser comprados nem trocados. Nenhum conteúdo de estudo é bloqueado por eles. Você os ganha resgatando missões e conquistas.',
  },
  {
    slug: 'excluir-dados',
    title: 'Como exportar ou excluir meus dados',
    category: 'conta',
    body: 'Em Configurações › Privacidade você exporta tudo em JSON e exclui a conta de forma definitiva. PDFs de editais são apagados automaticamente após o prazo informado na Política de Privacidade.',
  },
];

let seeded = false;
async function ensureSeed(db: Db) {
  if (seeded) return;
  const n = Number((await db.select({ n: sql<number>`count(*)` }).from(kbArticles))[0]?.n ?? 0);
  if (n === 0) {
    const now = nowIso();
    await db
      .insert(kbArticles)
      .values(SEED.map((a) => ({ id: newId(), ...a, updatedAt: now })))
      .onConflictDoNothing();
  }
  seeded = true;
}

const dto = (r: typeof kbArticles.$inferSelect): KbArticleDto => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  category: r.category,
  body: r.body,
  published: r.published,
  views: r.views,
  helpfulYes: r.helpfulYes,
  helpfulNo: r.helpfulNo,
  updatedAt: r.updatedAt,
});

export async function listArticles(
  db: Db,
  opts: { q?: string; all?: boolean } = {},
): Promise<KbArticleDto[]> {
  await ensureSeed(db);
  const conds = [];
  if (!opts.all) conds.push(eq(kbArticles.published, true));
  if (opts.q) conds.push(or(like(kbArticles.title, `%${opts.q}%`), like(kbArticles.body, `%${opts.q}%`)));
  const rows = await db
    .select()
    .from(kbArticles)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(kbArticles.views), kbArticles.title);
  return rows.map(dto);
}

export async function readArticle(db: Db, id: string, staff: boolean): Promise<KbArticleDto> {
  const r = (await db.select().from(kbArticles).where(eq(kbArticles.id, id)).limit(1))[0];
  if (!r || (!r.published && !staff)) throw notFound('Artigo não encontrado.');
  if (!staff)
    await db
      .update(kbArticles)
      .set({ views: sql`${kbArticles.views} + 1` })
      .where(eq(kbArticles.id, id));
  return dto(r);
}

export async function voteArticle(db: Db, id: string, helpful: boolean) {
  const r = (
    await db.select({ p: kbArticles.published }).from(kbArticles).where(eq(kbArticles.id, id)).limit(1)
  )[0];
  if (!r?.p) throw notFound('Artigo não encontrado.');
  await db
    .update(kbArticles)
    .set(
      helpful
        ? { helpfulYes: sql`${kbArticles.helpfulYes} + 1` }
        : { helpfulNo: sql`${kbArticles.helpfulNo} + 1` },
    )
    .where(eq(kbArticles.id, id));
}

function slugify(s: string) {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'artigo'
  );
}

export async function saveArticle(
  db: Db,
  staffId: string,
  id: string | null,
  input: z.infer<typeof kbArticleSchema>,
): Promise<KbArticleDto> {
  const now = nowIso();
  if (id) {
    const r = await db
      .update(kbArticles)
      .set({ ...input, updatedBy: staffId, updatedAt: now })
      .where(eq(kbArticles.id, id))
      .returning();
    if (!r[0]) throw notFound('Artigo não encontrado.');
    return dto(r[0]);
  }
  const newIdv = newId();
  const slug = `${slugify(input.title)}-${newIdv.slice(-5).toLowerCase()}`;
  const r = await db
    .insert(kbArticles)
    .values({ id: newIdv, slug, ...input, updatedBy: staffId, updatedAt: now })
    .returning();
  return dto(r[0]!);
}

export async function deleteArticle(db: Db, id: string) {
  await db.delete(kbArticles).where(eq(kbArticles.id, id));
}

/** Só para testes: força nova verificação da semente. */
export function resetKbSeedCache() {
  seeded = false;
}
