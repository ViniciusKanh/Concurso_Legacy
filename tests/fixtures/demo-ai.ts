/**
 * Respostas simuladas da Gemini para testes e para a conta fictícia das capturas de documentação.
 * Conteúdo jurídico verificado (Lei 4.717/1965, art. 2º; doutrina majoritária sobre atributos).
 */

const STRUCTURE = (n: number) => {
  const all = Array.from({ length: n }, (_, i) => i + 1);
  const half = Math.max(1, Math.ceil(n / 2));
  return {
    modules: [
      {
        title: 'Módulo 1 – Fundamentos',
        summary: 'Conceitos de base e vocabulário da disciplina.',
        lessons: [
          {
            title: 'Conceito e Fundamentos',
            topics: all.slice(0, Math.max(1, Math.ceil(half / 2))),
            objectives: ['Identificar os conceitos centrais', 'Diferenciar institutos semelhantes'],
            prerequisites: [],
            durationMin: 50,
            plan: [
              {
                kind: 'introducao',
                title: 'Introdução e Contextualização',
                description: 'Importância do tema e relação com o edital.',
                minutes: 5,
              },
              {
                kind: 'teoria',
                title: 'Conteúdo Teórico',
                description: 'Estudo detalhado dos conceitos.',
                minutes: 20,
              },
              {
                kind: 'exemplos',
                title: 'Exemplos e Aplicações',
                description: 'Casos práticos e jurisprudência.',
                minutes: 10,
              },
              {
                kind: 'video',
                title: 'Videoaula Recomendada',
                description: 'Aprofundamento em vídeo selecionado.',
                minutes: 5,
              },
              {
                kind: 'exercicios',
                title: 'Exercícios Guiados',
                description: 'Questões comentadas no estilo da banca.',
                minutes: 5,
              },
              {
                kind: 'avaliacao',
                title: 'Avaliação da Aula',
                description: 'Prova com 10 questões de múltipla escolha.',
                minutes: 5,
              },
            ],
          },
          {
            title: 'Elementos e Requisitos',
            topics: all.slice(Math.max(1, Math.ceil(half / 2)), half),
            objectives: ['Reconhecer os elementos', 'Aplicar em questões'],
            prerequisites: ['Conceito e Fundamentos'],
            durationMin: 60,
            plan: [],
          },
        ],
      },
      {
        title: 'Módulo 2 – Aprofundamento',
        summary: 'Temas cobrados com mais detalhe pela banca.',
        lessons: [
          {
            title: 'Atributos e Classificação',
            // deixa o último tópico de fora para exercitar a cobertura determinística
            topics: all.slice(half, Math.max(half, n - 1)),
            objectives: ['Classificar corretamente', 'Evitar pegadinhas'],
            prerequisites: ['Elementos e Requisitos'],
            durationMin: 45,
            plan: [],
          },
        ],
      },
    ],
  };
};

