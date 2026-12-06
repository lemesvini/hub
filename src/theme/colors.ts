export const colors = {
  // Sistema — papel e tinta
  papel: '#ECECEA', // fundo
  tinta: '#0F0F0F', // texto, botões
  tinta2: '#5E5E5C', // texto secundário
  tinta3: '#80807D', // só títulos ≥ 24px

  // Blocos — cartões, categorias, chips
  laranja: '#F26430', // única cor de destaque
  lavanda: '#B4A8FF',
  areia: '#D8CEC2',
  verde: '#19A85A',
  limao: '#EFF08A',
  rosa: '#F48AAE',
  mostarda: '#CC9514',
  ceu: '#9CC8EE',
} as const;

export type ColorName = keyof typeof colors;

// Cores de bloco (sem papel/tinta), pra sortear em cartões e botões.
export const blockColors: string[] = [
  colors.laranja,
  colors.lavanda,
  colors.areia,
  colors.verde,
  colors.limao,
  colors.rosa,
  colors.mostarda,
  colors.ceu,
];