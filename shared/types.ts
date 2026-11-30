export type SupportedLanguage = 'kn-IN' | 'ta-IN' | 'hi-IN' | 'en-IN';

export type DocumentType = 'medicine_strip' | 'prescription' | 'lab_report' | 'unknown';

export type ReadabilityState = 'clear' | 'unclear' | 'missing';

export type LabValueStatus = 'normal' | 'high' | 'low' | 'borderline' | 'unknown';

export interface LabValue {
  test_name: string;
  value: string;
  unit: string;
  printed_reference_range: string;
  status: LabValueStatus;
}

export interface OcrLine {
  text: string;
  confidence: number;
  bbox: number[][];
  readable: boolean;
}

export interface OcrUnreadableRegion {
  text: string;
  confidence: number;
  bbox: number[][];
  reason: 'low_confidence' | 'empty_text';
}

export interface OcrResult {
  text: string;
  lines: OcrLine[];
  bounding_boxes: number[][][];
  recognition_confidence: number;
  selected_language: SupportedLanguage;
  detection_model: string;
  recognition_model: string;
  unreadable_regions: OcrUnreadableRegion[];
  image_width: number;
  image_height: number;
  latency_ms: number;
}

export interface ExtractionResult {
  document_type: DocumentType;
  medicine_name: string | null;
  brand_name: string | null;
  active_ingredients: string[];
  strength_value: string | null;
  strength_unit: string | null;
  dosage_form: string | null;
  formulation: string | null;
  expiry_month_year: string | null;
  prescription_instructions: string | null;
  written_timing: string | null;
  is_handwritten_instructions?: boolean;
  lab_values: LabValue[];
  field_readability: Record<string, ReadabilityState>;
  missing_fields: string[];
  plain_explanation_native_script: string;
}

export interface SavedPrescription {
  id?: number;
  brandName: string;
  medicineName: string;
  activeIngredients: string[];
  strengthValue: string;
  strengthUnit: string;
  dosageForm: string;
  formulation: string;
  writtenTiming: string;
  scheduleSlot: 'morning' | 'afternoon' | 'evening' | 'night' | 'custom';
  confirmedByCaregiver: boolean;
  confirmedAt: string;
  notes?: string;
}

export interface MedicationReminder {
  id?: number;
  prescriptionId?: number;
  medicineName: string;
  writtenTiming: string;
  time24h: string; // "HH:MM" e.g. "20:00"
  humanTimeLabel: string;
  enabled: boolean;
  confirmedByUser: boolean;
  confirmedVia: 'button' | 'voice';
  notificationId: number;
  createdAt: string;
}

export type TurnState =
  | 'IDLE'
  | 'CONNECTING'
  | 'LISTENING'
  | 'PROCESSING'
  | 'ANALYZING'
  | 'GENERATING_RESPONSE'
  | 'SPEAKING'
  | 'ERROR';

export interface VoiceOption {
  id: string;
  label: string;
  style: string;
}

/** Family member who receives a Family Alert on WhatsApp (stored only on the device). */
export interface FamilyContact {
  name: string;
  phone: string;
  language: SupportedLanguage;
}

export interface UserPreferences {
  id: 'primary';
  language: SupportedLanguage;
  keytermsConsent: boolean;
  highContrastConfirmed: boolean;
  voiceByLanguage?: Partial<Record<SupportedLanguage, string>>;
  familyContact?: FamilyContact;
  updatedAt: string;
}

export type VerificationVerdict = 'green' | 'amber' | 'red' | 'lab_info';

export type VerificationReasonCode =
  | 'VERIFIED_MATCH'
  | 'BRAND_DIFFERENCE'
  | 'FORMULATION_OR_PACKAGING_DIFFERENCE'
  | 'NON_CRITICAL_UNCLEAR'
  | 'MISSING_OR_UNCLEAR_EXPIRY'
  | 'EXPIRED'
  | 'STRENGTH_MISMATCH'
  | 'INGREDIENT_MISMATCH'
  | 'OCR_GEMINI_DISAGREEMENT'
  | 'NO_MATCHING_SAVED_RECORD'
  | 'CRITICAL_FIELDS_UNREADABLE'
  | 'PRESCRIPTION_TIMING_EXTRACTED'
  | 'LAB_REPORT_EXPLAINED'
  | 'UNKNOWN_DOCUMENT'
  | 'WRONG_TIME_SLOT';

/** Coarse dose time used for the "right medicine, right time" check (evening counts as night). */
export type TimeSlot = 'morning' | 'afternoon' | 'night';

export interface SuggestedReminder {
  medicineName: string;
  writtenTiming: string;
  suggestedTime24: string;
  humanTimeLabel: string;
  scheduleSlot: 'morning' | 'afternoon' | 'evening' | 'night' | 'custom';
}

export interface VerificationResult {
  verdict: VerificationVerdict;
  reasonCode: VerificationReasonCode;
  headline: string;
  guidance: string;
  matchedPrescription: SavedPrescription | null;
  differences: string[];
  requiresPharmacistConfirmation: boolean;
  missingOrUnclearCriticalFields: string[];
  parsedExpiry: { month: number; year: number; formatted: string } | null;
  isExpired: boolean;
  suggestedReminder: SuggestedReminder | null;
  /** Present when the user asked about a specific time and the strip belongs to a different one. */
  slotCheck?: {
    requestedSlot: TimeSlot;
    prescriptionSlots: TimeSlot[];
    expectedMedicines: string[];
  };
}

export interface TranscribeResponse {
  transcript: string;
  language_code: string | null;
  mode: 'live' | 'fallback';
  unclear?: boolean;
}

export interface TtsResponse {
  audioBase64: string;
  mimeType: 'audio/mpeg';
  speaker: string;
  pace: number;
}

export interface HealthResponse {
  ok: boolean;
  mode: 'live' | 'demo_only';
  hasGemini: boolean;
  hasSarvam: boolean;
}
