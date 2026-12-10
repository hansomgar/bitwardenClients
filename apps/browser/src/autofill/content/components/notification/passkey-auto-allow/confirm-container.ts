import createEmotion from "@emotion/css/create-instance";
import { html } from "lit";

import { Theme, ThemeTypes } from "@bitwarden/common/platform/enums";

import { I18n } from "../../common-types";
import { spacing, themes } from "../../constants/styles";
import { NotificationHeader } from "../header";

import {
  passkeyBodyStyles,
  passkeyButtonStyles,
  passkeyCardStyles,
  passkeyContextStyles,
  passkeyFooterStyles,
  passkeyGhostButtonStyles,
  passkeyPrimaryButtonStyles,
  passkeySeparatorStyles,
  passkeySubjectStyles,
} from "./card";
import { PasskeyAutoAllowConfirmParams, PasskeyAutoAllowConfirmType } from "./types";

export const componentClassPrefix = "passkey-auto-allow-confirm";

const { css, keyframes } = createEmotion({
  key: componentClassPrefix,
});

export type PasskeyAutoAllowConfirmProps = {
  handleContinue: (e: Event) => void;
  handleManual: (e: Event) => void;
  i18n: I18n;
  notificationTestId: string;
  params: PasskeyAutoAllowConfirmParams;
  /** Seconds left, used only for the button label. */
  remainingSeconds: number;
  theme?: Theme;
  type?: string;
};

/**
 * The drain runs as one linear animation across the whole window instead of stepping once per
 * second, so the bar reads as continuous time passing.
 *
 * `transform` is used rather than `width` so the animation stays on the compositor.
 */
const drain = keyframes`
  from { transform: scaleX(1); }
  to { transform: scaleX(0); }
`;

const trackStyles = (theme: Theme) => css`
  height: 3px;
  background-color: ${themes[theme].secondary["100"]};
  margin: 0 ${spacing["4"]} ${spacing["3"]};
  border-radius: 2px;
  overflow: hidden;
`;

/**
 * Deliberately independent of `remainingSeconds`: the label re-renders every second, and a class
 * that changed with it would restart the animation on each tick.
 */
const fillStyles = (theme: Theme, timeoutMs: number) => css`
  height: 100%;
  width: 100%;
  background-color: ${themes[theme].primary["600"]};
  transform-origin: left center;
  animation: ${drain} ${timeoutMs}ms linear forwards;
`;

/**
 * Asks whether the pending passkey may be used without the usual picker.
 *
 * The window is a chance to veto, not a gate: doing nothing lets the sign-in proceed, so the
 * countdown sits on the continue button and the draining track makes the default outcome
 * obvious. Choosing manual falls back to the normal picker rather than failing the request.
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
  const { site, account, timeoutMs } = params;

  const continueLabel =
    remainingSeconds > 0
      ? chrome.i18n.getMessage("passkeyAutoAllowContinueCountdown", [String(remainingSeconds)])
      : chrome.i18n.getMessage("passkeyAutoAllowContinue");

  const manualLabel = chrome.i18n.getMessage("passkeyAutoAllowManual");

  return html`
    <div
      class=${passkeyCardStyles(theme)}
      data-testid=${notificationTestId}
      data-notification-type=${type}
    >
      ${NotificationHeader({
        i18n,
        message: chrome.i18n.getMessage("passkeyAutoAllowConfirmTitle"),
        theme,
        handleCloseNotification: handleManual,
      })}
      <div class=${passkeyBodyStyles(theme)} data-testid="${notificationTestId}-body">
        <span class=${passkeySubjectStyles}>${account || site}</span>
        ${account
          ? html`<span class=${passkeySeparatorStyles(theme)}>·</span>
              <span class=${passkeyContextStyles(theme)}>${site}</span>`
          : null}
      </div>
      <div class=${passkeyFooterStyles}>
        <button
          type="button"
          class="${passkeyButtonStyles} ${passkeyGhostButtonStyles(theme)}"
          data-testid="${notificationTestId}-manual"
          title=${manualLabel}
          @click=${handleManual}
        >
          ${manualLabel}
        </button>
        <button
          type="button"
          class="${passkeyButtonStyles} ${passkeyPrimaryButtonStyles(theme)}"
          data-testid="${notificationTestId}-continue"
          title=${chrome.i18n.getMessage("passkeyAutoAllowContinue")}
          @click=${handleContinue}
        >
          ${continueLabel}
        </button>
      </div>
      <div class=${trackStyles(theme)} aria-hidden="true">
        <div class=${fillStyles(theme, timeoutMs)}></div>
      </div>
    </div>
  `;
}
