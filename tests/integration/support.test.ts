/** v0.5 — Central de Atendimento: chamados, isolamento, SLA, fila, CSAT, base de conhecimento e missões. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { freshDatabase, signupUser, TestClient } from './helpers.js';
import type { Db } from '../../server/db/client.js';
import { supportTickets } from '../../server/db/schema.js';
import { setUserRole } from '../../server/services/admin.js';
import { clearPlatformCache } from '../../server/services/platform.js';
import { setEmailSenderForTests } from '../../server/auth/email.js';
import { resetKbSeedCache } from '../../server/services/kb.js';
import { slaUsage, ticketCode } from '../../shared/domain/support.js';
import type { MissionsDto } from '../../shared/api.js';

let db: Db;
let mails: Array<{ to: string; subject: string }>;

beforeEach(async () => {
  db = (await freshDatabase()).db;
  clearPlatformCache();
  resetKbSeedCache();
  mails = [];
  setEmailSenderForTests(async (m) => {
    mails.push({ to: m.to, subject: m.subject });
  });
});
afterEach(() => setEmailSenderForTests(null));

async function setup() {
  const admin = new TestClient('10.2.0.1');
  await signupUser(admin, 'equipe@exemplo.com', 'Equipe Legacy');
  await setUserRole(db, 'equipe@exemplo.com', 'admin');
  const u = new TestClient('10.2.0.2');
  await signupUser(u, 'aluno@exemplo.com', 'Aluno Um');
  const other = new TestClient('10.2.0.3');
  await signupUser(other, 'outro@exemplo.com', 'Aluno Dois');
  return { admin, u, other };
}

const newTicket = {
  subject: 'Erro ao gerar aula do módulo 3',
  category: 'aulas',
  priority: 'alta',
  message: 'Cliquei em gerar e apareceu erro de limite.',
  contextPath: '/app/academia',
};

describe('Central de Atendimento', () => {
  it('cria chamado, numera, isola usuários e avisa a equipe', async () => {
    const { u, other } = await setup();
    const r = await u.call('POST', '/api/support/tickets', newTicket);
    expect(r.status).toBe(200);
    const t = r.json.data;
    expect(t.code).toBe(ticketCode(1001));
    expect(t.status).toBe('aberto');
    expect(t.messages).toHaveLength(1);
    expect(t.contextPath).toBeNull(); // só a equipe vê a página de origem
    expect(mails.some((m) => m.to === 'equipe@exemplo.com' && m.subject.includes('#CL-01001'))).toBe(true);
    // Segundo chamado recebe o próximo número.
    expect(
      (await u.call('POST', '/api/support/tickets', { ...newTicket, priority: 'baixa' })).json.data.code,
    ).toBe('#CL-01002');
    // Outro usuário não acessa (IDOR → 404).
    expect((await other.call('GET', `/api/support/tickets/${t.id}`)).status).toBe(404);
    expect((await other.call('POST', `/api/support/tickets/${t.id}/messages`, { body: 'oi' })).status).toBe(
      404,
    );
    expect((await other.call('GET', '/api/support/tickets')).json.data).toHaveLength(0);
    // Usuário comum não acessa a operação.
    expect((await u.call('GET', '/api/admin/support/overview')).status).toBe(403);
    // Validação.
    expect((await u.call('POST', '/api/support/tickets', { ...newTicket, subject: 'x' })).status).toBe(422);
  });

  it('fila, resposta da equipe, nota interna, SLA, reabertura e avaliação', async () => {
    const { admin, u } = await setup();
    const low = (await u.call('POST', '/api/support/tickets', { ...newTicket, priority: 'baixa' })).json.data;
    const high = (await u.call('POST', '/api/support/tickets', newTicket)).json.data;
    // Atender próximo: a prioridade alta vem antes.
    const next = (await admin.call('POST', '/api/admin/support/next')).json.data;
    expect(next.id).toBe(high.id);
    expect(next.status).toBe('em_atendimento');
    expect(next.assigneeName).toBe('Equipe Legacy');
    expect(next.contextPath).toBe('/app/academia');
    // Nota interna não aparece para o usuário e não conta como 1ª resposta.
    await admin.call('POST', `/api/admin/support/tickets/${high.id}/messages`, {
      body: 'Ver limite de cota',
      internal: true,
    });
    let mine = (await u.call('GET', `/api/support/tickets/${high.id}`)).json.data;
    expect(mine.messages.some((m: { body: string }) => m.body.includes('limite de cota'))).toBe(false);
    expect(mine.firstResponseAt).toBeNull();
    // Resposta pública: registra 1ª resposta, muda status e manda e-mail ao usuário.
    mails = [];
    await admin.call('POST', `/api/admin/support/tickets/${high.id}/messages`, {
      body: 'Corrigido, tente de novo.',
      status: 'resolvido',
    });
    mine = (await u.call('GET', `/api/support/tickets/${high.id}`)).json.data;
    expect(mine.status).toBe('resolvido');
    expect(mine.firstResponseAt).not.toBeNull();
    expect(mine.slaUsage).toBeLessThanOrEqual(1);
    expect(mails.some((m) => m.to === 'aluno@exemplo.com')).toBe(true);
    // Avaliação só depois de resolvido.
    expect((await u.call('POST', `/api/support/tickets/${low.id}/rate`, { rating: 5 })).status).toBe(409);
    expect(
      (await u.call('POST', `/api/support/tickets/${high.id}/rate`, { rating: 5, comment: 'Ótimo' })).json
        .data.rating,
    ).toBe(5);
    // Resposta do usuário reabre.
    mine = (await u.call('POST', `/api/support/tickets/${high.id}/messages`, { body: 'Voltou a acontecer' }))
      .json.data;
    expect(mine.status).toBe('em_atendimento');
    expect(mine.messages.at(-1).body).toContain('reaberto');
    // Cancelamento.
    expect((await u.call('POST', `/api/support/tickets/${low.id}/cancel`)).json.data.status).toBe(
      'cancelado',
    );
    expect((await u.call('POST', `/api/support/tickets/${low.id}/cancel`)).status).toBe(409);
  });

  it('indicadores: SLA vencido gera alerta e entra nas métricas', async () => {
    const { admin, u } = await setup();
    const t = (await u.call('POST', '/api/support/tickets', newTicket)).json.data;
    // Simula chamado aberto há 6 horas (meta de 1ª resposta da prioridade alta: 4 h).
    const old = new Date(Date.now() - 6 * 3600_000).toISOString();
    await db.update(supportTickets).set({ createdAt: old }).where(eq(supportTickets.id, t.id));
    expect(slaUsage({ priority: 'alta', createdAt: old, firstResponseAt: null })).toBeGreaterThan(1);
    const ov = (await admin.call('GET', '/api/admin/support/overview?range=7')).json.data;
    expect(ov.kpis.overdue).toBe(1);
    expect(ov.alerts[0].title).toContain('acima do SLA');
    expect(ov.byStatus.find((s: { status: string }) => s.status === 'atrasado').count).toBe(1);
    expect(ov.sla.firstResponse).toBe(0);
    expect(ov.queue[0].id).toBe(t.id);
    expect(ov.team[0].status).not.toBe('ausente');
    const user = (await u.call('GET', '/api/support/overview')).json.data;
    expect(user.mine.open).toBe(1);
    expect(user.platform.slaRate).toBe(0);
    expect(user.platform.byCategory[0]).toEqual({ category: 'aulas', count: 1 });
    expect(user.team).toHaveLength(1);
    // Filtro e busca por número.
    const list = (
      await admin.call(
        'GET',
        `/api/admin/support/tickets?status=abertos&q=${encodeURIComponent('#CL-01001')}`,
      )
    ).json.data;
    expect(list).toHaveLength(1);
    // Atribuir só para a equipe.
    const me = (await u.call('GET', '/api/auth/session')).json.data.user.id;
    expect((await admin.call('PATCH', `/api/admin/support/tickets/${t.id}`, { assigneeId: me })).status).toBe(
      422,
    );
  });

  it('base de conhecimento: semente, busca, edição e votos', async () => {
    const { admin, u } = await setup();
    const all = (await u.call('GET', '/api/support/kb')).json.data;
    expect(all.length).toBeGreaterThanOrEqual(6);
    expect(
      (await u.call('GET', '/api/support/kb?q=Gemini')).json.data.map((a: { slug: string }) => a.slug),
    ).toContain('chave-gemini');
    const art = (
      await admin.call('POST', '/api/admin/kb', {
        title: 'Rascunho interno',
        category: 'outro',
        body: 'Conteúdo ainda não publicado para alunos.',
        published: false,
      })
    ).json.data;
    expect((await u.call('GET', `/api/support/kb/${art.id}`)).status).toBe(404);
    expect((await u.call('POST', '/api/admin/kb', { title: 'x', category: 'outro', body: 'y' })).status).toBe(
      403,
    );
    const first = all[0];
    expect((await u.call('POST', `/api/support/kb/${first.id}/vote`, { helpful: true })).status).toBe(200);
    expect((await u.call('POST', `/api/support/kb/${first.id}/vote`, { helpful: true })).status).toBe(429);
    await u.call('GET', `/api/support/kb/${first.id}`);
    const again = (await admin.call('GET', '/api/admin/kb')).json.data.find(
      (a: { id: string }) => a.id === first.id,
    );
    expect(again.helpfulYes).toBe(1);
    expect(again.views).toBe(1);
  });
});

describe('Missões semanais, especiais e baú', () => {
  it('baú exige 5 diárias resgatadas na semana; especiais e semanais são idempotentes', async () => {
    const { grant, getMissions, claimMission, weekStartOf } =
      await import('../../server/services/rewards.js');
    const { u } = await setup();
    const uid = (await u.call('GET', '/api/auth/session')).json.data.user.id as string;
    let m: MissionsDto = (await u.call('GET', '/api/missions')).json.data;
    expect(m.weekly).toHaveLength(3);
    expect(m.special).toHaveLength(2);
    expect(m.weekStart).toBe(weekStartOf(m.date));
    expect(m.streak.week).toHaveLength(7);
    expect((await u.call('POST', '/api/missions/claim', { code: 'bau_semanal' })).status).toBe(409);
    for (const c of ['aula_do_dia', 'questoes_10', 'revisao_do_dia', 'bestiario', 'oraculo'])
      await grant(db, uid, {
        kind: 'mission_claimed',
        resourceType: 'mission',
        resourceId: c,
        dedupeKey: `mission:${m.date}:${c}`,
        xp: 50,
        coins: 10,
      });
    m = await getMissions(db, uid);
    expect(m.chest.progress).toBe(5);
    expect(m.streak.current).toBe(1);
    expect(m.streak.week.find((d) => d.today)!.claimed).toBe(true);
    const r = (await u.call('POST', '/api/missions/claim', { code: 'bau_semanal' })).json.data;
    expect(r).toMatchObject({ xp: 300, coins: 100, crystals: 10 });
    expect((await u.call('POST', '/api/missions/claim', { code: 'bau_semanal' })).status).toBe(409);
    // Especial incompleta não resgata.
    await expect(claimMission(db, uid, 'especial_simulado')).rejects.toThrow();
    expect(m.weekly.every((w) => !w.claimed && w.scope === 'weekly')).toBe(true);
  });
});
