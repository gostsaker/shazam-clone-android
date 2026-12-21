import { registerPlugin, Capacitor } from '@capacitor/core';

export interface PopUpStatus {
  canOverlay: boolean;
  isRunning: boolean;
  hasInternalAudio: boolean;
  supportsInternalAudio: boolean;
}

export interface PopUpShazamNative {
  getStatus(): Promise<PopUpStatus>;
  requestOverlayPermission(): Promise<{ granted: boolean; openedSettings?: boolean }>;
  startPopUp(options?: { withInternalAudio?: boolean }): Promise<{
    started: boolean;
    needsOverlayPermission?: boolean;
    hasInternalAudio?: boolean;
  }>;
  stopPopUp(): Promise<{ stopped: boolean }>;
}

const NativePlugin = registerPlugin<PopUpShazamNative>('PopUpShazam');

export const isNativeAndroid = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export const PopUpShazam = {
  async getStatus(): Promise<PopUpStatus> {
    if (!isNativeAndroid()) {
      return {
        canOverlay: true,
        isRunning: false,
        hasInternalAudio: false,
        supportsInternalAudio: false,
      };
    }
    return NativePlugin.getStatus();
  },

  async startPopUp(withInternalAudio = true) {
    if (!isNativeAndroid()) {
      return { started: true, previewOnly: true, hasInternalAudio: false };
    }
    const res = await NativePlugin.startPopUp({ withInternalAudio });
    return { ...res, previewOnly: false };
  },

  async stopPopUp() {
    if (!isNativeAndroid()) return { stopped: true };
    return NativePlugin.stopPopUp();
  },
};
