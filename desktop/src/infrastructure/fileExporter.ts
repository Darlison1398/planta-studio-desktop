import { isTauri } from '@tauri-apps/api/core';
import type { FileExporter } from '@/domain/ports/FileExporter';
import { BrowserFileExporter } from './browser/BrowserFileExporter';
import { TauriFileExporter } from './tauri/TauriFileExporter';

export function createFileExporter(): FileExporter {
  return isTauri() ? new TauriFileExporter() : new BrowserFileExporter();
}