export const LESSON = {
  intro:
    'Bem-vindo(a) à aula! Hoje vamos estudar o conceito de ato administrativo, seus elementos e atributos. Ao final, você resolverá questões no estilo da banca e fixará os pontos mais cobrados.',
  context:
    'O ato administrativo é a principal forma de **manifestação da Administração Pública**. Compreender seus elementos e atributos é indispensável para entender anulação, revogação e controle judicial — temas recorrentes em provas.',
  sections: [
    {
      heading: 'Conceito de Ato Administrativo',
      body: 'O ato administrativo é a **manifestação unilateral de vontade da Administração Pública**, praticada no exercício da função administrativa, que tem por fim imediato **produzir efeitos jurídicos** (criar, modificar, extinguir ou declarar direitos) sob regime de **direito público**.\n\nNão se confunde com os *atos da Administração* em sentido amplo, que incluem também atos regidos pelo direito privado (como a locação de um imóvel) e atos materiais (como a pavimentação de uma rua).',
    },
    {
      heading: 'Elementos (requisitos) do ato',
      body: 'A Lei nº 4.717/1965 (Lei da Ação Popular), em seu art. 2º, permite identificar os cinco elementos clássicos:\n\n- **Competência**: atribuição legal do agente para praticar o ato.\n- **Finalidade**: o interesse público que a lei quer alcançar; o desvio gera **desvio de finalidade**.\n- **Forma**: o modo de exteriorização, em regra escrita.\n- **Motivo**: a situação de fato e de direito que autoriza o ato.\n- **Objeto**: o efeito jurídico imediato produzido.\n\nCompetência, finalidade e forma são, em regra, **vinculados**; motivo e objeto podem ser **discricionários** — é o chamado *mérito administrativo*.',
    },
    {
      heading: 'Atributos do ato administrativo',
      body: 'Os atributos diferenciam o ato administrativo dos atos privados:\n\n- **Presunção de legitimidade e veracidade**: o ato presume-se conforme a lei e os fatos alegados verdadeiros, até prova em contrário (presunção relativa).\n- **Imperatividade**: impõe obrigações a terceiros independentemente de concordância.\n- **Autoexecutoriedade**: a Administração executa suas decisões sem precisar do Judiciário, quando a lei autoriza ou em situação urgente.\n- **Tipicidade**: o ato deve corresponder a figuras previamente definidas em lei.\n\nNem todo ato possui todos os atributos: a imperatividade, por exemplo, não está presente em atos enunciativos, como certidões.',
    },
    {
      heading: 'Vinculação e discricionariedade',
      body: 'No **ato vinculado**, a lei define todos os elementos e não deixa margem de escolha (ex.: concessão de aposentadoria compulsória). No **ato discricionário**, a lei permite juízo de **conveniência e oportunidade** quanto ao motivo e ao objeto (ex.: autorização de uso de bem público).\n\nO Judiciário controla a **legalidade** de ambos, mas não substitui o mérito administrativo pela sua própria escolha.',
    },
  ],
  definition: {
    term: 'Ato administrativo',
    text: 'Toda manifestação unilateral de vontade da Administração Pública que, agindo nessa qualidade, tenha por fim imediato adquirir, resguardar, transferir, modificar, extinguir e declarar direitos, ou impor obrigações aos administrados ou a si própria.',
    source: 'Hely Lopes Meirelles, Direito Administrativo Brasileiro',
  },
  keyPoints: [
    'É unilateral, pois decorre da vontade da Administração.',
    'É praticado por agente público competente.',
    'Busca atender ao interesse público.',
    'Produz efeitos jurídicos (cria, modifica, extingue ou declara direitos).',
    'Submete-se ao regime jurídico-administrativo.',
  ],
  diagram: {
    title: 'Elementos do Ato Administrativo',
    items: [
      { label: 'Competência', description: 'Quem pode praticar' },
      { label: 'Finalidade', description: 'Interesse público' },
      { label: 'Forma', description: 'Como se exterioriza' },
      { label: 'Motivo', description: 'Por que é praticado' },
      { label: 'Objeto', description: 'Efeito jurídico' },
    ],
  },
  examples: [
    {
      title: 'Multa de trânsito',
      body: 'Ato **imperativo** e **autoexecutório** quanto à lavratura do auto; a cobrança forçada, porém, depende de execução fiscal.',
    },
    {
      title: 'Nomeação de servidor aprovado',
      body: 'Ato **vinculado** quando há direito subjetivo à nomeação dentro do número de vagas (STF, RE 598.099).',
    },
  ],
  counterexamples: [
    {
      title: 'Contrato de locação de imóvel pela Administração',
      body: 'É ato da Administração regido predominantemente pelo **direito privado**, não um ato administrativo típico.',
    },
  ],
  comparison: {
    title: 'Anulação × Revogação',
    headers: ['Critério', 'Anulação', 'Revogação'],
    rows: [
      ['Motivo', 'Ilegalidade', 'Conveniência e oportunidade'],
      ['Quem pode', 'Administração ou Judiciário', 'Somente a Administração'],
      ['Efeitos', 'Retroativos (ex tunc), em regra', 'Prospectivos (ex nunc)'],
    ],
  },
  guided: [
    {
      question:
        'Um agente pratica ato dentro de suas atribuições, mas com o fim de perseguir um desafeto. Qual elemento está viciado?',
      steps: [
        'Verifique se o agente tinha atribuição: sim, competência ok.',
        'Pergunte qual interesse foi buscado: pessoal, não público.',
        'O vício está no fim do ato.',
      ],
      answer: 'Finalidade — desvio de finalidade (desvio de poder).',
    },
  ],
  mistakes: [
    'Confundir motivo (pressuposto de fato e de direito) com motivação (exposição escrita dos motivos).',
    'Achar que a presunção de legitimidade é absoluta: ela é relativa (juris tantum).',
    'Afirmar que todo ato tem autoexecutoriedade.',
  ],
  examImportance:
    'A banca costuma cobrar o conceito, os elementos e os atributos dos atos administrativos, além de situações práticas que envolvem anulação e revogação.',
  summary: [
    'Ato administrativo: manifestação unilateral da Administração sob regime de direito público.',
    'Elementos: competência, finalidade, forma, motivo e objeto (Lei 4.717/1965, art. 2º).',
    'Mérito administrativo: motivo e objeto nos atos discricionários.',
    'Atributos: presunção de legitimidade, imperatividade, autoexecutoriedade e tipicidade.',
    'Anulação por ilegalidade; revogação por conveniência e oportunidade.',
  ],
  flashcards: [
    {
      front: 'Quais são os cinco elementos do ato administrativo?',
      back: 'Competência, finalidade, forma, motivo e objeto.',
    },
    {
      front: 'A presunção de legitimidade é absoluta?',
      back: 'Não. É relativa (juris tantum), admite prova em contrário.',
    },
    {
      front: 'Qual a diferença entre motivo e motivação?',
      back: 'Motivo é o pressuposto de fato e de direito; motivação é a exposição dos motivos.',
    },
    {
      front: 'Quem pode revogar um ato administrativo?',
      back: 'Somente a própria Administração, por conveniência e oportunidade.',
    },
    { front: 'Qual atributo dispensa o Judiciário para executar o ato?', back: 'A autoexecutoriedade.' },
    {
      front: 'Quais elementos compõem o mérito administrativo?',
      back: 'Motivo e objeto, nos atos discricionários.',
    },
  ],
  references: [
    { title: 'Lei nº 4.717/1965, art. 2º', detail: 'Lei da Ação Popular — vícios dos elementos do ato.' },
    {
      title: 'Lei nº 9.784/1999',
      detail: 'Processo administrativo federal; anulação e revogação (arts. 53 a 55).',
    },
    { title: 'Súmula 473 do STF', detail: 'Autotutela: anular atos ilegais e revogar por conveniência.' },
  ],
  videoQuery: 'atos administrativos elementos atributos concurso',
};

