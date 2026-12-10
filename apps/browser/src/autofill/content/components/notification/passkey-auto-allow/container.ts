import createEmotion from "@emotion/css/create-instance";
import { html } from "lit";

import { Theme, ThemeTypes } from "@bitwarden/common/platform/enums";

import { I18n } from "../../common-types";
import { spacing, themes } from "../../constants/styles";
import { NotificationHeader, componentClassPrefix as headerPrefix } from "../header";

import {
  PasskeyAutoAllowNotificationParams,
  PasskeyAutoAllowNotificationType,
} from "./types";

export const componentClassPrefix = "passkey-auto-allow-notification";

const { css } = createEmotion({
  key: componentClassPrefix,
});

export type PasskeyAutoAllowNotificationProps = {
  handleCloseNotification: (e: Event) => void;
  i18n: I18n;
  notificationTestId: string;
  params: PasskeyAutoAllowNotificationParams;
  theme?: Theme;
  type?: string;
};

const bodyStyles = (theme: Theme) =>
  css({
    display: "flex",
    flexDirection: "column",
    gap: spacing["1"],
    padding: `${spacing["2"]} ${spacing["4"]} ${spacing["3"]}`,
    margin: 0,
    fontSize: "14px",
    lineHeight: "1.4",
    color: themes[theme].text.main,
    backgroundColor: themes[theme].background.alt,
    borderBottomLeftRadius: spacing["1"],
    borderBottomRightRadius: spacing["1"],
  });

const remainingStyles = (theme: Theme) =>
  css({
    fontSize: "13px",
    color: themes[theme].text.muted,
  });

/**
 * Page-level bar announcing that a passkey was used without asking the user to confirm.
 *
 * The window is temporary by design, so the remaining time is shown alongside the site and
 * account: that is the information a user needs to confirm the behaviour is what they asked
 * for, and to notice when it is about to lapse.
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

  // `chrome.i18n.getMessage` performs the placeholder substitution, so the values are passed
  // here rather than being spliced into the template in this file. Doing it any other way
  // would leave the raw `$SITE$` marker visible to the user.
  const message = account
    ? chrome.i18n.getMessage("passkeyAutoAllowNotice", [site, account])
    : chrome.i18n.getMessage("passkeyAutoAllowNoticeNoUser", [site]);

  const remaining = chrome.i18n.getMessage("passkeyAutoAllowRemaining", [
    String(remainingMinutes),
  ]);

  return html`
    <div
      class=${css({ width: "100%", display: "flex", flexDirection: "column" })}
      data-testid=${notificationTestId}
      data-notification-type=${type}
    >
      ${NotificationHeader({
        i18n,
        message: i18n.passkeyAutoAllowNoticeTitle,
        theme,
        handleCloseNotification,
      })}
      <div class=${bodyStyles(theme)} data-testid="${notificationTestId}-body">
        <span>${message}</span>
        <span class=${remainingStyles(theme)} data-testid="${notificationTestId}-remaining">
          ${remaining}
        </span>
      </div>
    </div>
  `;
}
