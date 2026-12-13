import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useUiStore } from '@/stores/uiStore';
import { editorActions, shortcutText, type ActionGroup } from './actions';

const GROUPS: ActionGroup[] = [
  'Arquivo',
  'Ferramentas',
  'Edição',
  'Seleção',
  'Organização',
  'Visualização',
  'Ajuda',
];

/** Gestos de mouse (não são ações de teclado, mas o usuário precisa conhecê-los). */
const MOUSE_GESTURES: [string, string][] = [
  ['Roda do mouse', 'Zoom no cursor'],
  ['Espaço+arrastar · botão do meio', 'Mover a vista'],
  ['Shift+clique', 'Adicionar/remover da seleção'],
  ['Arrastar no vazio', 'Seleção por retângulo'],
  ['Alt ao arrastar', 'Mover sem encaixe na grade'],
  ['Botão direito', 'Menu de ações'],
  ['Parede: clique · duplo clique, Enter ou Esc', 'Desenhar / terminar a sequência'],
  ['Parede: digitar número + Enter', 'Parede com o comprimento digitado'],
  ['Parede: Shift / Alt', 'Travar em 45° / sem encaixe'],
  ['Porta/Janela: clique sobre a parede', 'Colocar (o lado do cursor define para onde abre)'],
  ['Ambiente: clique dentro das paredes', 'Criar ambiente ligado às paredes'],
  ['Ambiente: cliques fora · Enter/Esc', 'Polígono livre: fechar / cancelar'],
  ['Cota: 3 cliques · Shift · Esc', 'Início, fim, afastamento / alinhar / cancelar'],
  ['Móveis: R · Esc', 'Girar 90° / soltar o item'],
];

function Row({ keys, label }: { keys: string; label: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1 text-xs">
      <dt className="text-fg">{label}</dt>
      <dd className="shrink-0">
        <kbd className="whitespace-nowrap rounded border border-line bg-canvas px-1.5 py-0.5 font-sans text-[11px] text-muted">
          {keys}
        </kbd>
      </dd>
    </div>
  );
}

/** Lista de atalhos, gerada a partir das ações registradas. */
export function ShortcutsDialog() {
  const open = useUiStore((s) => s.isShortcutsOpen);
  const setOpen = useUiStore((s) => s.setShortcutsOpen);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[80vh] w-[560px] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-lg border border-line bg-panel p-5 shadow-2xl outline-none">
          <div className="mb-3 flex items-center justify-between">
            <Dialog.Title className="text-sm font-semibold">Atalhos de teclado</Dialog.Title>
            <Dialog.Close aria-label="Fechar" className="text-muted hover:text-fg">
              <X size={16} aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-4 text-xs text-muted">
            Enquanto um campo de texto está em edição, só Ctrl+S age (e confirma o campo antes de
            salvar).
          </Dialog.Description>
          <div className="grid grid-cols-2 gap-x-8 gap-y-4">
            {GROUPS.map((group) => (
              <section key={group} aria-label={group}>
                <h3 className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                  {group}
                </h3>
                <dl>
                  {editorActions
                    .filter((a) => a.group === group && a.keys.length > 0)
                    .map((a) => (
                      <Row key={a.id} label={a.label} keys={shortcutText(a)} />
                    ))}
                </dl>
              </section>
            ))}
            <section aria-label="Mouse">
              <h3 className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">
                Mouse
              </h3>
              <dl>
                {MOUSE_GESTURES.map(([keys, label]) => (
                  <Row key={label} label={label} keys={keys} />
                ))}
              </dl>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