/** Materiais do Estúdio (Professor v3) da aula de demonstração, com conteúdo jurídico verificado. */
export const STUDIO = {
  hook: 'Um fiscal municipal interdita um restaurante sem ordem judicial. Ele pode fazer isso? Qual característica do ato administrativo permite essa atuação?',
  checkpoints: [
    {
      section: 1,
      question: 'A locação de um imóvel pela Administração é um ato administrativo?',
      answer:
        'Não. É um ato da Administração regido pelo direito privado; o ato administrativo exige regime de direito público.',
    },
    {
      section: 2,
      question: 'Quais elementos do ato são, em regra, vinculados?',
      answer: 'Competência, finalidade e forma.',
    },
    {
      section: 3,
      question: 'Uma certidão possui o atributo da imperatividade?',
      answer: 'Não. Atos enunciativos, como certidões, não impõem obrigações a terceiros.',
    },
    {
      section: 4,
      question: 'O Judiciário pode revogar um ato discricionário do Executivo?',
      answer:
        'Não. Ele controla a legalidade; a revogação por conveniência e oportunidade cabe à própria Administração.',
    },
  ],
  mnemonics: [
    { name: 'COFIFOMOB', text: 'Elementos do ato: COmpetência, FInalidade, FOrma, MOtivo e OBjeto.' },
    {
      name: 'PATI',
      text: 'Atributos: Presunção de legitimidade, Autoexecutoriedade, Tipicidade e Imperatividade.',
    },
  ],
  feynman: {
    prompt: 'Explique a diferença entre ato vinculado e ato discricionário usando um exemplo do dia a dia.',
    modelAnswer:
      'No ato vinculado a lei já decidiu tudo: preenchidos os requisitos, o agente é obrigado a praticar o ato daquele jeito (como a aposentadoria compulsória). No discricionário a lei deixa uma margem de escolha sobre o motivo e o objeto, decidida por conveniência e oportunidade (como autorizar o uso de uma praça para um evento). O Judiciário controla a legalidade dos dois, mas não troca a escolha do administrador pela dele.',
  },
  connections: [
    {
      topic: 'Poder de polícia',
      note: 'A autoexecutoriedade explica a interdição sem ordem judicial do desafio inicial.',
    },
    {
      topic: 'Controle da Administração',
      note: 'Súmula 473 do STF: anular atos ilegais e revogar por conveniência.',
    },
    {
      topic: 'Processo administrativo (Lei 9.784/1999)',
      note: 'O art. 54 fixa prazo para anular atos favoráveis ao administrado.',
    },
  ],
  mindMap: {
    root: 'Ato administrativo',
    branches: [
      {
        label: 'Conceito',
        children: [
          { label: 'Manifestação unilateral', children: [] },
          { label: 'Regime de direito público', children: [] },
          { label: 'Produz efeitos jurídicos', children: [] },
        ],
      },
      {
        label: 'Elementos',
        children: [
          { label: 'Competência', children: [{ label: 'vinculado' }] },
          { label: 'Finalidade', children: [{ label: 'vinculado' }] },
          { label: 'Forma', children: [{ label: 'vinculado' }] },
          { label: 'Motivo', children: [{ label: 'pode ser discricionário' }] },
          { label: 'Objeto', children: [{ label: 'pode ser discricionário' }] },
        ],
      },
      {
        label: 'Atributos',
        children: [
          { label: 'Presunção de legitimidade', children: [{ label: 'relativa' }] },
          { label: 'Imperatividade', children: [] },
          { label: 'Autoexecutoriedade', children: [] },
          { label: 'Tipicidade', children: [] },
        ],
      },
      {
        label: 'Vinculado × discricionário',
        children: [
          { label: 'Vinculado: sem escolha', children: [] },
          { label: 'Discricionário: mérito', children: [{ label: 'motivo' }, { label: 'objeto' }] },
        ],
      },
      {
        label: 'Extinção',
        children: [
          { label: 'Anulação', children: [{ label: 'ilegalidade' }, { label: 'efeitos ex tunc' }] },
          { label: 'Revogação', children: [{ label: 'conveniência' }, { label: 'efeitos ex nunc' }] },
        ],
      },
    ],
  },
  infographic: {
    title: 'Ato administrativo em um minuto',
    headline:
      'Manifestação unilateral da Administração, sob regime de direito público, que produz efeitos jurídicos.',
    blocks: [
      {
        kind: 'conceito',
        title: 'Cinco elementos',
        text: 'Competência, finalidade, forma, motivo e objeto (Lei 4.717/1965, art. 2º).',
        value: '',
      },
      {
        kind: 'alerta',
        title: 'Mérito administrativo',
        text: 'Só existe nos atos discricionários: motivo e objeto.',
        value: '',
      },
      {
        kind: 'dica',
        title: 'Atributos (PATI)',
        text: 'Presunção de legitimidade, autoexecutoriedade, tipicidade e imperatividade.',
        value: '',
      },
      {
        kind: 'comparacao',
        title: 'Anulação × revogação',
        text: 'Ilegalidade e efeitos ex tunc × conveniência e efeitos ex nunc.',
        value: '',
      },
      {
        kind: 'numero',
        title: 'Prazo para anular atos favoráveis',
        text: 'Lei 9.784/1999, art. 54, salvo comprovada má-fé.',
        value: '5 anos',
      },
      {
        kind: 'alerta',
        title: 'Controle judicial',
        text: 'O Judiciário anula atos ilegais, mas não revoga atos de outro Poder.',
        value: '',
      },
    ],
  },
};

