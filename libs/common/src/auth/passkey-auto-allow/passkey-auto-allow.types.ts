/**
 * How long a passkey may be used without asking the user to confirm.
 *
 * `Never` keeps the official behaviour: every passkey authentication shows the picker and
 * waits for a click. Every other value opens a temporary window during which a single
 * matching credential is used automatically.
 */
export const PasskeyAutoAllowDuration = Object.freeze({
  Never: "never",
  TenMinutes: "10m",
  ThirtyMinutes: "30m",
  OneHour: "1h",
  TwoHours: "2h",
  FourHours: "4h",
  EightHours: "8h",
  TwelveHours: "12h",
  TwentyFourHours: "24h",
  Permanent: "permanent",
} as const);

export type PasskeyAutoAllowDuration =
  (typeof PasskeyAutoAllowDuration)[keyof typeof PasskeyAutoAllowDuration];

/**
 * Duration of each option in milliseconds. `Permanent` is represented by the largest safe
 * timestamp rather than `Infinity`, because the value is persisted to disk as a number.
 */
export const PASSKEY_AUTO_ALLOW_DURATION_MS: Record<PasskeyAutoAllowDuration, number | null> = {
  [PasskeyAutoAllowDuration.Never]: null,
  [PasskeyAutoAllowDuration.TenMinutes]: 10 * 60_000,
  [PasskeyAutoAllowDuration.ThirtyMinutes]: 30 * 60_000,
  [PasskeyAutoAllowDuration.OneHour]: 60 * 60_000,
  [PasskeyAutoAllowDuration.TwoHours]: 2 * 60 * 60_000,
  [PasskeyAutoAllowDuration.FourHours]: 4 * 60 * 60_000,
  [PasskeyAutoAllowDuration.EightHours]: 8 * 60 * 60_000,
  [PasskeyAutoAllowDuration.TwelveHours]: 12 * 60 * 60_000,
  [PasskeyAutoAllowDuration.TwentyFourHours]: 24 * 60 * 60_000,
  // Far in the future, but still a valid finite timestamp.
  [PasskeyAutoAllowDuration.Permanent]: Number.MAX_SAFE_INTEGER - Date.now(),
};

/** All options in display order, used to build the settings dropdown. */
export const PASSKEY_AUTO_ALLOW_OPTIONS: PasskeyAutoAllowDuration[] = [
  PasskeyAutoAllowDuration.Never,
  PasskeyAutoAllowDuration.TenMinutes,
  PasskeyAutoAllowDuration.ThirtyMinutes,
  PasskeyAutoAllowDuration.OneHour,
  PasskeyAutoAllowDuration.TwoHours,
  PasskeyAutoAllowDuration.FourHours,
  PasskeyAutoAllowDuration.EightHours,
  PasskeyAutoAllowDuration.TwelveHours,
  PasskeyAutoAllowDuration.TwentyFourHours,
  PasskeyAutoAllowDuration.Permanent,
];

/** i18n key for each option label. */
export const PASSKEY_AUTO_ALLOW_LABEL_KEYS: Record<PasskeyAutoAllowDuration, string> = {
  [PasskeyAutoAllowDuration.Never]: "passkeyAutoAllowNever",
  [PasskeyAutoAllowDuration.TenMinutes]: "passkeyAutoAllowTenMinutes",
  [PasskeyAutoAllowDuration.ThirtyMinutes]: "passkeyAutoAllowThirtyMinutes",
  [PasskeyAutoAllowDuration.OneHour]: "passkeyAutoAllowOneHour",
  [PasskeyAutoAllowDuration.TwoHours]: "passkeyAutoAllowTwoHours",
  [PasskeyAutoAllowDuration.FourHours]: "passkeyAutoAllowFourHours",
  [PasskeyAutoAllowDuration.EightHours]: "passkeyAutoAllowEightHours",
  [PasskeyAutoAllowDuration.TwelveHours]: "passkeyAutoAllowTwelveHours",
  [PasskeyAutoAllowDuration.TwentyFourHours]: "passkeyAutoAllowTwentyFourHours",
  [PasskeyAutoAllowDuration.Permanent]: "passkeyAutoAllowPermanent",
};

/** Storage location for the passkey auto-allow settings, scoped per account. */
export const PASSKEY_AUTO_ALLOW_DISK = "passkeyAutoAllow" as const;
