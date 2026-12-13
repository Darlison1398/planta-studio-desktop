import { ArrowLeft, History, Save } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/IconButton';
import { useIsDirty, useProjectStore } from '@/stores/projectStore';
import { closeProject, saveProject } from './projectActions';
import { RevisionsDialog } from './RevisionsDialog';

const timeFormat = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' });

/** Estado da gravação, em palavras. */
export function SaveIndicator() {
  const status = useProjectStore((s) => s.saveStatus);
  const dirty = useIsDirty();

  let text = 'Sem alterações';
  let tone = 'text-muted';
  let title: string | undefined;
  if (status.kind === 'saving') text = 'Salvando…';
  else if (status.kind === 'error') {
    text = 'Erro ao salvar';
    tone = 'text-red-400';
    title = status.message;
  } else if (dirty) {
    text = 'Alterações não salvas';
    tone = 'text-amber-300';
  } else if (status.kind === 'saved') text = `Salvo às ${timeFormat.format(new Date(status.at))}`;

  return (
    <span role="status" title={title} className={`text-[11px] ${tone}`}>
      {text}
    </span>
  );
}

/** Na barra do editor: voltar aos projetos, nome do projeto, salvar e estado da gravação. */
export function ProjectHeader() {
  const project = useProjectStore((s) => s.project);
  const [leaving, setLeaving] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);
  if (!project) return null;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <IconButton
        label="Voltar aos projetos (salva antes)"
        icon={ArrowLeft}
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          void closeProject().finally(() => {
            setLeaving(false);
          });
        }}
      />
      <span className="max-w-64 truncate text-sm" title={project.name}>
        {project.name}
      </span>
      <IconButton label="Salvar (Ctrl+S)" icon={Save} onClick={() => void saveProject('manual')} />
      <IconButton
        label="Versões salvas"
        icon={History}
        onClick={() => {
          setShowRevisions(true);
        }}
      />
      <SaveIndicator />
      <RevisionsDialog open={showRevisions} onOpenChange={setShowRevisions} />
    </div>
  );
}
