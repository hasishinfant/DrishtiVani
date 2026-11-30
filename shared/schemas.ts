import { z } from 'zod';

export const SupportedLanguageSchema = z.enum(['kn-IN', 'ta-IN', 'hi-IN', 'en-IN']);

export const DocumentTypeSchema = z.enum([
  'medicine_strip',
  'prescription',
  'lab_report',
  'unknown',
]);

export const ReadabilityStateSchema = z.enum(['clear', 'unclear', 'missing']);

export const LabValueStatusSchema = z.enum([
  'normal',
  'high',
  'low',
  'borderline',
  'unknown',
]);

export const LabValueSchema = z.object({
  test_name: z.string().min(1),
  value: z.string().min(1),
  unit: z.string(),
  printed_reference_range: z.string(),
  status: LabValueStatusSchema,
});

export const SUPPORTED_STRENGTH_UNITS = new Set([
  'mg',
  'mcg',
  'ug',
  'µg',
  'g',
  'ml',
  'iu',
  '%',
  'mg/ml',
  'mcg/hr',
  'tablet',
  'tablets',
  'capsule',
  'capsules',
]);

export const OcrLineSchema = z.object({
  text: z.string(),
  confidence: z.number().min(0).max(1),
  bbox: z.array(z.array(z.number())),
  readable: z.boolean(),
});

export const OcrUnreadableRegionSchema = z.object({
  text: z.string(),
  confidence: z.number().min(0).max(1),
  bbox: z.array(z.array(z.number())),
  reason: z.enum(['low_confidence', 'empty_text']),
});

export const OcrResultSchema = z.object({
  text: z.string(),
  lines: z.array(OcrLineSchema),
  bounding_boxes: z.array(z.array(z.array(z.number()))),
  recognition_confidence: z.number().min(0).max(1),
  selected_language: SupportedLanguageSchema,
  detection_model: z.string(),
  recognition_model: z.string(),
  unreadable_regions: z.array(OcrUnreadableRegionSchema),
  image_width: z.number().positive(),
  image_height: z.number().positive(),
  latency_ms: z.number().nonnegative(),
});

