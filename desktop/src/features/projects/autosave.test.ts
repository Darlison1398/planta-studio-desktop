import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsChanged } from '@/domain/commands/commands';
import type { InMemoryProjectRepository } from '@/infrastructure/memory/InMemoryProjectRepository';
import { useDocumentStore } from '@/stores/documentStore';
import { isDirty, useProjectStore } from '@/stores/projectStore';
import { resetWithMemoryProjects } from '@/test/projects';
import { AUTOSAVE_DELAY_MS, startAutosave } from './autosave';
import { createCloseDecider } from './closeGuard';
import { createProject, saveProject } from './projectActions';

let repo: InMemoryProjectRepository;
const projectId = () => useProjectStore.getState().project?.id ?? '';
const kinds = async () => (await repo.listRevisions(projectId())).map((r) => r.kind);
const change = (gridMm: number) => {
  useDocumentStore.getState().execute(settingsChanged({ gridMm }, 'grade'));
};

describe('salvamento automático', () => {
  let stop: () => void;

  beforeEach(async () => {
    repo = resetWithMemoryProjects();
    await createProject('Casa');
    vi.useFakeTimers();
    stop = startAutosave();
  });

  afterEach(() => {
    stop();
    vi.useRealTimers();
  });

  it(`grava ${String(AUTOSAVE_DELAY_MS)} ms depois da última alteração, uma vez só`, async () => {
    change(200);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 500);
    change(300); // reinicia a espera
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1);
    expect(await kinds()).toEqual(['manual']);

    await vi.advanceTimersByTimeAsync(1);
    expect(await kinds()).toEqual(['auto', 'manual']);
    expect(isDirty()).toBe(false);
  });

  it('parado, não grava mais', async () => {
    stop();
    change(200);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 2);
    expect(await kinds()).toEqual(['manual']);
  });
});

describe('fila de gravação', () => {
  beforeEach(async () => {
    repo = resetWithMemoryProjects();
    await createProject('Casa');
  });

  it('Ctrl+S durante uma gravação espera e grava depois, com o documento mais novo', async () => {
    change(200);
    const auto = saveProject('auto');
    change(300);
    const manual = saveProject('manual');
    expect(await Promise.all([auto, manual])).toEqual([true, true]);
    const [latest] = await repo.listRevisions(projectId());
    expect(latest?.kind).toBe('manual');
    expect(isDirty()).toBe(false);
  });

  it('automática pedida durante outra, sem nova alteração, não duplica', async () => {
    change(200);
    await Promise.all([saveProject('auto'), saveProject('auto')]);
    expect(await kinds()).toEqual(['auto', 'manual']);
  });
});

describe('ao fechar a janela', () => {
  beforeEach(async () => {
    repo = resetWithMemoryProjects();
    await createProject('Casa');
  });

  it('sem alterações, fecha direto', async () => {
    expect(await createCloseDecider()()).toBe(true);
    expect(await kinds()).toEqual(['manual']);
  });

  it('com alterações, salva antes de fechar', async () => {
    change(200);
    expect(await createCloseDecider()()).toBe(true);
    expect(await kinds()).toEqual(['auto', 'manual']);
  });

  it('se salvar falhar, segura a janela uma vez e avisa', async () => {
    change(200);
    const canClose = createCloseDecider(() => Promise.resolve(false));
    expect(await canClose()).toBe(false);
    expect(await canClose()).toBe(true);
  });
});
