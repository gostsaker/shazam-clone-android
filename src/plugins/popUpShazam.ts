import { registerPlugin, Capacitor } from '@capacitor/core';

export interface PopUpStatus {
  canOverlay: boolean;
  hasMic: boolean;
  isRunning: boolean;
  notifBarRunning: boolean;
}

export interface PendingMatch {
  id: string;
  title: string;
  artist: string;
  timestamp: number;
}

export interface PopUpShazamNative {
  getStatus(): Promise<PopUpStatus>;
  requestOverlayPermission(): Promise<{ granted: boolean; openedSettings?: boolean }>;
  startPopUp(): Promise<{
    started: boolean;
    needsMicPermission?: boolean;
    needsOverlayPermission?: boolean;
  }>;
  stopPopUp(): Promise<{ stopped: boolean }>;
  startNotificationBar(): Promise<{ running: boolean }>;
  stopNotificationBar(): Promise<{ running: boolean }>;
  consumePendingMatches(): Promise<{ matches: PendingMatch[] }>;
}

const NativePlugin = registerPlugin<PopUpShazamNative>('PopUpShazam');

export const isNativeAndroid = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export const PopUpShazam = {
  async getStatus(): Promise<PopUpStatus> {
    if (!isNativeAndroid()) {
      return { canOverlay: true, hasMic: true, isRunning: false, notifBarRunning: false };
    }
    return NativePlugin.getStatus();
  },

  async startPopUp() {
    if (!isNativeAndroid()) {
      return { started: true, previewOnly: true };
    }
    const res = await NativePlugin.startPopUp();
    return { ...res, previewOnly: false };
  },

  async stopPopUp() {
    if (!isNativeAndroid()) return { stopped: true };
    return NativePlugin.stopPopUp();
  },

  async startNotificationBar() {
    if (!isNativeAndroid()) return { running: true };
    return NativePlugin.startNotificationBar();
  },

  async stopNotificationBar() {
    if (!isNativeAndroid()) return { running: false };
    return NativePlugin.stopNotificationBar();
  },

  async consumePendingMatches(): Promise<PendingMatch[]> {
    if (!isNativeAndroid()) return [];
    const res = await NativePlugin.consumePendingMatches();
    return res.matches ?? [];
  },
};