export const ExtractionResultSchema = z
  .object({
    document_type: DocumentTypeSchema,
    medicine_name: z.string().nullable(),
    brand_name: z.string().nullable(),
    active_ingredients: z.array(z.string()),
    strength_value: z.string().nullable(),
    strength_unit: z.string().nullable(),
    dosage_form: z.string().nullable(),
    formulation: z.string().nullable(),
    expiry_month_year: z.string().nullable(),
    prescription_instructions: z.string().nullable(),
    written_timing: z.string().nullable(),
    is_handwritten_instructions: z.boolean().optional(),
    lab_values: z.array(LabValueSchema),
    field_readability: z.record(z.string(), ReadabilityStateSchema),
    missing_fields: z.array(z.string()),
    plain_explanation_native_script: z.string().trim().min(1),
  })
  .superRefine((data, ctx) => {
    if (data.strength_value !== null && data.strength_value.trim() !== '') {
      if (!/^\d+(?:\.\d+)?$/.test(data.strength_value.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'strength_value must be a plain numeric string when present',
          path: ['strength_value'],
        });
      }
    }

    if (data.strength_unit !== null && data.strength_unit.trim() !== '') {
      if (!SUPPORTED_STRENGTH_UNITS.has(data.strength_unit.trim().toLowerCase())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Unsupported strength_unit: ${data.strength_unit}`,
          path: ['strength_unit'],
        });
      }
    }

    if (data.document_type === 'medicine_strip') {
      const keys = Object.keys(data.field_readability);
      if (keys.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'field_readability must include critical field statuses for medicine strips',
          path: ['field_readability'],
        });
      }
      const requiredReadabilityKeys = ['active_ingredients', 'strength_value', 'expiry_month_year'];
      for (const reqKey of requiredReadabilityKeys) {
        if (!(reqKey in data.field_readability)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `field_readability missing critical key "${reqKey}"`,
            path: ['field_readability', reqKey],
          });
        }
      }
      if (!('brand_name' in data.field_readability) && !('medicine_name' in data.field_readability)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'field_readability must include brand_name or medicine_name',
          path: ['field_readability'],
        });
      }
    }

    if (data.document_type === 'prescription' && Object.keys(data.field_readability).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'field_readability must include critical field statuses for prescriptions',
        path: ['field_readability'],
      });
    }

    if (data.document_type === 'lab_report' && data.lab_values.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'lab_report extraction must include at least one printed lab_value entry',
        path: ['lab_values'],
      });
    }
  });

export const ExtractRequestSchema = z.object({
  frames: z.array(z.string().min(20)).min(1).max(3),
  question: z.string().max(1000).default(''),
  language: SupportedLanguageSchema,
  ocr_results: z.array(OcrResultSchema).max(3).optional(),
});

export const SavedPrescriptionSchema = z.object({
  id: z.number().optional(),
  brandName: z.string(),
  medicineName: z.string(),
  activeIngredients: z.array(z.string()),
  strengthValue: z.string(),
  strengthUnit: z.string(),
  dosageForm: z.string(),
  formulation: z.string(),
  writtenTiming: z.string(),
  scheduleSlot: z.enum(['morning', 'afternoon', 'evening', 'night', 'custom']),
  confirmedByCaregiver: z.boolean(),
  confirmedAt: z.string(),
  notes: z.string().optional(),
});

export const VerifyRequestSchema = z.object({
  extracted: ExtractionResultSchema,
  savedPrescriptions: z.array(SavedPrescriptionSchema),
  ocrResults: z.array(OcrResultSchema).optional(),
  requestedSlot: z.enum(['morning', 'afternoon', 'night']).optional(),
});

export const TtsRequestSchema = z.object({
  text: z.string().trim().min(1).max(2500),
  language_code: SupportedLanguageSchema,
  pace: z.number().min(0.5).max(2.0).default(0.85),
  speaker: z.string().trim().min(3).max(64).optional(),
});

/**
 * Standard JSON Schema passed to Gemini `generationConfig.responseJsonSchema`.
 */
export const EXTRACTION_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    document_type: {
      type: 'string',
      enum: ['medicine_strip', 'prescription', 'lab_report', 'unknown'],
    },
    medicine_name: { type: ['string', 'null'] },
    brand_name: { type: ['string', 'null'] },
    active_ingredients: {
      type: 'array',
      items: { type: 'string' },
    },
    strength_value: { type: ['string', 'null'] },
    strength_unit: { type: ['string', 'null'] },
    dosage_form: { type: ['string', 'null'] },
    formulation: { type: ['string', 'null'] },
    expiry_month_year: { type: ['string', 'null'] },
    prescription_instructions: { type: ['string', 'null'] },
    written_timing: { type: ['string', 'null'] },
    is_handwritten_instructions: { type: 'boolean' },
    lab_values: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          test_name: { type: 'string' },
          value: { type: 'string' },
          unit: { type: 'string' },
          printed_reference_range: { type: 'string' },
          status: {
            type: 'string',
            enum: ['normal', 'high', 'low', 'borderline', 'unknown'],
          },
        },
        required: ['test_name', 'value', 'unit', 'printed_reference_range', 'status'],
      },
    },
    field_readability: {
      type: 'object',
      additionalProperties: {
        type: 'string',
        enum: ['clear', 'unclear', 'missing'],
      },
    },
    missing_fields: {
      type: 'array',
      items: { type: 'string' },
    },
    plain_explanation_native_script: { type: 'string' },
  },
  required: [
    'document_type',
    'medicine_name',
    'brand_name',
    'active_ingredients',
    'strength_value',
    'strength_unit',
    'dosage_form',
    'formulation',
    'expiry_month_year',
    'prescription_instructions',
    'written_timing',
    'lab_values',
    'field_readability',
    'missing_fields',
    'plain_explanation_native_script',
  ],
} as const;
