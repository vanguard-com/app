import { requireOptionalNativeModule } from 'expo-modules-core';

const native = requireOptionalNativeModule<{
  keepStart(uri: string, keepMs: number): Promise<void>;
}>('LumiVideoTrim');

/** Keep the first `keepMs` of a local video. The original stays untouched if anything fails. */
export async function keepVideoStart(uri: string, keepMs: number): Promise<void> {
  if (!native) throw new Error('Rebuild the native app to trim recordings');
  await native.keepStart(uri, keepMs);
}