/** Resposta do Professor v3: a aula completa já com os materiais do Estúdio. */
export const LESSON_V3 = {
  ...LESSON,
  ...STUDIO,
  sections: LESSON.sections.map((sec, i) => {
    const cp = STUDIO.checkpoints.find((c) => c.section === i + 1);
    return cp ? { ...sec, checkpoint: { question: cp.question, answer: cp.answer } } : sec;
  }),
};

const Q = (
  stem: string,
  options: string[],
  correct: number,
  explanation: string,
  topic: string,
  difficulty = 'media',
) => ({
  stem,
  options,
  correct,
  explanation,
  distractors: options.map((_, i) =>
    i === correct ? 'Correta.' : 'Incorreta: contraria o conceito estudado.',
  ),
  tip: 'A banca costuma explorar a diferença entre elementos vinculados e discricionários.',
  difficulty,
  topic,
});

export const QUIZ = {
  questions: [
    Q(
      'Qual princípio exige que o agente público atue somente conforme a lei?',
      ['Publicidade', 'Eficiência', 'Legalidade', 'Impessoalidade', 'Moralidade'],
      2,
      'Pela legalidade, a Administração só pode agir conforme a lei.',
      'Princípios',
      'facil',
    ),
    Q(
      'São elementos clássicos do ato administrativo, segundo a Lei 4.717/1965:',
      [
        'Competência, finalidade, forma, motivo e objeto',
        'Competência, publicidade, forma, motivo e conteúdo',
        'Sujeito, finalidade, causa, motivo e objeto',
        'Competência, eficiência, forma, motivo e objeto',
        'Agente, vontade, forma, causa e efeito',
      ],
      0,
      'O art. 2º da Lei 4.717/1965 permite extrair os cinco elementos.',
      'Elementos',
      'facil',
    ),
    Q(
      'A revogação de um ato administrativo válido decorre de:',
      [
        'Ilegalidade',
        'Conveniência e oportunidade',
        'Decisão judicial',
        'Vício de competência',
        'Prescrição',
      ],
      1,
      'A revogação incide sobre atos válidos, por mérito.',
      'Revogação',
    ),
    Q(
      'Assinale o ato administrativo tipicamente discricionário:',
      [
        'Aposentadoria compulsória',
        'Licença para construir',
        'Autorização de uso de bem público',
        'Concessão de licença-maternidade',
        'Nomeação em cargo de provimento efetivo dentro das vagas',
      ],
      2,
      'A autorização de uso é precária e discricionária.',
      'Discricionariedade',
    ),
    Q(
      'A presunção de legitimidade dos atos administrativos é:',
      ['Absoluta', 'Relativa', 'Inexistente', 'Aplicável só a atos vinculados', 'Restrita a atos normativos'],
      1,
      'Admite prova em contrário (juris tantum).',
      'Atributos',
      'facil',
    ),
    Q(
      'O desvio de finalidade é vício relativo ao elemento:',
      ['Competência', 'Forma', 'Motivo', 'Finalidade', 'Objeto'],
      3,
      'O agente busca fim diverso do interesse público previsto em lei.',
      'Elementos',
    ),
    Q(
      'Qual atributo NÃO está presente em certidões e atestados?',
      ['Presunção de legitimidade', 'Imperatividade', 'Tipicidade', 'Veracidade', 'Legalidade'],
      1,
      'Atos enunciativos não impõem obrigações a terceiros.',
      'Atributos',
      'dificil',
    ),
    Q(
      'Sobre a anulação de atos administrativos, é correto afirmar:',
      [
        'Só o Judiciário pode anular',
        'Produz efeitos, em regra, retroativos',
        'Decorre de conveniência',
        'Atinge apenas atos discricionários',
        'Exige indenização sempre',
      ],
      1,
      'A anulação, em regra, opera ex tunc.',
      'Anulação',
    ),
    Q(
      'O mérito administrativo reside, em regra, nos elementos:',
      [
        'Competência e forma',
        'Finalidade e forma',
        'Motivo e objeto',
        'Competência e objeto',
        'Forma e motivo',
      ],
      2,
      'Motivo e objeto podem envolver juízo de conveniência.',
      'Discricionariedade',
    ),
    Q(
      'É requisito de validade do ato administrativo:',
      [
        'Assinatura do Presidente',
        'Competência do agente',
        'Publicação no DOU sempre',
        'Homologação judicial',
        'Consulta pública',
      ],
      1,
      'Sem competência, o ato é inválido.',
      'Elementos',
      'facil',
    ),
  ],
};

