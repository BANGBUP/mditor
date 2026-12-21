/**
 * Where the browser's file pickers start. Web pages cannot name a folder path,
 * so we steer the picker two ways the File System Access API allows:
 * - `startIn` with a handle opens the picker in that file's folder;
 * - `id` makes the browser remember the folder last used with that id.
 * A handle `startIn` wins over the remembered folder, and the picked folder is
 * still remembered under `id`, so we always pass `id`.
 */
export const PICKER_ID = 'mditor-docs'

export type PickerStart = { readonly id: string; readonly startIn?: FileSystemHandle }

/** The open document's folder when we have its handle, else the remembered folder. */
export function pickerStart(current: FileSystemHandle | null | undefined): PickerStart {
  return current ? { id: PICKER_ID, startIn: current } : { id: PICKER_ID }
}
