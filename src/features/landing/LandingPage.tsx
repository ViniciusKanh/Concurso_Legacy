import { Link } from 'react-router';
import { useDocumentTitle } from '@/lib/useDocumentTitle';
import { Logo } from '@/components/brand/Logo';
import { PixelScene } from '@/components/pixel/PixelScene';
import { HeroSprite, OracleSprite } from '@/components/pixel/HeroSprite';
import { PixelIcon, type IconName } from '@/components/pixel/PixelIcon';
import { PixelLinkButton } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Game';

const STEPS: Array<{ icon: IconName; title: string; text: string }> = [
  {
    icon: 'scroll',
    title: 'Envie o edital',
    text: 'Importe o PDF ou o link oficial do concurso que você quer conquistar.',
  },
  {
    icon: 'wizard',
    title: 'A IA lê, você confere',
    text: 'Cargos, regras, datas, disciplinas e pesos extraídos com referência de página — e revisados por você.',
  },
  {
    icon: 'calendar',
    title: 'Plano sob medida',
    text: 'Um plano de estudos que respeita sua disponibilidade real e prioriza o que o edital exige.',
  },
  {
    icon: 'swords',
    title: 'Estude e evolua',
    text: 'Aulas completas, videoaulas verificadas, avaliações comentadas e revisões. Seu herói evolui com o que você aprende.',
  },
];

const FEATURES: Array<{ icon: IconName; title: string; text: string; ribbon: string }> = [
  {
    icon: 'temple',
    title: 'Inteligência de editais e bancas',
    text: 'Provas e gabaritos anteriores com fontes, amostras e limitações explícitas. Nada de estatística inventada.',
    ribbon: 'bg-blue-dark',
  },
  {
    icon: 'cap',
    title: 'Academia Legacy',
    text: 'Do edital ao curso: disciplinas, módulos, planos de aula e aulas que ensinam do básico ao avançado.',
    ribbon: 'bg-emerald-dark',
  },
  {
    icon: 'wizard',
    title: 'Oráculo — Professor IA',
    text: 'Tire dúvidas com um mentor que conhece sua aula e cita fontes — e nunca entrega respostas de avaliações.',
    ribbon: 'bg-violet-dark',
  },
  {
    icon: 'star',
    title: 'Gamificação honesta',
    text: 'XP, níveis e conquistas refletem estudo real. Descanso não é punido e nenhum conteúdo obrigatório fica bloqueado.',
    ribbon: 'bg-ruby-dark',
  },
];

