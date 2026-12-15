import { AccessibilityInfo, Platform } from 'react-native';

/** Speak a message through VoiceOver / TalkBack (no-op when no screen reader is running). */
export function announce(message: string): void {
  if (Platform.OS === 'ios') {
    // queue: true lets VoiceOver finish the current utterance instead of cutting it off.
    AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
  } else {
    AccessibilityInfo.announceForAccessibility(message);
  }
}

// VoiceOver owns announcements after submission. Stopping Expo Speech cannot cancel them.
const pendingCues = new Set<Promise<void>>();

export function announceCue(message: string): void {
  if (Platform.OS === 'ios') {
    const pending = new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timeout);
        subscription.remove();
        resolve();
      };
      const subscription = AccessibilityInfo.addEventListener('announcementFinished', (event) => {
        if (event.announcement === message) finish();
      });
      // A route change or disabling VoiceOver can suppress its completion event.
      const timeout = setTimeout(finish, Math.min(6000, Math.max(2000, message.length * 120)));
    });
    pendingCues.add(pending);
    void pending.then(() => pendingCues.delete(pending));
  }
  announce(message);
}

export async function waitForCueAnnouncements(): Promise<void> {
  await Promise.all(pendingCues);
}
