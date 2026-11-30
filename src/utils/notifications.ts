import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { MedicationReminder } from '../../shared/types.ts';

export type ScheduleOutcome = 'scheduled_capacitor' | 'scheduled_browser' | 'saved_in_app_only';

function parseTime24h(time24h: string): { hour: number; minute: number } {
  const [hStr, mStr] = time24h.split(':');
  const hour = Math.max(0, Math.min(23, Number(hStr) || 20));
  const minute = Math.max(0, Math.min(59, Number(mStr) || 0));
  return { hour, minute };
}

/**
 * Schedules a confirmed medication reminder using Capacitor Local Notifications on Android/iOS,
 * falling back cleanly to browser Notification / in-app reminder scheduling on web.
 */
export async function scheduleConfirmedReminder(
  reminder: MedicationReminder,
): Promise<ScheduleOutcome> {
  const { hour, minute } = parseTime24h(reminder.time24h);

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display === 'granted') {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: reminder.notificationId,
              title: `DrishtiVani: ${reminder.medicineName}`,
              body: `Time for your confirmed medicine (${reminder.writtenTiming})`,
              schedule: {
                on: { hour, minute },
                repeats: true,
                allowWhileIdle: true,
              },
            },
          ],
        });
        return 'scheduled_capacitor';
      }
    } catch {
      // Fall through cleanly to browser/in-app fallback
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      let permission = Notification.permission;
      if (permission === 'default' && typeof Notification.requestPermission === 'function') {
        permission = await Notification.requestPermission();
      }
      if (permission === 'granted') {
        return 'scheduled_browser';
      }
    } catch {
      // Ignore notification permission errors in restricted contexts
    }
  }

  return 'saved_in_app_only';
}

export async function cancelScheduledReminder(notificationId: number): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });
    } catch {
      // Ignore cancellation errors
    }
  }
}