function answerFor(prompt: string): string {
  if (prompt.includes('Você é o Pedagogo')) {
    const n = (prompt.match(/^\d+\. /gm) ?? []).length;
    return JSON.stringify(STRUCTURE(Math.max(1, n)));
  }
  if (prompt.includes('Você é o Professor') && prompt.includes('JÁ ESTÁ ESCRITA'))
    return JSON.stringify(STUDIO);
  if (prompt.includes('Você é o Professor')) return JSON.stringify(LESSON_V3);
  if (prompt.includes('Você é o Examinador')) return JSON.stringify(QUIZ);
  if (prompt.includes('Você é o Analista') && prompt.includes('transcrever as questões'))
    return JSON.stringify(importFor(prompt));
  if (prompt.includes('Você é o Analista')) return JSON.stringify(analysisFor(prompt));
  if (prompt.includes('Você é o Revisor'))
    // Relatos que mencionam "gabarito errado" são confirmados; os demais, rejeitados.
    return JSON.stringify(
      /Relato do estudante:[^\n]*gabarito errado/i.test(prompt)
        ? {
            verdict: 'incorreta',
            // uma alternativa diferente da cadastrada
            correctIndex: ('ABCDE'.indexOf(/Gabarito cadastrado: ([A-E])/.exec(prompt)?.[1] ?? 'A') + 1) % 5,
            explanation: 'A alternativa A é a correta segundo a Lei 9.784/1999.',
            confidence: 'alta',
          }
        : {
            verdict: 'correta',
            correctIndex: null,
            explanation: 'O gabarito está correto: competência é elemento do ato.',
            confidence: 'alta',
          },
    );
  return '{}';
}