export function LandingPage() {
  useDocumentTitle('Cada estudo constrói seu legado');
  return (
    <div className="min-h-[100dvh] bg-night text-parchment">
      <header className="stone-bg sticky top-0 z-30 border-b-4 border-outline">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-3 px-3 py-2">
          <Link to="/" aria-label="Concurso Legacy — início" className="flex items-center gap-2">
            <Logo variant="brasao" decorative className="w-10" />
            <span className="font-display text-lg font-bold text-gold text-shadow-pixel sm:text-xl">
              Concurso Legacy
            </span>
          </Link>
          <nav aria-label="Acesso" className="flex gap-2">
            <PixelLinkButton to="/login" variant="ghost" size="sm">
              Entrar
            </PixelLinkButton>
            <PixelLinkButton to="/cadastro" variant="primary" size="sm">
              Criar conta
            </PixelLinkButton>
          </nav>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden border-b-4 border-outline" aria-labelledby="hero-title">
          <PixelScene className="absolute inset-0 h-full w-full" />
          <div
            className="absolute inset-0 bg-gradient-to-b from-night/30 via-night/20 to-night/80"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid max-w-[1240px] items-end gap-6 px-3 pt-10 pb-12 md:grid-cols-[1fr_auto] md:pt-16 md:pb-20">
            <div className="flex flex-col items-start gap-4">
              <StatusBadge tone="ai">Versão 0.1 · Fundação do Reino</StatusBadge>
              <h1 id="hero-title" className="sr-only">
                Concurso Legacy
              </h1>
              <Logo
                variant="horizontal"
                className="w-full max-w-[520px] drop-shadow-[6px_6px_0_rgba(0,0,0,0.45)]"
              />
              <p className="font-display text-2xl font-bold text-gold-light text-shadow-pixel sm:text-3xl">
                Cada estudo constrói seu legado.
              </p>
              <p className="max-w-xl bg-night/70 p-3 text-lg">
                Transforme o edital do seu concurso público em uma campanha de estudos personalizada — com
                inteligência artificial, fontes verificáveis e a alma de um RPG clássico.
              </p>
              <div className="flex flex-wrap gap-3">
                <PixelLinkButton to="/cadastro" variant="primary" size="lg" icon="shield">
                  Começar minha jornada
                </PixelLinkButton>
                <PixelLinkButton to="/login" variant="secondary" size="lg" icon="door">
                  Já tenho conta
                </PixelLinkButton>
              </div>
            </div>
            <div className="decor hidden items-end gap-4 md:flex" aria-hidden="true">
              <HeroSprite scale={7} className="anim-float" />
              <OracleSprite scale={6} />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1240px] px-3 py-12" aria-labelledby="como-funciona">
          <h2 id="como-funciona" className="mb-6 text-center text-3xl font-bold text-gold text-shadow-pixel">
            Como funciona a jornada
          </h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="frame frame-parchment flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center border-2 border-outline bg-gold font-display text-lg font-bold text-ink">
                    {i + 1}
                  </span>
                  <PixelIcon name={s.icon} size={32} />
                </div>
                <h3 className="text-xl font-bold">{s.title}</h3>
                <p className="text-ink-soft">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="stone-bg border-y-4 border-outline" aria-labelledby="recursos">
          <div className="mx-auto max-w-[1240px] px-3 py-12">
            <h2 id="recursos" className="mb-2 text-center text-3xl font-bold text-gold text-shadow-pixel">
              Sua preparação, do edital à posse
            </h2>
            <p className="mx-auto mb-6 max-w-2xl text-center text-muted">
              O Concurso Legacy está em construção. Os módulos abaixo serão liberados progressivamente, sempre
              com funcionalidades reais.
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {FEATURES.map((f) => (
                <article key={f.title} className="frame frame-gold flex gap-4">
                  <span
                    className={`flex h-16 w-16 shrink-0 items-center justify-center border-2 border-outline ${f.ribbon}`}
                  >
                    <PixelIcon name={f.icon} size={40} />
                  </span>
                  <div>
                    <h3 className="text-xl font-bold text-gold">{f.title}</h3>
                    <p>{f.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          className="mx-auto flex max-w-[900px] flex-col items-center gap-4 px-3 py-14 text-center"
          aria-labelledby="cta"
        >
          <OracleSprite scale={4} />
          <h2 id="cta" className="text-3xl font-bold text-gold text-shadow-pixel">
            O edital é o mapa. A preparação é a jornada.
          </h2>
          <PixelLinkButton to="/cadastro" variant="primary" size="lg" icon="flag">
            Criar minha conta
          </PixelLinkButton>
        </section>
      </main>

      <footer className="stone-bg border-t-4 border-outline">
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-3 px-3 py-6 sm:flex-row">
          <div className="flex items-center gap-2">
            <Logo variant="brasao" decorative className="w-10" />
            <div>
              <p className="font-display font-bold text-gold">Concurso Legacy</p>
              <p className="text-sm text-muted">Cada estudo constrói seu legado.</p>
            </div>
          </div>
          <nav aria-label="Rodapé" className="flex flex-wrap gap-4 text-sm">
            <Link to="/termos" className="underline underline-offset-4 hover:text-gold">
              Termos de Uso
            </Link>
            <Link to="/privacidade" className="underline underline-offset-4 hover:text-gold">
              Política de Privacidade
            </Link>
          </nav>
          <p className="text-sm text-muted">© {new Date().getFullYear()} Concurso Legacy</p>
        </div>
      </footer>
    </div>
  );
}
