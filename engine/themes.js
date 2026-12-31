/**
 * ArchForge Studio Aesthetic Systems (3 Calibrated Engineering & Guofeng Themes)
 */
export const ARCH_THEMES = {
  linear_blueprint: {
    id: 'linear_blueprint',
    name: 'Linear Dark Blueprint',
    shortName: '精密蓝图',
    isGuofeng: false,
    bg: '#0B0F17',
    dotColor: 'rgba(148, 163, 184, 0.16)',
    bandFill: 'rgba(30, 41, 59, 0.34)',
    bandStroke: 'rgba(148, 163, 184, 0.16)',
    cardFill: '#111827',
    cardStroke: 'rgba(148, 163, 184, 0.28)',
    ink: '#F8FAFC',
    inkSoft: '#94A3B8',
    muted: '#64748B',
    edgeStroke: '#64748B',
    edgeFeedback: '#F59E0B',
    pillFill: '#0F172A',
    pillStroke: 'rgba(148, 163, 184, 0.35)',
    pillText: '#CBD5E1',
    tierColors: {
      edge: '#38BDF8',
      client: '#38BDF8',
      app: '#818CF8',
      service: '#818CF8',
      queue: '#FBBF24',
      cache: '#FBBF24',
      worker: '#FBBF24',
      data: '#34D399',
      storage: '#34D399',
      external: '#A78BFA'
    },
    fontTitle: '"Inter", -apple-system, "PingFang SC", sans-serif',
    fontBody: '"Inter", -apple-system, "PingFang SC", sans-serif',
    fontMono: '"JetBrains Mono", Consolas, monospace'
  },

  swiss_spec: {
    id: 'swiss_spec',
    name: 'Swiss Tech Spec',
    shortName: '瑞士白皮书',
    isGuofeng: false,
    bg: '#F7F7F4',
    dotColor: 'rgba(17, 17, 17, 0.10)',
    bandFill: 'rgba(17, 17, 17, 0.03)',
    bandStroke: 'rgba(17, 17, 17, 0.14)',
    cardFill: '#FFFFFF',
    cardStroke: '#1E293B',
    ink: '#111111',
    inkSoft: '#475569',
    muted: '#64748B',
    edgeStroke: '#334155',
    edgeFeedback: '#D92B2B',
    pillFill: '#FFFFFF',
    pillStroke: '#CBD5E1',
    pillText: '#1E293B',
    tierColors: {
      edge: '#D92B2B',
      client: '#D92B2B',
      app: '#111111',
      service: '#111111',
      queue: '#B45309',
      cache: '#B45309',
      worker: '#B45309',
      data: '#0F766E',
      storage: '#0F766E',
      external: '#1D4ED8'
    },
    fontTitle: '"Inter", "Helvetica Neue", "PingFang SC", sans-serif',
    fontBody: '"Inter", "Helvetica Neue", "PingFang SC", sans-serif',
    fontMono: '"JetBrains Mono", Consolas, monospace'
  },

  guofeng_tupu: {
    id: 'guofeng_tupu',
    name: '五色观 · 宣纸图谱',
    shortName: '宣纸图谱',
    isGuofeng: true,
    bg: '#FBF9F4',
    dotColor: 'rgba(26, 28, 26, 0.08)',
    bandFill: 'rgba(244, 241, 235, 0.72)',
    bandStroke: 'rgba(26, 28, 26, 0.14)',
    cardFill: '#FBF9F4',
    cardStroke: 'rgba(26, 28, 26, 0.28)',
    ink: '#1A1C1A',
    inkSoft: '#4A504C',
    muted: '#7B807C',
    edgeStroke: '#4A504C',
    edgeFeedback: '#823B2A',
    pillFill: '#F4F1EB',
    pillStroke: 'rgba(26, 28, 26, 0.22)',
    pillText: '#1A1C1A',
    seal: '#823B2A',
    tierColors: {
      edge: '#2F5D73',
      client: '#2F5D73',
      app: '#2B463C',
      service: '#2B463C',
      queue: '#A57850',
      cache: '#A57850',
      worker: '#A57850',
      data: '#823B2A',
      storage: '#823B2A',
      external: '#3E6A64'
    },
    fontTitle: '"Noto Serif SC", "Songti SC", Georgia, serif',
    fontBody: '"PingFang SC", "Inter", -apple-system, sans-serif',
    fontMono: '"JetBrains Mono", Consolas, monospace'
  }
};

export function getArchTheme(id) {
  return ARCH_THEMES[id] || ARCH_THEMES.linear_blueprint;
}
