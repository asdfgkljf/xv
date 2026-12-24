export const THEME_PRESETS = [
  {
    id: 'aurora',
    label: '极光翡翠',
    swatch: ['#3ce8b5', '#ffd98a', '#7c5cff'],
    colors: {
      treePrimary: '#63f0c4',
      treeSecondary: '#ffd98a',
      accent: '#ff8ea3',
      auroraA: '#13e6a3',
      auroraB: '#6a38b8',
      ribbon: '#ffe4a8',
      star: '#ffe6ad',
    },
  },
  {
    id: 'rose',
    label: '玫瑰星河',
    swatch: ['#ff8fb8', '#ffd8a8', '#9f6cff'],
    colors: {
      treePrimary: '#ff96be',
      treeSecondary: '#ffe0b5',
      accent: '#c2a6ff',
      auroraA: '#f26ca7',
      auroraB: '#7a49c9',
      ribbon: '#ffd2e4',
      star: '#fff0cc',
    },
  },
  {
    id: 'ice',
    label: '冰蓝幻境',
    swatch: ['#72d8ff', '#e4f5ff', '#7d9bff'],
    colors: {
      treePrimary: '#7fdcff',
      treeSecondary: '#e8f7ff',
      accent: '#a29bff',
      auroraA: '#35c7ff',
      auroraB: '#4c65e0',
      ribbon: '#b8e8ff',
      star: '#eef7ff',
    },
  },
  {
    id: 'amber',
    label: '暖金烛夜',
    swatch: ['#ffcb6b', '#ff8269', '#a84f32'],
    colors: {
      treePrimary: '#ffd27d',
      treeSecondary: '#fff2cc',
      accent: '#ff6f61',
      auroraA: '#f5a642',
      auroraB: '#8e3557',
      ribbon: '#ffdfa0',
      star: '#fff3c4',
    },
  },
  {
    id: 'sakura',
    label: '暮樱极昼',
    swatch: ['#ffb8d2', '#95f2e6', '#b894ff'],
    colors: {
      treePrimary: '#ffc2d9',
      treeSecondary: '#b2fff1',
      accent: '#c4a6ff',
      auroraA: '#ff8fb8',
      auroraB: '#41b8d5',
      ribbon: '#ffe0ec',
      star: '#fff2dc',
    },
  },
]

export const DEFAULT_SETTINGS = {
  preset: 'aurora',
  particles: 9500,
  snowDensity: 1,
  ...THEME_PRESETS[0].colors,
}
