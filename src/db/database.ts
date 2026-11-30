import Dexie, { type EntityTable } from 'dexie';
import type {
  MedicationReminder,
  SavedPrescription,
  SupportedLanguage,
  UserPreferences,
} from '../../shared/types.ts';

class DrishtiVaniDatabase extends Dexie {
  prescriptions!: EntityTable<SavedPrescription, 'id'>;
  reminders!: EntityTable<MedicationReminder, 'id'>;
  preferences!: EntityTable<UserPreferences, 'id'>;

  constructor() {
    super('DrishtiVaniDB');
    // Privacy invariant: store ONLY confirmed prescriptions, reminders, and preferences.
    // Never persist raw camera frames or audio recordings.
    this.version(1).stores({
      prescriptions: '++id, brandName, medicineName, scheduleSlot, confirmedByCaregiver',
      reminders: '++id, prescriptionId, time24h, enabled',
      preferences: 'id',
    });
  }
}

export const db = new DrishtiVaniDatabase();

export const SAMPLE_CAREGIVER_PRESCRIPTIONS: Omit<SavedPrescription, 'id'>[] = [
  {
    brandName: 'Glycomet-SR 500',
    medicineName: 'Metformin Hydrochloride 500 mg',
    activeIngredients: ['Metformin Hydrochloride'],
    strengthValue: '500',
    strengthUnit: 'mg',
    dosageForm: 'Tablet',
    formulation: 'Sustained Release',
    writtenTiming: '1 tablet after dinner',
    scheduleSlot: 'night',
    confirmedByCaregiver: true,
    confirmedAt: '2026-11-01T10:00:00.000Z',
    notes: 'Evening diabetes tablet confirmed by Dr. Rao',
  },
  {
    brandName: 'Amlopress 5',
    medicineName: 'Amlodipine 5 mg',
    activeIngredients: ['Amlodipine'],
    strengthValue: '5',
    strengthUnit: 'mg',
    dosageForm: 'Tablet',
    formulation: 'Standard',
    writtenTiming: '1 tablet after breakfast',
    scheduleSlot: 'morning',
    confirmedByCaregiver: true,
    confirmedAt: '2026-11-01T10:05:00.000Z',
    notes: 'Morning blood pressure tablet',
  },
];

export const DEFAULT_SPEAKER_BY_LANGUAGE: Record<SupportedLanguage, string> = {
  'kn-IN': 'chaitra_kn_conversation',
  'ta-IN': 'gokul_ta_narration',
  'hi-IN': 'ritu_hi_medical',
  'en-IN': 'ritu_en_medical',
};

export async function getOrInitPreferences(): Promise<UserPreferences> {
  const existing = await db.preferences.get('primary');
  if (existing) return existing;

  const initial: UserPreferences = {
    id: 'primary',
    language: 'en-IN',
    keytermsConsent: false,
    highContrastConfirmed: true,
    voiceByLanguage: { ...DEFAULT_SPEAKER_BY_LANGUAGE },
    updatedAt: new Date().toISOString(),
  };
  await db.preferences.put(initial);
  return initial;
}

export async function setVoiceForLanguage(
  language: SupportedLanguage,
  speakerId: string,
): Promise<UserPreferences> {
  const current = await getOrInitPreferences();
  return updatePreferences({
    voiceByLanguage: {
      ...DEFAULT_SPEAKER_BY_LANGUAGE,
      ...(current.voiceByLanguage ?? {}),
      [language]: speakerId,
    },
  });
}

export async function updatePreferences(
  patch: Partial<Omit<UserPreferences, 'id'>>,
): Promise<UserPreferences> {
  const current = await getOrInitPreferences();
  const next: UserPreferences = {
    ...current,
    ...patch,
    id: 'primary',
    updatedAt: new Date().toISOString(),
  };
  await db.preferences.put(next);
  return next;
}

export async function seedSamplePrescriptions(): Promise<void> {
  const count = await db.prescriptions.count();
  if (count === 0) {
    await db.prescriptions.bulkAdd(SAMPLE_CAREGIVER_PRESCRIPTIONS);
  }
}

export async function initializeAppStorage(): Promise<{
  preferences: UserPreferences;
  seededDefaults: boolean;
}> {
  const existingPrefs = await db.preferences.get('primary');
  if (!existingPrefs) {
    const preferences = await getOrInitPreferences();
    await seedSamplePrescriptions();
    return { preferences, seededDefaults: true };
  }
  return { preferences: existingPrefs, seededDefaults: false };
}

/**
 * Returns up to 50 medicine names (max 64 chars each) ONLY when the user explicitly consented
 * to sending saved medicine names as Sarvam keyterms to improve speech recognition.
 */
export async function buildConsentedKeyterms(
  prescriptions: SavedPrescription[],
  consent: boolean,
): Promise<string[]> {
  if (!consent) return [];
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const p of prescriptions) {
    for (const candidate of [p.brandName, p.medicineName, ...p.activeIngredients]) {
      const cleaned = candidate.trim().replace(/\s+/g, ' ').slice(0, 64);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      terms.push(cleaned);
      if (terms.length >= 50) return terms;
    }
  }
  return terms;
}

export async function deleteAllLocalData(): Promise<void> {
  await db.transaction('rw', db.prescriptions, db.reminders, db.preferences, async () => {
    await db.prescriptions.clear();
    await db.reminders.clear();
    await db.preferences.clear();
  });
  try {
    window.localStorage.clear();
    window.sessionStorage.clear();
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

export async function setLanguagePreference(language: SupportedLanguage): Promise<UserPreferences> {
  return updatePreferences({ language });
}
