import { PASSKEY_AUTO_ALLOW_DISK as PASSKEY_AUTO_ALLOW_STATE_DISK } from "@bitwarden/state";

import { UserKeyDefinition } from "../../platform/state";

import { PasskeyAutoAllowDuration } from "./passkey-auto-allow.types";

/**
 * The duration the user selected. Persisted so the dropdown keeps its value across restarts;
 * it does not by itself enable auto-allow because the window may already have expired.
 */
export const PASSKEY_AUTO_ALLOW_DURATION = new UserKeyDefinition<PasskeyAutoAllowDuration>(
  PASSKEY_AUTO_ALLOW_STATE_DISK,
  "passkeyAutoAllowDuration",
  {
    deserializer: (value) => value ?? PasskeyAutoAllowDuration.Never,
    clearOn: [],
  },
);

/**
 * Absolute timestamp at which the temporary auto-allow window closes, or `null` when the
 * feature is off.
 *
 * Storing the deadline rather than a countdown keeps the behaviour correct across restarts:
 * an untouched 8-hour window keeps running, and an expired one is simply ignored. Nothing
 * clears it on lock, because the vault lock already gates every passkey operation before
 * this check is reached — the deadline only decides whether a click is still required.
 */
export const PASSKEY_AUTO_ALLOW_EXPIRES_AT = new UserKeyDefinition<number | null>(
  PASSKEY_AUTO_ALLOW_STATE_DISK,
  "passkeyAutoAllowExpiresAt",
  {
    deserializer: (value) => value ?? null,
    clearOn: [],
  },
);
