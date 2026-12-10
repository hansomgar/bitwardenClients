/**
 * Types and payload for the "passkey auto-allow" notification bar.
 *
 * Kept next to the component so the bar can narrow on `type` without importing the whole
 * notification abstraction.
 */

export const PasskeyAutoAllowNotificationType = "passkey-auto-allow" as const;

export type PasskeyAutoAllowNotificationParams = {
  /** The relying party the credential belongs to, e.g. `github.com`. */
  site: string;
  /** The account name stored on the credential, when known. */
  account?: string | null;
  /** Whole minutes left in the auto-allow window at the time the notice was raised. */
  remainingMinutes: number;
};

/** Narrowing helper used by the bar to pick the right component. */
export function isPasskeyAutoAllowNotification(initData: {
  type?: string;
  params?: unknown;
}): initData is { type: typeof PasskeyAutoAllowNotificationType; params: PasskeyAutoAllowNotificationParams } {
  return (
    initData?.type === PasskeyAutoAllowNotificationType &&
    typeof (initData.params as PasskeyAutoAllowNotificationParams | undefined)?.site === "string"
  );
}
