/**
 * Combinação de teclas. Letras e números usam `code` (posição física: Ctrl+Z funciona em
 * qualquer layout); símbolos usam `key` (o caractere: "?" ou "]" onde quer que estejam).
 */
export interface KeyCombo {
  code?: string;
  key?: string;
  ctrl?: boolean;
  /** 'any': aceita com ou sem Shift (símbolos que exigem Shift em alguns layouts). */
  shift?: boolean | 'any';
  alt?: boolean;
}

export interface KeyEventLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function matchesCombo(e: KeyEventLike, combo: KeyCombo): boolean {
  const keyMatches = combo.code ? e.code === combo.code : e.key === combo.key;
  if (!keyMatches) return false;
  // Cmd no macOS equivale a Ctrl.
  if (Boolean(combo.ctrl) !== (e.ctrlKey || e.metaKey)) return false;
  if (Boolean(combo.alt) !== e.altKey) return false;
  if (combo.shift !== 'any' && Boolean(combo.shift) !== e.shiftKey) return false;
  return true;
}

const KEY_LABELS: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'Esc',
  Delete: 'Delete',
  Backspace: 'Backspace',
  Space: 'Espaço',
  '-': '−',
};

function keyLabel(combo: KeyCombo): string {
  const raw = combo.code ?? combo.key ?? '';
  return KEY_LABELS[raw] ?? raw.replace(/^Key/, '').replace(/^Digit/, '');
}

/** Texto para exibir ao usuário: "Ctrl+Shift+Z", "Shift+1", "Esc". */
export function formatCombo(combo: KeyCombo): string {
  const parts: string[] = [];
  if (combo.ctrl) parts.push('Ctrl');
  if (combo.shift === true) parts.push('Shift');
  if (combo.alt) parts.push('Alt');
  parts.push(keyLabel(combo));
  return parts.join('+');
}
