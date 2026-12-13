import { clearMocks, mockIPC } from '@tauri-apps/api/mocks';
import { afterEach, describe, expect, it } from 'vitest';
import { createEmptyDocument } from '@/domain/model/document';
import { createId } from '@/domain/model/primitives';
import { RepositoryError } from '@/domain/ports/ProjectRepository';
import { encodeAssetBody, TauriProjectRepository } from './TauriProjectRepository';

const AT = '2026-12-13T10:00:00.000Z';
const doc = createEmptyDocument();
const summary = { id: doc.id, name: 'Casa', createdAt: AT, updatedAt: AT, openedAt: null };
const revisionInfo = { id: 3, projectId: doc.id, schemaVersion: 1, kind: 'manual', savedAt: AT };

interface Call {
  cmd: string;
  payload: unknown;
}

function backend(reply: (cmd: string, payload: unknown) => unknown): Call[] {
  const calls: Call[] = [];
  mockIPC((cmd, payload) => {
    calls.push({ cmd, payload });
    return reply(cmd, payload);
  });
  return calls;
}

async function rejection(promise: Promise<unknown>): Promise<RepositoryError> {
  const error: unknown = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(RepositoryError);
  return error as RepositoryError;
}

const repo = new TauriProjectRepository();

describe('TauriProjectRepository', () => {
  afterEach(() => {
    clearMocks();
  });

  it('chama os comandos com os nomes de argumento esperados pelo Rust', async () => {
    const calls = backend((cmd) => (cmd === 'save_document' ? revisionInfo : summary));
    await repo.createProject('Casa', doc);
    await repo.saveDocument(doc, 'auto');
    expect(calls).toEqual([
      {
        cmd: 'create_project',
        payload: { id: doc.id, name: 'Casa', documentJson: JSON.stringify(doc) },
      },
      {
        cmd: 'save_document',
        payload: { projectId: doc.id, kind: 'auto', documentJson: JSON.stringify(doc) },
      },
    ]);
  });

  it('abre convertendo o JSON do documento', async () => {
    backend(() => ({
      project: summary,
      revision: { ...revisionInfo, documentJson: JSON.stringify(doc) },
    }));
    const opened = await repo.openProject(doc.id);
    expect(opened.revision).toEqual({ info: revisionInfo, data: doc });
  });

  it('converte erros do processo nativo em RepositoryError', async () => {
    backend(() => {
      // É assim que o Tauri entrega o erro do Rust: um objeto { code, message }, não um Error.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw { code: 'not_found', message: 'Projeto não encontrado' };
    });
    const error = await rejection(repo.openProject(doc.id));
    expect(error).toMatchObject({ code: 'not_found', message: 'Projeto não encontrado' });
  });

  it('recusa respostas fora do formato', async () => {
    backend(() => ({ ...summary, id: '../../etc' }));
    expect((await rejection(repo.listProjects())).code).toBe('invalid_response');

    backend(() => ({ project: summary, revision: { ...revisionInfo, documentJson: '{' } }));
    expect((await rejection(repo.openProject(doc.id))).code).toBe('invalid_response');
  });

  it('envia imagens como corpo binário e lê bytes crus', async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const assetId = createId();
    const calls = backend((cmd) =>
      cmd === 'read_asset' ? bytes.buffer.slice(0) : { ...summary, id: 'x' },
    );
    expect(await repo.readAsset(doc.id, assetId)).toEqual(bytes);

    await rejection(
      repo.importAsset({
        projectId: doc.id,
        assetId,
        fileName: 'planta.png',
        widthPx: 1,
        heightPx: 1,
        bytes,
      }),
    );
    expect(calls[1]?.payload).toBeInstanceOf(Uint8Array);
  });
});

describe('encodeAssetBody', () => {
  it('prefixa os metadados (com acentos) com o tamanho em little-endian', () => {
    const body = encodeAssetBody({
      projectId: 'p',
      assetId: 'a',
      fileName: 'plantá.png',
      widthPx: 2,
      heightPx: 3,
      bytes: new Uint8Array([9, 8, 7]),
    });
    const metaLength = new DataView(body.buffer).getUint32(0, true);
    const meta: unknown = JSON.parse(new TextDecoder().decode(body.slice(4, 4 + metaLength)));
    expect(meta).toEqual({
      projectId: 'p',
      assetId: 'a',
      fileName: 'plantá.png',
      widthPx: 2,
      heightPx: 3,
    });
    expect(Array.from(body.slice(4 + metaLength))).toEqual([9, 8, 7]);
  });
});
