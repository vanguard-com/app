import { getPermissionStatus, PERMISSION_KINDS, requestPermission } from './permissions';

/**
 * Ask for each access that is still open, one system question straight after another. A refusal or a phone
 * error never blocks the rest, and access the phone will not ask about again is left alone.
 */
export async function requestMissingPermissions(signal: AbortSignal): Promise<void> {
  for (const kind of PERMISSION_KINDS) {
    if (signal.aborted) return;
    try {
      const status = await getPermissionStatus(kind);
      if (!status.granted && status.canAskAgain) await requestPermission(kind, signal, false);
    } catch (error) {
      console.warn(`Could not request ${kind} access`, error);
    }
  }
}
