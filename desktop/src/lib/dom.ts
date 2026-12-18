/** Teclas que um botão de rádio ou caixa de marcar usa (trocar a opção, marcar). */
const CHOICE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ']);

/**
 * True quando o evento vem de um campo que usa a tecla, onde atalhos do editor não devem agir:
 * campos de texto (qualquer tecla) e rádios/caixas de marcar (só setas e espaço — as outras teclas
 * seguem para o editor, como num botão). Sem `key`: só campos de texto.
 */
export function isTextInput(target: EventTarget | null, key?: string): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName)) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  if (target.type === 'radio' || target.type === 'checkbox') {
    return key !== undefined && CHOICE_KEYS.has(key);
  }
  return true;
}
