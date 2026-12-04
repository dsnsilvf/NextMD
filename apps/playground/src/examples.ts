const files = import.meta.glob('../../../examples/*.mdx2', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const titles: Record<string, string> = {
  'seg-01-calculadora-bloqueada': 'Segurança 1 · Calculadora travada até autorizar', 'seg-02-formulario-eventos-externos': 'Segurança 2 · Formulário que pede evento externo', 'seg-03-dashboard-transicoes': 'Segurança 3 · Dashboard com transições reativas',
  'seg-04-desenho-animado': 'Segurança 4 · Desenho vetorial com keyframes', 'seg-05-simulador-movimento': 'Segurança 5 · Simulador de movimento (agendador)', 'seg-06-jogo-da-velha': 'Segurança 6 · Jogo da velha local',
  'seg-07-carrossel-eventos': 'Segurança 7 · Carrossel com gestos e teclado', 'seg-08-permissoes-revogadas': 'Segurança 8 · Permissões revogadas em execução', 'seg-09-patch-capacidade-extra': 'Segurança 9 · Patch com capacidade extra',
  dashboard: 'Dashboard (métricas e gráficos)', calculator: 'Calculadora reativa', diagram: 'Diagrama vetorial', components: 'Componentes reutilizáveis',
  themed: 'Tema reativo e paleta', carousel: 'Carrossel com qualquer filho', simulator: 'Simulador vetorial interativo', 'form-events': 'Formulário com eventos (emit)', modules: 'Módulos virtuais',
  'button-states': 'Botões reativos (ícone, cor, loading, disabled)', 'external-states': 'Ações externas: idle/pending/success/error + concorrência', 'custom-params': 'Componentes com action e binding', 'forms-advanced': 'Formulários avançados e validação', 'multiselect': 'Seleção múltipla, combobox e grupos', 'controlled-modals': 'Modais, abas e gavetas controláveis', 'collections': 'Coleções dinâmicas (filtro, busca, agrupamento)', 'strict-tolerant': 'Validação strict × tolerante', 'service-orders': 'Protótipo: ordens de serviço (CRUD completo)',
  'markdown-mix': 'Markdown + componentes', todo: 'Lista dinâmica (@for)', errors: 'Diagnósticos de erros', streaming: 'Documento incompleto (streaming)',
};
export interface Example { id: string; title: string; source: string }
export const examples: Example[] = Object.entries(files)
  .map(([path, source]) => { const id = path.split('/').pop()!.replace('.mdx2', ''); return { id, title: titles[id] ?? id, source }; })
  .sort((a, b) => Object.keys(titles).indexOf(a.id) - Object.keys(titles).indexOf(b.id));
