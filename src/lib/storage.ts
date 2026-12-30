import { deleteObject, getBlob, ref, uploadBytes } from 'firebase/storage';
import { storage, storageEnabled } from '../firebase';
import type { UploadedFile } from '../types';

export { storageEnabled };

export const STORAGE_NOTICE =
  'File uploads are available in the local version (emulator). This online copy has no file-storage plan, so you can tick items as received but not upload files.';

const MAX_BYTES = 25 * 1024 * 1024;

const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'file';

/** Uploads one file and returns what we keep in Firestore about it. */
export async function uploadFile(folder: string, file: File, uploadedBy: string): Promise<UploadedFile> {
  if (!storageEnabled) throw new Error(STORAGE_NOTICE);
  if (file.size > MAX_BYTES) throw new Error(`"${file.name}" is larger than 25 MB.`);
  const path = `${folder}/${Date.now()}-${safeName(file.name)}`;
  await uploadBytes(ref(storage, path), file, { contentType: file.type || undefined });
  return {
    name: file.name,
    path,
    size: file.size,
    type: file.type,
    uploadedAt: new Date().toISOString(),
    uploadedBy,
  };
}

export async function deleteUploaded(path: string): Promise<void> {
  if (!storageEnabled) return;
  try {
    await deleteObject(ref(storage, path));
  } catch (err) {
    console.warn('Could not delete the stored file', err);
  }
}

/** Opens a stored file in a new tab. Uses a blob so the signed-in rules apply to every read. */
export async function openUploaded(file: UploadedFile): Promise<void> {
  const blob = await getBlob(ref(storage, file.path));
  const url = URL.createObjectURL(new Blob([blob], { type: file.type || blob.type }));
  window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
