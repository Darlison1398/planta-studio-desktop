import { beforeEach, describe, expect, it } from 'vitest';
import { settingsChanged } from '@/domain/commands/commands';
import { createEmptyDocument } from '@/domain/model/document';
import { importImage } from '@/features/image-import/importImage';
import type { InMemoryProjectRepository } from '@/infrastructure/memory/InMemoryProjectRepository';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { isDirty, useProjectStore } from '@/stores/projectStore';
import { pngFile, resetWithMemoryProjects } from '@/test/projects';
import {
  closeProject,
  copyName,
  createProject,
  deleteProject,
  duplicateProject,
  listOpenProjectRevisions,
  loadProjectList,
  openProject,
  renameProject,
  restoreRevision,
  saveProject,
} from './projectActions';
import { asImage } from '@/test/elements';

let repo: InMemoryProjectRepository;
const project = () => useProjectStore.getState().project;
const docStore = () => useDocumentStore.getState();
const projects = () => useProjectStore.getState().projects ?? [];
const notifications = () => useNotificationStore.getState().notifications;

function changeGrid(gridMm: number) {
  docStore().execute(settingsChanged({ gridMm }, 'grade'));
}

describe('ações de projeto', () => {
  beforeEach(() => {
    repo = resetWithMemoryProjects();
  });

  it('criar abre o editor com documento vazio e nada a salvar', async () => {
    expect(await createProject('Casa')).toBe(true);
    expect(project()?.name).toBe('Casa');
    expect(docStore().document.id).toBe(project()?.id);
    expect(isDirty()).toBe(false);
  });

  it('salvar grava uma revisão e limpa o "não salvo"', async () => {
    await createProject('Casa');
    changeGrid(250);
    expect(isDirty()).toBe(true);
    expect(await saveProject('manual')).toBe(true);
    expect(isDirty()).toBe(false);
    expect(useProjectStore.getState().saveStatus.kind).toBe('saved');
    const revisions = await repo.listRevisions(project()?.id ?? '');
    expect(revisions.map((r) => r.kind)).toEqual(['manual', 'manual']);
  });

  it('voltar à tela inicial salva o que estava pendente', async () => {
    await createProject('Casa');
    const id = project()?.id ?? '';
    changeGrid(250);
    expect(await closeProject()).toBe(true);
    expect(project()).toBeNull();
    expect(projects().map((p) => p.name)).toEqual(['Casa']);

    await openProject(id);
    expect(docStore().document.settings.gridMm).toBe(250);
    expect(docStore().past).toEqual([]);
  });

  it('se salvar falha ao voltar, continua no editor e avisa', async () => {
    await createProject('Casa');
    changeGrid(250);
    await repo.deleteProject(project()?.id ?? '');
    expect(await closeProject()).toBe(false);
    expect(project()).not.toBeNull();
    expect(useProjectStore.getState().saveStatus.kind).toBe('error');
    expect(notifications().at(-1)?.title).toBe('Não foi possível salvar');
  });

  it('abrir recarrega as imagens do repositório', async () => {
    await createProject('Casa');
    await importImage(pngFile());
    await saveProject('manual');
    const id = project()?.id ?? '';
    await closeProject();
    expect(useAssetStore.getState().images).toEqual({});

    await openProject(id);
    const element = Object.values(docStore().document.elements)[0];
    expect(useAssetStore.getState().images[asImage(element).assetId]?.fileName).toBe('planta.png');
  });

  it('se a última versão estiver danificada, abre a anterior e avisa', async () => {
    await createProject('Casa');
    const id = project()?.id ?? '';
    changeGrid(250);
    await saveProject('manual');
    await closeProject();
    // Simula uma revisão danificada: documento com camada sem nome.
    const broken = { ...createEmptyDocument(id), layers: [] };
    await repo.saveDocument(broken, 'auto');

    expect(await openProject(id)).toBe(true);
    expect(docStore().document.settings.gridMm).toBe(250);
    expect(notifications().at(-1)?.title).toBe('A última versão salva estava danificada');
  });

  it('renomeia, duplica (com imagens) e exclui', async () => {
    await createProject('Casa');
    await importImage(pngFile());
    await saveProject('manual');
    const id = project()?.id ?? '';
    await closeProject();

    expect(await renameProject(id, 'Sobrado')).toBe(true);
    expect(projects().map((p) => p.name)).toEqual(['Sobrado']);

    const source = projects()[0];
    if (!source) throw new Error('sem projeto');
    expect(await duplicateProject(source)).toBe(true);
    const copy = projects().find((p) => p.name === 'Sobrado (cópia)');
    expect(copy).toBeDefined();
    await openProject(copy?.id ?? '');
    expect(docStore().document.id).toBe(copy?.id);
    expect(Object.keys(useAssetStore.getState().images)).toHaveLength(1);
    await closeProject();

    expect(await deleteProject(source)).toBe(true);
    expect(projects().map((p) => p.name)).toEqual(['Sobrado (cópia)']);
  });

  it('falhas viram notificação', async () => {
    await loadProjectList();
    expect(await openProject(crypto.randomUUID())).toBe(false);
    expect(notifications().at(-1)).toMatchObject({
      kind: 'error',
      title: 'Não foi possível abrir o projeto',
    });
    expect(await createProject('   ')).toBe(false);
  });

  it('nome da cópia respeita o limite de 200 caracteres', () => {
    expect(copyName('Casa')).toBe('Casa (cópia)');
    expect(Array.from(copyName('a'.repeat(200)))).toHaveLength(200);
  });
});

describe('versões salvas', () => {
  beforeEach(() => {
    repo = resetWithMemoryProjects();
  });

  it('restaurar traz a versão antiga, grava como nova e pode ser desfeito', async () => {
    await createProject('Casa');
    changeGrid(200);
    await saveProject('manual');
    changeGrid(500);
    await saveProject('auto');

    const revisions = (await listOpenProjectRevisions()) ?? [];
    expect(revisions).toHaveLength(3);
    const older = revisions[1];
    if (!older) throw new Error('sem versão');

    expect(await restoreRevision(older)).toBe(true);
    expect(docStore().document.settings.gridMm).toBe(200);
    expect(docStore().past.at(-1)?.label).toMatch(/^Restaurar versão de /);
    expect(isDirty()).toBe(false);
    expect((await listOpenProjectRevisions())?.map((r) => r.kind)).toEqual([
      'manual',
      'auto',
      'manual',
      'manual',
    ]);

    docStore().undo();
    expect(docStore().document.settings.gridMm).toBe(500);
  });
});
