import { beforeEach, describe, expect, it } from 'vitest';
import { parseDocument } from '@/domain/model/document';
import { createProject } from '@/features/projects/projectActions';
import type { InMemoryProjectRepository } from '@/infrastructure/memory/InMemoryProjectRepository';
import { useAssetStore } from '@/stores/assetStore';
import { useDocumentStore } from '@/stores/documentStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useProjectStore } from '@/stores/projectStore';
import { useViewportStore } from '@/stores/viewportStore';
import { pngFile, resetWithMemoryProjects } from '@/test/projects';
import { createProjectFromImage, importImage } from './importImage';
import { asImage } from '@/test/elements';

const doc = () => useDocumentStore.getState().document;
const projectId = () => useProjectStore.getState().project?.id ?? '';
let repo: InMemoryProjectRepository;

describe('importImage', () => {
  beforeEach(async () => {
    repo = resetWithMemoryProjects();
    await createProject('Casa');
    useNotificationStore.setState({ notifications: [] });
  });

  it('cria camada própria com a imagem centralizada e escala provisória', async () => {
    expect(await importImage(pngFile())).toBe(true);

    expect(parseDocument(doc()).ok).toBe(true);
    expect(doc().layers.map((l) => l.name)).toEqual(['Camada 1', 'planta.png']);
    const [elementId] = doc().layers[1]?.elementIds ?? [];
    const element = elementId ? doc().elements[elementId] : undefined;
    expect(element).toMatchObject({
      type: 'image',
      widthMm: 15_000,
      heightMm: 10_000,
      transform: { x: 0, y: 0, rotationDeg: 0 },
    });
    expect(useAssetStore.getState().images[asImage(element).assetId]).toMatchObject({
      fileName: 'planta.png',
      widthPx: 1500,
    });
    expect(useNotificationStore.getState().notifications[0]?.kind).toBe('success');
  });

  it('guarda o arquivo original no projeto', async () => {
    await importImage(pngFile());
    const [asset] = await repo.listAssets(projectId());
    const element = Object.values(doc().elements)[0];
    expect(asset?.id).toBe(asImage(element).assetId);
    expect(asset).toMatchObject({ fileName: 'planta.png', widthPx: 1500, mime: 'image/png' });
  });

  it('o mesmo arquivo importado de novo reaproveita a imagem guardada', async () => {
    await importImage(pngFile());
    await importImage(pngFile('outro-nome.png'));
    const ids = Object.values(doc().elements).map((e) => asImage(e).assetId);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(1);
    expect(await repo.listAssets(projectId())).toHaveLength(1);
  });

  it('enquadra a imagem importada na vista', async () => {
    await importImage(pngFile());
    // 15 m × 10 m em 1000 × 800 px com margem de 48 px: limitado pela largura.
    expect(useViewportStore.getState().viewport.scale).toBeCloseTo(904 / 15_000);
  });

  it('não altera o documento e avisa quando o arquivo é inválido', async () => {
    const before = doc();
    expect(await importImage(new File([new Uint8Array([1, 2, 3])], 'texto.png'))).toBe(false);
    expect(doc()).toBe(before);
    expect(useNotificationStore.getState().notifications).toMatchObject([
      { kind: 'error', title: 'Não foi possível importar "texto.png"' },
    ]);
  });
});

describe('createProjectFromImage', () => {
  beforeEach(() => {
    repo = resetWithMemoryProjects();
  });

  it('cria o projeto com o nome do arquivo, a imagem dentro, já salvo', async () => {
    expect(await createProjectFromImage(pngFile('Térreo.v2.png'))).toBe(true);
    const project = useProjectStore.getState().project;
    expect(project?.name).toBe('Térreo.v2');
    expect(useProjectStore.getState().saveStatus.kind).toBe('saved');

    const opened = await repo.openProject(project?.id ?? '');
    const saved = parseDocument(opened.revision.data);
    expect(saved.ok && Object.keys(saved.value.elements)).toHaveLength(1);
  });

  it('arquivo inválido não cria projeto', async () => {
    expect(await createProjectFromImage(new File([new Uint8Array([1])], 'x.png'))).toBe(false);
    expect(await repo.listProjects()).toEqual([]);
  });
});