/** fetch simulado que responde como a Gemini conforme o papel no prompt. */
export function fakeGeminiAcademia(calls: string[] = []): typeof fetch {
  return (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    type Body = { contents?: Array<{ parts: Array<{ text?: string }> }> };
    let body: Body;
    try {
      body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Body) : {};
    } catch {
      body = {}; // upload binário do File API
    }
    const prompt = body.contents?.[0]?.parts.map((p) => p.text ?? '').join('') ?? '';
    calls.push(prompt.slice(0, 40));
    if (url.endsWith('/upload/v1beta/files'))
      return new Response('{}', { headers: { 'x-goog-upload-url': 'https://upload.example/prova' } });
    if (url.startsWith('https://upload.example/'))
      return new Response(
        JSON.stringify({
          file: {
            name: 'files/prova1',
            uri: 'https://g/files/prova1',
            mimeType: 'application/pdf',
            state: 'ACTIVE',
          },
        }),
      );
    if (init?.method === 'DELETE') return new Response('{}');
    if (url.includes(':generateContent'))
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: answerFor(prompt) }] }, finishReason: 'STOP' }],
        }),
      );
    return new Response('{}', { status: 404 });
  }) as unknown as typeof fetch;
}

let examSeq = 0;
/** Classificação simulada de uma prova: usa as disciplinas listadas no prompt (ano muda a cada prova). */
function analysisFor(prompt: string) {
  const subjects = [...prompt.matchAll(/^- ([^:\n]+):/gm)].map((m) => m[1]!.trim());
  const year = 2021 + (examSeq++ % 4);
  const first = subjects.find((x) => /administrativo/i.test(x)) ?? subjects[0] ?? 'Direito Administrativo';
  const second = subjects.find((x) => /portuguesa/i.test(x)) ?? subjects.find((x) => x !== first) ?? first;
  const questions = [
    ...Array.from({ length: 6 }, (_, i) => ({
      n: i + 1,
      subject: first,
      topic: i < 3 ? 'Atos administrativos' : 'Licitações',
      difficulty: i % 3 === 0 ? 'dificil' : 'media',
      annulled: false,
    })),
    ...Array.from({ length: 3 }, (_, i) => ({
      n: 7 + i,
      subject: second,
      topic: 'Crase',
      difficulty: 'facil',
      annulled: false,
    })),
    { n: 10, subject: 'Outra', topic: 'Atualidades', difficulty: 'media', annulled: false },
    { n: 11, subject: first, topic: 'Poderes', difficulty: 'media', annulled: true },
  ];
  // provas mais recentes cobram mais "Licitações" (para exercitar a tendência)
  if (year >= 2023)
    questions.push({ n: 12, subject: first, topic: 'Licitações', difficulty: 'media', annulled: false });
  return { year, board: 'Cebraspe', agency: 'TRF', position: 'Analista', warning: '', questions };
}

/** Transcrição simulada (modo importação): 4 questões de Direito Administrativo, 1 Certo/Errado, 1 com imagem. */
function importFor(prompt: string) {
  const base = analysisFor(prompt);
  const first = base.questions[0]!.subject;
  const q = (n: number, extra: Record<string, unknown>) => ({
    n,
    subject: first,
    topic: 'Atos administrativos',
    difficulty: 'media',
    annulled: false,
    stem: `Sobre os atos administrativos, assinale a alternativa correta (questão ${n}).`,
    options: ['Opção um', 'Opção dois', 'Opção três', 'Opção quatro', 'Opção cinco'],
    answerFromDocument: null,
    needsImage: false,
    ...extra,
  });
  return {
    ...base,
    questions: [
      q(1, {}),
      q(2, {}),
      q(3, {
        options: ['Certo', 'Errado'],
        stem: 'A competência é elemento vinculado do ato administrativo.',
      }),
      q(4, { needsImage: true }),
      q(5, { annulled: true }),
      q(6, { subject: 'Outra' }),
    ],
  };
}
