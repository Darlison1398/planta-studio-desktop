import { Copy, FolderOpen, ImagePlus, Pencil, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { StatusBar } from '@/components/layout/StatusBar';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import type { ProjectSummary } from '@/domain/persistence/records';
import { createProjectFromImage } from '@/features/image-import/importImage';
import { IMAGE_ACCEPT } from '@/features/image-import/ImportImageButton';
import { useProjectStore } from '@/stores/projectStore';
import { DeleteProjectDialog } from './DeleteProjectDialog';
import {
  createProject,
  deleteProject,
  duplicateProject,
  formatDateTime,
  loadProjectList,
  openProject,
  renameProject,
} from './projectActions';
import { ProjectNameDialog } from './ProjectNameDialog';
import { projectServices } from './services';

/** Tela inicial: lista de projetos e criação. */
export function HomeScreen() {
  const projects = useProjectStore((s) => s.projects);
  const persistent = projectServices().repository.persistent;
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<ProjectSummary | null>(null);
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);

  useEffect(() => {
    void loadProjectList();
  }, []);

  /** Uma operação por vez: evita abrir dois projetos com cliques repetidos. */
  const whileBusy = async (task: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
      <header className="flex h-10 items-center border-b border-line bg-panel px-3">
        <span className="font-semibold">Planta Studio</span>
      </header>

      <main aria-label="Projetos" aria-busy={busy} className="overflow-auto">
        <div className="mx-auto max-w-3xl px-8 py-10">
          {!persistent && (
            <p
              role="note"
              className="mb-6 flex items-center gap-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              <TriangleAlert size={14} aria-hidden />
              Modo navegador: os projetos ficam só na memória e somem ao recarregar a página. Use o
              app desktop para salvar no computador.
            </p>
          )}

          <div className="mb-4 flex items-center justify-between">
            <h1 className="text-base font-semibold">Projetos</h1>
            <div className="flex gap-2">
              <Button icon={ImagePlus} disabled={busy} onClick={() => fileRef.current?.click()}>
                Novo a partir de imagem
              </Button>
              <Button
                variant="primary"
                icon={Plus}
                disabled={busy}
                onClick={() => {
                  setCreating(true);
                }}
              >
                Novo projeto
              </Button>
            </div>
          </div>

          {projects === null && <p className="text-xs text-muted">Carregando projetos…</p>}
          {projects?.length === 0 && (
            <p className="rounded border border-dashed border-line px-4 py-10 text-center text-xs text-muted">
              Nenhum projeto ainda. Crie um novo ou comece a partir da imagem de uma planta.
            </p>
          )}
          {projects && projects.length > 0 && (
            <ul
              aria-label="Projetos salvos"
              className="divide-y divide-line rounded border border-line"
            >
              {projects.map((project) => (
                <li
                  key={project.id}
                  aria-label={project.name}
                  className="group flex items-center gap-2 px-2 hover:bg-hover/50"
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void whileBusy(() => openProject(project.id))}
                    className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-2 text-left focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <FolderOpen size={16} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{project.name}</span>
                      <span className="block text-[11px] text-muted">
                        Alterado em {formatDateTime(project.updatedAt)}
                      </span>
                    </span>
                  </button>
                  <div className="flex opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                    <IconButton
                      label={`Renomear ${project.name}`}
                      icon={Pencil}
                      disabled={busy}
                      onClick={() => {
                        setRenaming(project);
                      }}
                    />
                    <IconButton
                      label={`Duplicar ${project.name}`}
                      icon={Copy}
                      disabled={busy}
                      onClick={() => void whileBusy(() => duplicateProject(project))}
                    />
                    <IconButton
                      label={`Excluir ${project.name}`}
                      icon={Trash2}
                      disabled={busy}
                      onClick={() => {
                        setDeleting(project);
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>

      <StatusBar />

      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_ACCEPT}
        hidden
        data-testid="home-image-file-input"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void whileBusy(() => createProjectFromImage(file));
        }}
      />
      <ProjectNameDialog
        open={creating}
        onOpenChange={setCreating}
        title="Novo projeto"
        confirmLabel="Criar"
        initialName="Novo projeto"
        onConfirm={createProject}
      />
      <ProjectNameDialog
        open={renaming !== null}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
        title="Renomear projeto"
        confirmLabel="Renomear"
        initialName={renaming?.name ?? ''}
        onConfirm={(name) => (renaming ? renameProject(renaming.id, name) : Promise.resolve(false))}
      />
      <DeleteProjectDialog
        project={deleting}
        onCancel={() => {
          setDeleting(null);
        }}
        onConfirm={(project) => {
          setDeleting(null);
          void whileBusy(() => deleteProject(project));
        }}
      />
    </div>
  );
}
