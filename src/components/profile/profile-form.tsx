"use client";

import { useEffect, useId, useRef, useState, useTransition, type CSSProperties, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateProfile } from "@/app/actions/profile";
import {
  COUNTRY_CODE_SUGGESTIONS,
  DEFAULT_COUNTRY_CODE,
  DESIGNATIONS,
  PROFILE_LIMITS,
  validateProfileInput,
  type ProfileFieldErrors,
} from "@/lib/profile/validation";

export type ProfileFormInitial = {
  displayName: string;
  phoneCountryCode: string;
  phoneNumber: string;
  specialty: string;
  designation: string;
  institute: string;
};

type Props = {
  title?: string;
  startLocked?: boolean;
  initial: ProfileFormInitial;
  email?: string;
  /** Sanitised on the server before use. */
  next?: string;
  submitLabel?: string;
};

function Required() {
  return (
    <span aria-hidden="true" style={{ color: "var(--danger-text)", marginLeft: "0.2rem" }}>
      *
    </span>
  );
}

export function ProfileForm({title, initial, startLocked, email, next, submitLabel = "Save changes" }: Props) {
  const router = useRouter();
  const uid = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  const normalizedInitial: ProfileFormInitial = {
    ...initial,
    phoneCountryCode: initial.phoneCountryCode || DEFAULT_COUNTRY_CODE,
  };

  const [values, setValues] = useState<ProfileFormInitial>(normalizedInitial);
  const [baseline, setBaseline] = useState<ProfileFormInitial>(normalizedInitial);
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isEditing, setIsEditing] = useState(!(startLocked ?? false));

  const isDirty =
    values.displayName !== baseline.displayName ||
    values.phoneCountryCode !== baseline.phoneCountryCode ||
    values.phoneNumber !== baseline.phoneNumber ||
    values.specialty !== baseline.specialty ||
    values.designation !== baseline.designation ||
    values.institute !== baseline.institute;

  useEffect(() => {
    if (isEditing) {
      nameInputRef.current?.focus();
    }
  }, [isEditing]);

  useEffect(() => {
    if (!isEditing) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setValues(baseline);
        setErrors({});
        setFormError("");
        setIsEditing(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isEditing, baseline]);

  const set = (key: keyof ProfileFormInitial) => (value: string) => {
    setSaved(false);
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setSaved(false);

    // Browser check for quick feedback. The server validates again.
    const check = validateProfileInput(values);
    if (!check.ok) {
      setErrors(check.errors);
      return;
    }
    setErrors({});

    const formData = new FormData();
    formData.set("displayName", values.displayName);
    formData.set("phoneCountryCode", values.phoneCountryCode);
    formData.set("phoneNumber", values.phoneNumber);
    formData.set("specialty", values.specialty);
    formData.set("designation", values.designation);
    formData.set("institute", values.institute);
    if (next) formData.set("next", next);

    startTransition(async () => {
      try {
        const result = await updateProfile(formData);
        if (!result.ok) {
          setErrors(result.fieldErrors ?? {});
          if (result.error) setFormError(result.error);
          return;
        }
        setSaved(true);
        setBaseline(values);
        setIsEditing(false);
        toast.success("Profile saved.");
        if (result.redirectTo) {
          router.replace(result.redirectTo);
        }
        router.refresh();
      } catch {
        setFormError("Something went wrong. Please try again.");
      }
    });
  }

  const id = (name: string) => `${uid}-${name}`;
  const describedBy = (name: keyof ProfileFieldErrors, hint?: boolean) =>
    [errors[name] ? id(`${name}-error`) : null, hint ? id(`${name}-hint`) : null]
      .filter(Boolean)
      .join(" ") || undefined;

  if (!isEditing) {
    const fullPhone = values.phoneNumber
      ? `${values.phoneCountryCode} ${values.phoneNumber}`.trim()
      : "Not provided";

    return (
      <div className="form-stack">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem" }}>
          {title && (
            <h2 className="section-title" style={{ fontSize: "1.1rem", margin: 0 }}>
              {title}
            </h2>
          )}
          <button
            type="button"
            className="secondary-button"
            style={{
              fontSize: "0.875rem",
              padding: "0.3rem 0.75rem",
              minHeight: "unset",
              lineHeight: 1.3,
            }}
            onClick={() => {
              setSaved(false);
              setIsEditing(true);
            }}
          >
            Edit
          </button>
        </div>

        <dl style={{ display: "grid", gap: "0.85rem", margin: 0 }}>
          <div>
            <dt className="field-hint" style={{ margin: 0 }}>Full name</dt>
            <dd style={{ margin: "0.15rem 0 0", fontWeight: 500 }}>
              {values.displayName || "Not provided"}
            </dd>
          </div>
          {email !== undefined && (
            <div>
              <dt className="field-hint" style={{ margin: 0 }}>Email address</dt>
              <dd style={{ margin: "0.15rem 0 0", fontWeight: 500 }}>{email}</dd>
            </div>
          )}
          <div>
            <dt className="field-hint" style={{ margin: 0 }}>Phone number</dt>
            <dd style={{ margin: "0.15rem 0 0", fontWeight: 500 }}>{fullPhone}</dd>
          </div>
          <div>
            <dt className="field-hint" style={{ margin: 0 }}>Specialty</dt>
            <dd style={{ margin: "0.15rem 0 0", fontWeight: 500 }}>
              {values.specialty || "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="field-hint" style={{ margin: 0 }}>Designation</dt>
            <dd style={{ margin: "0.15rem 0 0", fontWeight: 500 }}>
              {DESIGNATIONS.find((d) => d.value === values.designation)?.label || "Not provided"}
            </dd>
          </div>
          <div>
            <dt className="field-hint" style={{ margin: 0 }}>Institute</dt>
            <dd style={{ margin: "0.15rem 0 0", fontWeight: 500 }}>
              {values.institute || "Not provided"}
            </dd>
          </div>
        </dl>

        {saved && !next && <p role="status" className="success-box">Your profile has been saved.</p>}
      </div>
    );
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate aria-busy={pending}>
      {title && (
        <h2 className="section-title" style={{ fontSize: "1.1rem", margin: 0 }}>
          {title}
        </h2>
      )}
      {!startLocked && (
            <p className="muted-copy mt-2 text-sm" role="status">
              Some details are missing.
            </p>
          )}
      <p className="field-hint" style={{ marginTop: 0 }}>
        Fields marked <span style={{ color: "var(--danger-text)" }}>*</span> are required.
      </p>

      <div>
        <label className="field-label" htmlFor={id("displayName")}>
          Full name <Required />
        </label>
        <input
          ref={nameInputRef}
          id={id("displayName")}
          name="displayName"
          disabled={pending}
          className="field-input mt-2"
          autoComplete="name"
          maxLength={PROFILE_LIMITS.name.max}
          value={values.displayName}
          onChange={(e) => set("displayName")(e.target.value)}
          aria-required="true"
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={describedBy("displayName")}
        />
        {errors.displayName && (
          <p id={id("displayName-error")} role="alert" className="field-hint" style={{ color: "var(--danger-text)" }}>
            {errors.displayName}
          </p>
        )}
      </div>

      {email !== undefined && (
        <div>
          <label className="field-label" htmlFor={id("email")}>Email address</label>
          <input
            id={id("email")}
            className="field-input mt-2"
            value={email}
            readOnly
            aria-readonly="true"
            autoComplete="email"
            style={{ opacity: 0.75 }}
          />
          <span className="field-hint">Your email is managed by your sign-in and can’t be changed here.</span>
        </div>
      )}

      <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend className="field-label">
          Phone number <Required />
        </legend>
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
          <div style={{ flex: "0 0 6.5rem" }}>
            <label className="sr-only" htmlFor={id("code")} style={srOnly}>Country code</label>
            <input
              id={id("code")}
              name="phoneCountryCode"
              disabled={pending}
              className="field-input"
              inputMode="tel"
              autoComplete="tel-country-code"
              list={id("codes")}
              placeholder="+91"
              maxLength={6}
              value={values.phoneCountryCode}
              onChange={(e) => set("phoneCountryCode")(e.target.value)}
              aria-required="true"
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={describedBy("phone", true)}
            />
            <datalist id={id("codes")}>
              {COUNTRY_CODE_SUGGESTIONS.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </datalist>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <label className="sr-only" htmlFor={id("number")} style={srOnly}>Phone number without country code</label>
            <input
              id={id("number")}
              name="phoneNumber"
              disabled={pending}
              className="field-input"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="98765 43210"
              maxLength={20}
              value={values.phoneNumber}
              onChange={(e) => set("phoneNumber")(e.target.value)}
              aria-required="true"
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={describedBy("phone", true)}
            />
          </div>
        </div>
        <span id={id("phone-hint")} className="field-hint">
          Choose or type your country code, then enter the number without it.
        </span>
        {errors.phone && (
          <p id={id("phone-error")} role="alert" className="field-hint" style={{ color: "var(--danger-text)" }}>
            {errors.phone}
          </p>
        )}
      </fieldset>

      <div>
        <label className="field-label" htmlFor={id("specialty")}>
          Specialty <Required />
        </label>
        <input
          id={id("specialty")}
          name="specialty"
          disabled={pending}
          className="field-input mt-2"
          placeholder="e.g. Emergency Medicine resident, MBBS intern"
          maxLength={PROFILE_LIMITS.specialty.max}
          value={values.specialty}
          onChange={(e) => set("specialty")(e.target.value)}
          aria-required="true"
          aria-invalid={errors.specialty ? true : undefined}
          aria-describedby={describedBy("specialty")}
        />
        {errors.specialty && (
          <p id={id("specialty-error")} role="alert" className="field-hint" style={{ color: "var(--danger-text)" }}>
            {errors.specialty}
          </p>
        )}
      </div>

      <div>
        <label className="field-label" htmlFor={id("designation")}>
          Designation <Required />
        </label>
        <select
          id={id("designation")}
          name="designation"
          disabled={pending}
          className="field-input mt-2"
          value={values.designation}
          onChange={(e) => set("designation")(e.target.value)}
          aria-required="true"
          aria-invalid={errors.designation ? true : undefined}
          aria-describedby={describedBy("designation")}
        >
          <option value="">Select your designation</option>
          {DESIGNATIONS.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
        {errors.designation && (
          <p id={id("designation-error")} role="alert" className="field-hint" style={{ color: "var(--danger-text)" }}>
            {errors.designation}
          </p>
        )}
      </div>

      <div>
        <label className="field-label" htmlFor={id("institute")}>
          Institute <Required />
        </label>
        <input
          id={id("institute")}
          name="institute"
          disabled={pending}
          className="field-input mt-2"
          autoComplete="organization"
          maxLength={PROFILE_LIMITS.institute.max}
          value={values.institute}
          onChange={(e) => set("institute")(e.target.value)}
          aria-required="true"
          aria-invalid={errors.institute ? true : undefined}
          aria-describedby={describedBy("institute")}
        />
        {errors.institute && (
          <p id={id("institute-error")} role="alert" className="field-hint" style={{ color: "var(--danger-text)" }}>
            {errors.institute}
          </p>
        )}
      </div>

      {formError && <p role="alert" className="error-box">{formError}</p>}

      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="submit" className="primary-button w-full" disabled={pending || !isDirty}>
          {pending ? "Saving…" : submitLabel}
        </button>
        {startLocked && (
          <button
            type="button"
            className="secondary-button"
            disabled={pending}
            onClick={() => {
              setValues(baseline);
              setErrors({});
              setFormError("");
              setIsEditing(false);
            }}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

const srOnly: CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0,0,0,0)",
  whiteSpace: "nowrap",
  border: 0,
};