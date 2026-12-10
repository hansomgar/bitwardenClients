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
  /** True when the selected duration never expires; do not convert it into minutes. */
  permanent?: boolean;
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

export const PasskeyAutoAllowConfirmType = "passkey-auto-allow-confirm" as const;

/**
 * Payload for the pre-allow question. Unlike the result notice this one is a live decision:
 * the ceremony is blocked until the user answers or the window elapses.
 */
export type PasskeyAutoAllowConfirmParams = {
  site: string;
  account?: string | null;
  /** Correlates the answer with the pending request held in the background. */
  requestId: string;
  /** Length of the veto window, used to drive the on-button countdown. */
  timeoutMs: number;
};

export function isPasskeyAutoAllowConfirmNotification(initData: {
  type?: string;
  params?: unknown;
}): initData is {
  type: typeof PasskeyAutoAllowConfirmType;
  params: PasskeyAutoAllowConfirmParams;
} {
  const params = initData?.params as PasskeyAutoAllowConfirmParams | undefined;
  return (
    initData?.type === PasskeyAutoAllowConfirmType &&
    typeof params?.site === "string" &&
    typeof params?.requestId === "string"
  );
}
