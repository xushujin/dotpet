import { isTauri, invoke } from '@tauri-apps/api/core';

export const nativeDesktop = isTauri();
export const petWindow = new URLSearchParams(location.search).get('window') === 'pet';

export async function showPet(alwaysOnTop: boolean) {
  if (!nativeDesktop) return false;
  await invoke('show_pet', { alwaysOnTop });
  return true;
}
export async function showHome() {
  if (!nativeDesktop) return;
  await invoke('show_home');
}
export async function hidePet() {
  if (!nativeDesktop) return;
  await invoke('hide_pet');
}
export async function dragPet() {
  if (!nativeDesktop) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startDragging();
}
export async function pinPet(value: boolean) {
  if (!nativeDesktop) return;
  await invoke('pin_pet', { value });
}

export async function exportNativeSave(data: string): Promise<string | null> {
  if (!nativeDesktop) return null;
  return invoke<string>('export_save', { data });
}

export async function recoverPet() {
  if (nativeDesktop) await invoke('recover_pet');
}
export async function quitApp() {
  if (nativeDesktop) await invoke('quit_app');
}
