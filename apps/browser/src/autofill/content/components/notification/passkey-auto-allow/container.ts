import { html } from "lit";

import { Theme, ThemeTypes } from "@bitwarden/common/platform/enums";

import { I18n } from "../../common-types";
import { NotificationHeader } from "../header";

import {
  passkeyBodyStyles,
  passkeyCardStyles,
  passkeyMetaStyles,
  passkeySiteStyles,
} from "./card";
import {
  PasskeyAutoAllowNotificationParams,
  PasskeyAutoAllowNotificationType,
} from "./types";

export const componentClassPrefix = "passkey-auto-allow-notification";

export type PasskeyAutoAllowNotificationProps = {
  handleCloseNotification: (e: Event) => void;
  i18n: I18n;
  notificationTestId: string;
  params: PasskeyAutoAllowNotificationParams;
  theme?: Theme;
  type?: string;
};

/**
 * Reports that a passkey was used without the picker, in the same card shell as the question
 * that preceded it so the two read as one flow.
 *
 * The account and the time left sit on a quieter second line: the site is what the user needs to
 * recognise, the rest is supporting detail.
 */
export function PasskeyAutoAllowNotification({
  handleCloseNotification,
  i18n,
  notificationTestId,
  params,
  theme = ThemeTypes.Light,
  type = PasskeyAutoAllowNotificationType,
}: PasskeyAutoAllowNotificationProps) {
  const { site, account, remainingMinutes } = params;

  const remaining = chrome.i18n.getMessage("passkeyAutoAllowRemaining", [
    String(remainingMinutes),
  ]);

  const meta = account ? `${account} · ${remaining}` : remaining;

  return html`
    <div
      class=${passkeyCardStyles(theme)}
      data-testid=${notificationTestId}
      data-notification-type=${type}
    >
      ${NotificationHeader({
        i18n,
        message: chrome.i18n.getMessage("passkeyAutoAllowNoticeTitle"),
        theme,
        handleCloseNotification,
      })}
      <div class=${passkeyBodyStyles(theme)} data-testid="${notificationTestId}-body">
        <div>
          ${chrome.i18n.getMessage("passkeyAutoAllowNoticePrefix")}
          <span class=${passkeySiteStyles}>${site}</span>
          ${chrome.i18n.getMessage("passkeyAutoAllowNoticeSuffix")}
        </div>
        <span class=${passkeyMetaStyles(theme)} data-testid="${notificationTestId}-remaining">
          ${meta}
        </span>
      </div>
    </div>
  `;
}
