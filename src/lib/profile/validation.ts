// Pure validation helpers. Safe to import from both client and server code.
// The server action and the payment API ALWAYS re-run these; the browser copy
// exists only for fast feedback.

export const PROFILE_LIMITS = {
  name: { min: 2, max: 100 },
  specialty: { min: 2, max: 100 },
  institute: { min: 2, max: 150 },
} as const;

export const DEFAULT_COUNTRY_CODE = "+91";

// A short convenience list for the suggestion dropdown. Users may type any
// valid country calling code.
export const COUNTRY_CODE_SUGGESTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: "+91", label: "India" },
  { code: "+1", label: "United States / Canada" },
  { code: "+44", label: "United Kingdom" },
  { code: "+61", label: "Australia" },
  { code: "+64", label: "New Zealand" },
  { code: "+65", label: "Singapore" },
  { code: "+60", label: "Malaysia" },
  { code: "+966", label: "Saudi Arabia" },
  { code: "+971", label: "United Arab Emirates" },
  { code: "+974", label: "Qatar" },
  { code: "+968", label: "Oman" },
  { code: "+965", label: "Kuwait" },
  { code: "+973", label: "Bahrain" },
  { code: "+92", label: "Pakistan" },
  { code: "+880", label: "Bangladesh" },
  { code: "+94", label: "Sri Lanka" },
  { code: "+977", label: "Nepal" },
  { code: "+49", label: "Germany" },
  { code: "+33", label: "France" },
  { code: "+27", label: "South Africa" },
  { code: "+234", label: "Nigeria" },
];

export const DESIGNATIONS = [
  { value: "mbbs_student", label: "MBBS Student" },
  { value: "intern_house_surgeon", label: "Intern/House surgeon" },
  { value: "junior_resident", label: "Junior Resident" },
  { value: "senior_resident", label: "Senior Resident" },
  { value: "consultant", label: "Consultant" },
] as const;

export type Designation = (typeof DESIGNATIONS)[number]["value"];

export function isDesignation(value: unknown): value is Designation {
  return typeof value === "string" && DESIGNATIONS.some((d) => d.value === value);
}

export function getDesignationLabel(value: string | null | undefined): string | null {
  return DESIGNATIONS.find((d) => d.value === value)?.label ?? null;
}

export type ProfileFieldKey = "displayName" | "phone" | "specialty" | "designation" | "institute";

export type ProfileInput = {
  displayName: string;
  phoneCountryCode: string;
  phoneNumber: string;
  specialty: string;
  designation: string;
  institute: string;
};

export type ProfileFieldErrors = Partial<Record<ProfileFieldKey, string>>;

export type CleanProfile = {
  displayName: string;
  phoneCountryCode: string; // "+91"
  phoneNumber: string; // national digits only
  specialty: string;
  designation: Designation;
  institute: string;
};

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

/** Trim and collapse internal whitespace. Returns null for non-strings. */
export function cleanText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function validateText(
  raw: string,
  label: string,
  limits: { min: number; max: number },
): string | null {
  if (!raw) return `${label} is required.`;
  if (CONTROL_CHARS.test(raw)) return `${label} contains invalid characters.`;
  if (raw.length < limits.min) return `${label} must be at least ${limits.min} characters.`;
  if (raw.length > limits.max) return `${label} must be at most ${limits.max} characters.`;
  return null;
}

/** "+91", "91", "0091", " + 91 " -> "+91". Returns null if not a valid calling code. */
export function normalizeCountryCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let value = raw.replace(/[\s\-().]/g, "");
  if (value.startsWith("00")) value = value.slice(2);
  else if (value.startsWith("+")) value = value.slice(1);
  return /^[1-9][0-9]{0,2}$/.test(value) ? `+${value}` : null;
}

/**
 * Digits only. Removes spaces, dashes, dots and brackets, and a single leading
 * trunk "0" (e.g. 09876543210, 07911 123456) except for Italy (+39), where the
 * leading zero is part of the number.
 */
export function normalizeNationalNumber(raw: unknown, countryCode: string | null): string | null {
  if (typeof raw !== "string") return null;
  const stripped = raw.replace(/[\s\-().]/g, "");
  if (!/^[0-9]+$/.test(stripped)) return null;
  if (stripped.startsWith("0") && countryCode !== "+39") return stripped.slice(1);
  return stripped;
}

