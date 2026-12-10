import { Observable } from "rxjs";

import { PasskeyAutoAllowDuration } from "./passkey-auto-allow.types";

/**
 * Manages the temporary window during which passkey authentication for a single matching
 * credential happens without asking the user to confirm.
 *
 * The window starts when the user picks an option in the dropdown and ends when its
 * deadline passes. It deliberately carries no notion of vault locking: the vault lock
 * already gates every passkey operation upstream, so this service only answers "would a
 * click still be required right now?".
 */
export abstract class PasskeyAutoAllowServiceAbstraction {
  /** The duration the user selected. `Never` means the feature is off. */
  abstract duration$: Observable<PasskeyAutoAllowDuration>;

  /** Absolute deadline of the current window, or `null` when disabled. */
  abstract expiresAt$: Observable<number | null>;

  /** Remaining milliseconds in the current window; `0` when inactive or expired. */
  abstract remainingMs$: Observable<number>;

  /** Whether a passkey may be used right now without asking the user to confirm. */
  abstract isActive(): Promise<boolean>;

  /**
   * Starts a new window for the given duration, replacing any existing one. Passing `Never`
   * closes the window immediately.
   */
  abstract setDuration(duration: PasskeyAutoAllowDuration): Promise<void>;

  /**
   * Whether a notice about this relying party may be shown now. Callers use it to avoid
   * repeating the message when a site re-runs WebAuthn in a loop.
   *
   * Throttled per site to one message a minute.
   */
  abstract shouldNotify(rpId: string): boolean;
}
