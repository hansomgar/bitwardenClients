import createEmotion from "@emotion/css/create-instance";
import { html } from "lit";

import { Theme, ThemeTypes } from "@bitwarden/common/platform/enums";

import { ActionButton } from "../../buttons/action-button";
import { I18n } from "../../common-types";
import { spacing, themes } from "../../constants/styles";
import { NotificationHeader } from "../header";

import { PasskeyAutoAllowConfirmParams, PasskeyAutoAllowConfirmType } from "./types";

export const componentClassPrefix = "passkey-auto-allow-confirm";

const { css } = createEmotion({
  key: componentClassPrefix,
});

export type PasskeyAutoAllowConfirmProps = {
  handleContinue: (e: Event) => void;
  handleManual: (e: Event) => void;
  i18n: I18n;
  notificationTestId: string;
  params: PasskeyAutoAllowConfirmParams;
  /** Seconds left before the window closes on its own; drives the button label. */
  remainingSeconds: number;
  theme?: Theme;
  type?: string;
};

const bodyStyles = (theme: Theme) =>
  css({
    display: "flex",
    flexDirection: "column",
    gap: spacing["2"],
    padding: `${spacing["2"]} ${spacing["4"]}`,
    margin: 0,
    fontSize: "14px",
    lineHeight: "1.4",
    color: themes[theme].text.main,
    backgroundColor: themes[theme].background.alt,
  });

const footerStyles = css({
  display: "flex",
  gap: spacing["2"],
  padding: `${spacing["2"]} ${spacing["4"]} ${spacing["3"]}`,
  backgroundColor: "transparent",
});

/**
 * Asks whether the pending passkey may be used without the usual picker.
 *
 * The window is a chance to veto, not a gate: doing nothing lets the sign-in proceed, so the
 * countdown lives on the continue button to make the default outcome obvious. Choosing manual
 * falls back to the normal credential picker rather than failing the request.
 */
export function PasskeyAutoAllowConfirmNotification({
  handleContinue,
  handleManual,
  i18n,
  notificationTestId,
  params,
  remainingSeconds,
  theme = ThemeTypes.Light,
  type = PasskeyAutoAllowConfirmType,
}: PasskeyAutoAllowConfirmProps) {
  const { site, account } = params;

  const body = account
    ? chrome.i18n.getMessage("passkeyAutoAllowConfirmBody", [site, account])
    : chrome.i18n.getMessage("passkeyAutoAllowConfirmBodyNoAccount", [site]);

  const continueLabel =
    remainingSeconds > 0
      ? chrome.i18n.getMessage("passkeyAutoAllowContinueCountdown", [String(remainingSeconds)])
      : chrome.i18n.getMessage("passkeyAutoAllowContinue");

  return html`
    <div
      class=${css({ width: "100%", display: "flex", flexDirection: "column" })}
      data-testid=${notificationTestId}
      data-notification-type=${type}
    >
      ${NotificationHeader({
        i18n,
        message: chrome.i18n.getMessage("passkeyAutoAllowConfirmTitle"),
        theme,
        handleCloseNotification: handleManual,
      })}
      <div class=${bodyStyles(theme)} data-testid="${notificationTestId}-body">
        <span>${body}</span>
      </div>
      <div class=${footerStyles}>
        ${ActionButton({
          handleClick: handleManual,
          buttonText: chrome.i18n.getMessage("passkeyAutoAllowManual"),
          dataTestId: `${notificationTestId}-manual`,
          theme,
          fullWidth: true,
          title: chrome.i18n.getMessage("passkeyAutoAllowManual"),
        })}
        ${ActionButton({
          handleClick: handleContinue,
          buttonText: continueLabel,
          dataTestId: `${notificationTestId}-continue`,
          theme,
          fullWidth: true,
          title: chrome.i18n.getMessage("passkeyAutoAllowContinue"),
        })}
      </div>
    </div>
  `;
}