export function validatePhone(
  rawCode: unknown,
  rawNumber: unknown,
): { ok: true; code: string; number: string } | { ok: false; error: string } {
  const codeText = typeof rawCode === "string" ? rawCode.trim() : "";
  const numberText = typeof rawNumber === "string" ? rawNumber.trim() : "";
  if (!codeText && !numberText) return { ok: false, error: "Phone number is required." };

  const code = normalizeCountryCode(codeText);
  if (!code) return { ok: false, error: "Enter a valid country code, for example +91." };

  if (numberText.startsWith("+")) {
    return { ok: false, error: "Enter the country code in the first box and the number without it." };
  }
  const number = normalizeNationalNumber(numberText, code);
  if (!number) return { ok: false, error: "Phone number may contain digits only." };

  if (code === "+91") {
    if (!/^[6-9][0-9]{9}$/.test(number)) {
      return { ok: false, error: "Enter a valid 10-digit Indian mobile number." };
    }
  } else if (number.length < 4 || number.length > 14) {
    return { ok: false, error: "Enter a valid phone number." };
  }
  // E.164 allows at most 15 digits including the country code.
  if (code.length - 1 + number.length > 15 || code.length - 1 + number.length < 8) {
    return { ok: false, error: "Enter a valid phone number." };
  }
  return { ok: true, code, number };
}

export function validateProfileInput(
  input: ProfileInput,
): { ok: true; value: CleanProfile } | { ok: false; errors: ProfileFieldErrors } {
  const errors: ProfileFieldErrors = {};
  const displayName = cleanText(input.displayName);
  const specialty = cleanText(input.specialty);
  const institute = cleanText(input.institute);

  const nameError = validateText(displayName, "Full name", PROFILE_LIMITS.name);
  if (nameError) errors.displayName = nameError;
  const specialtyError = validateText(specialty, "Specialty", PROFILE_LIMITS.specialty);
  if (specialtyError) errors.specialty = specialtyError;
    const designation = typeof input.designation === "string" ? input.designation.trim() : "";
  if (!designation) errors.designation = "Designation is required.";
  else if (!isDesignation(designation)) errors.designation = "Choose a designation from the list.";

  const instituteError = validateText(institute, "Institute", PROFILE_LIMITS.institute);
  if (instituteError) errors.institute = instituteError;

  const phone = validatePhone(input.phoneCountryCode, input.phoneNumber);
  if (!phone.ok) errors.phone = phone.error;

    if (Object.keys(errors).length > 0 || !phone.ok || !isDesignation(designation)) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      displayName,
      phoneCountryCode: phone.code,
      phoneNumber: phone.number,
      specialty,
      designation,
      institute,
    },
  };
}

export const FIELD_LABELS: Record<ProfileFieldKey, string> = {
  displayName: "Full name",
  phone: "Phone number",
  specialty: "Specialty / professional category",
  designation: "Designation",
  institute: "Institute / college / hospital",
};

export type StoredProfile = {
  display_name?: string | null;
  phone_country_code?: string | null;
  phone_number?: string | null;
  specialty?: string | null;
  designation?: string | null;
  institute?: string | null;
} | null;

export type MissingField = { field: ProfileFieldKey; label: string; reason: "missing" | "invalid" };

/**
 * Re-validates STORED values with the same rules as new input, so a value that
 * is present but malformed counts as invalid rather than complete.
 */
export function getMissingProfileFields(profile: StoredProfile): MissingField[] {
  const missing: MissingField[] = [];
  const p = profile ?? {};
  const push = (field: ProfileFieldKey, present: boolean, error: string | null) => {
    if (!present) missing.push({ field, label: FIELD_LABELS[field], reason: "missing" });
    else if (error) missing.push({ field, label: FIELD_LABELS[field], reason: "invalid" });
  };

  const name = cleanText(p.display_name);
  push("displayName", name.length > 0, name ? validateText(name, "Full name", PROFILE_LIMITS.name) : null);

  const hasPhone = Boolean(p.phone_country_code?.trim() || p.phone_number?.trim());
  const phone = hasPhone ? validatePhone(p.phone_country_code, p.phone_number) : null;
  push("phone", hasPhone, phone && !phone.ok ? phone.error : null);

  const specialty = cleanText(p.specialty);
  push("specialty", specialty.length > 0, specialty ? validateText(specialty, "Specialty", PROFILE_LIMITS.specialty) : null);

  const designation = typeof p.designation === "string" ? p.designation.trim() : "";
  push("designation", designation.length > 0, designation && !isDesignation(designation) ? "Invalid designation." : null);

  const institute = cleanText(p.institute);
  push("institute", institute.length > 0, institute ? validateText(institute, "Institute", PROFILE_LIMITS.institute) : null);

  return missing;
}

export const PROFILE_SELECT =
  "display_name, phone_country_code, phone_number, specialty, designation, institute";
