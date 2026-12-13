import { beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  createEmptyDocument,
  parseDocument,
  type ProjectDocument,
} from '@/domain/model/document';
import { createId } from '@/domain/model/primitives';
import { MAX_AUTO_REVISIONS } from '@/domain/persistence/records';
import {
  RepositoryError,
  type NewAssetInput,
  type ProjectRepository,
  type RepositoryErrorCode,
} from '@/domain/ports/ProjectRepository';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const OTHER_PNG = new Uint8Array([...PNG, 5]);

async function expectError(promise: Promise<unknown>, code: RepositoryErrorCode) {
  const error: unknown = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(RepositoryError);
  expect((error as RepositoryError).code).toBe(code);
}

/** Relógio de teste: cada leitura avança 1 s, para a ordem por data ser determinística. */
export function fakeClock(): () => string {
  let t = Date.parse('2026-01-01T00:00:00.000Z');
  return () => new Date((t += 1000)).toISOString();
}

/**
 * Regras que toda implementação de ProjectRepository cumpre (docs/database.md).
 * As mesmas regras são testadas do lado nativo em src-tauri/src/store.rs.
 */
export function describeProjectRepositoryContract(
  name: string,
  create: (now: () => string) => ProjectRepository,
) {
  describe(`contrato de ProjectRepository: ${name}`, () => {
    let repo: ProjectRepository;
    let doc: ProjectDocument;

    const asset = (overrides: Partial<NewAssetInput> = {}): NewAssetInput => ({
      projectId: doc.id,
      assetId: createId(),
      fileName: 'planta.png',
      widthPx: 600,
      heightPx: 400,
      bytes: PNG,
      ...overrides,
    });

    beforeEach(() => {
      repo = create(fakeClock());
      doc = createEmptyDocument();
    });

    describe('projetos', () => {
      it('cria e abre devolvendo o documento salvo, válido', async () => {
        const project = await repo.createProject('  Casa  ', doc);
        expect(project).toMatchObject({ id: doc.id, name: 'Casa' });

        const opened = await repo.openProject(doc.id);
        expect(opened.project.id).toBe(doc.id);
        expect(opened.revision.info.kind).toBe('manual');
        const parsed = parseDocument(opened.revision.data);
        expect(parsed.ok && parsed.value).toEqual(doc);
      });

      it('recusa nome vazio, id repetido e projeto inexistente', async () => {
        await expectError(repo.createProject('   ', doc), 'invalid');
        await expectError(repo.createProject('a'.repeat(201), doc), 'invalid');
        await repo.createProject('Casa', doc);
        await expectError(repo.createProject('Outra', doc), 'conflict');
        await expectError(repo.openProject(createId()), 'not_found');
        await expectError(repo.openProject('../../etc'), 'invalid');
      });

      it('lista do aberto mais recentemente para o mais antigo', async () => {
        const second = createEmptyDocument();
        await repo.createProject('Primeiro', doc);
        await repo.createProject('Segundo', second);
        expect((await repo.listProjects()).map((p) => p.name)).toEqual(['Segundo', 'Primeiro']);
        await repo.openProject(doc.id);
        expect((await repo.listProjects()).map((p) => p.name)).toEqual(['Primeiro', 'Segundo']);
      });

      it('renomeia validando o nome', async () => {
        await repo.createProject('Casa', doc);
        expect((await repo.renameProject(doc.id, ' Sobrado ')).name).toBe('Sobrado');
        await expectError(repo.renameProject(doc.id, ''), 'invalid');
        expect((await repo.listProjects())[0]?.name).toBe('Sobrado');
      });

      it('apaga o projeto com revisões e imagens', async () => {
        await repo.createProject('Casa', doc);
        await repo.importAsset(asset());
        await repo.deleteProject(doc.id);
        expect(await repo.listProjects()).toEqual([]);
        await expectError(repo.listAssets(doc.id), 'not_found');
        await expectError(repo.deleteProject(doc.id), 'not_found');
      });

      it('duplica com o documento novo e cópia independente das imagens', async () => {
        await repo.createProject('Casa', doc);
        const a = await repo.importAsset(asset());
        const copyDoc: ProjectDocument = { ...doc, id: createId() };

        const copy = await repo.duplicateProject(doc.id, 'Casa (cópia)', copyDoc);
        expect(copy).toMatchObject({ id: copyDoc.id, name: 'Casa (cópia)' });
        expect((await repo.openProject(copyDoc.id)).revision.data).toEqual(copyDoc);
        expect(await repo.readAsset(copyDoc.id, a.id)).toEqual(PNG);

        await repo.deleteProject(doc.id);
        expect(await repo.readAsset(copyDoc.id, a.id)).toEqual(PNG);
      });
    });

    describe('revisões', () => {
      it('salva novas revisões; abrir devolve a mais recente', async () => {
        await repo.createProject('Casa', doc);
        const changed: ProjectDocument = {
          ...doc,
          settings: { ...doc.settings, displayUnit: 'cm' },
        };
        const info = await repo.saveDocument(changed, 'auto');
        expect(info).toMatchObject({
          projectId: doc.id,
          kind: 'auto',
          schemaVersion: CURRENT_SCHEMA_VERSION,
        });
        expect((await repo.openProject(doc.id)).revision.data).toEqual(changed);
        expect((await repo.loadRevision(doc.id, info.id)).data).toEqual(changed);
      });

      it('guarda uma cópia: alterar o objeto depois não muda o que foi salvo', async () => {
        await repo.createProject('Casa', doc);
        const info = await repo.saveDocument(doc, 'manual');
        doc.settings.gridMm = 999;
        const loaded = await repo.loadRevision(doc.id, info.id);
        expect((loaded.data as ProjectDocument).settings.gridMm).toBe(100);
      });

      it(`mantém as ${String(MAX_AUTO_REVISIONS)} automáticas mais recentes e todas as manuais`, async () => {
        await repo.createProject('Casa', doc);
        for (let i = 1; i <= MAX_AUTO_REVISIONS + 5; i++) {
          await repo.saveDocument({ ...doc, settings: { ...doc.settings, gridMm: i } }, 'auto');
        }
        await repo.saveDocument(doc, 'manual');

        const revisions = await repo.listRevisions(doc.id);
        const autos = revisions.filter((r) => r.kind === 'auto');
        expect(autos).toHaveLength(MAX_AUTO_REVISIONS);
        expect(revisions.filter((r) => r.kind === 'manual')).toHaveLength(2);
        expect(revisions[0]?.kind).toBe('manual');
        const oldest = await repo.loadRevision(doc.id, autos.at(-1)?.id ?? 0);
        expect((oldest.data as ProjectDocument).settings.gridMm).toBe(6);
      });

      it('recusa documento de projeto inexistente e revisão inexistente', async () => {
        await expectError(repo.saveDocument(doc, 'auto'), 'not_found');
        await repo.createProject('Casa', doc);
        await expectError(repo.loadRevision(doc.id, 9999), 'not_found');
      });
    });

    describe('imagens', () => {
      it('guarda e devolve os bytes originais', async () => {
        await repo.createProject('Casa', doc);
        const info = await repo.importAsset(asset());
        expect(info).toMatchObject({ mime: 'image/png', sizeBytes: PNG.length, widthPx: 600 });
        expect(info.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(await repo.readAsset(doc.id, info.id)).toEqual(PNG);
        expect(await repo.listAssets(doc.id)).toEqual([info]);
      });

      it('o mesmo conteúdo no mesmo projeto reaproveita a imagem existente', async () => {
        await repo.createProject('Casa', doc);
        const first = await repo.importAsset(asset());
        const again = await repo.importAsset(asset());
        expect(again.id).toBe(first.id);
        await repo.importAsset(asset({ bytes: OTHER_PNG }));
        expect(await repo.listAssets(doc.id)).toHaveLength(2);
      });

      it('recusa formato desconhecido, dimensões fora do limite e projeto inexistente', async () => {
        await repo.createProject('Casa', doc);
        await expectError(
          repo.importAsset(asset({ bytes: new Uint8Array([71, 73, 70, 56]) })),
          'invalid',
        );
        await expectError(repo.importAsset(asset({ widthPx: 20_000 })), 'invalid');
        await expectError(repo.importAsset(asset({ bytes: new Uint8Array() })), 'invalid');
        await expectError(repo.importAsset(asset({ projectId: createId() })), 'not_found');
        expect(await repo.listAssets(doc.id)).toEqual([]);
        await expectError(repo.readAsset(doc.id, createId()), 'not_found');
      });
    });
  });
}
