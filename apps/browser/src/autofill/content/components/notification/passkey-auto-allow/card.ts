import { css } from "@emotion/css";

import { Theme, ThemeTypes } from "@bitwarden/common/platform/enums";

import { spacing, themes } from "../../constants/styles";
import { componentClassPrefix as notificationHeaderClassPrefix } from "../header";

/**
 * Green for a completed action.
 *
 * The light theme's `success` tokens are a copy of its `info` tokens upstream, so they render
 * blue; a literal green is used there instead. The dark theme's success token is already green.
 */
const successText = (theme: Theme) =>
  theme === ThemeTypes.Dark ? themes[theme].success["600"] : `rgba(11, 111, 21)`;

/**
 * Tints the header title green. Scoped to the header's own class so the close button and body
 * text keep their normal colours.
 */
export const passkeySuccessHeaderStyles = (theme: Theme) => css`
  [class*="${notificationHeaderClassPrefix}-"] span {
    color: ${successText(theme)};
  }
`;

/**
 * Shared card shell for the passkey notices.
 *
 * Mirrors `notificationContainerStyles` so these notices read as the same kind of object as the
 * save-login bar: one bordered card holding header, text and actions, rather than three stacked
 * strips. Absolute positioning also keeps the card out of normal flow, which matters because the
 * bar document keeps the browser's default body margin — an in-flow card would overflow it and
 * produce a scrollbar.
 */
export const passkeyCardStyles = (theme: Theme) => css`
  position: absolute;
  top: 0;
  right: 20px;
  width: 400px;
  max-width: calc(100vw - 40px);
  border: 1px solid ${themes[theme].secondary["300"]};
  border-radius: ${spacing["4"]};
  box-shadow: -2px 4px 6px 0px #0000001a;
  background-color: ${themes[theme].background.alt};
  overflow: hidden;
`;

export const passkeyBodyStyles = (theme: Theme) => css`
  padding: ${spacing["3"]} ${spacing["4"]} ${spacing["2"]};
  font-size: 14px;
  line-height: 1.45;
  color: ${themes[theme].text.main};
`;

/**
 * The subject of the notice — the account being signed in. It carries the weight because that
 * is what the user has to recognise; the site is already obvious from the page they are on.
 */
export const passkeySubjectStyles = css`
  font-weight: 600;
`;

/** Supporting context: the site, the time left. Quieter than the subject. */
export const passkeyContextStyles = (theme: Theme) => css`
  color: ${themes[theme].text.muted};
`;

export const passkeySeparatorStyles = (theme: Theme) => css`
  color: ${themes[theme].secondary["500"]};
  margin: 0 ${spacing["1.5"]};
`;

export const passkeyMetaStyles = (theme: Theme) => css`
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: ${themes[theme].text.muted};
`;

export const passkeyFooterStyles = css`
  display: flex;
  gap: ${spacing["2"]};
  padding: ${spacing["2"]} ${spacing["4"]} ${spacing["3"]};
`;

/** Base action button, matching `ActionButton` geometry. */
export const passkeyButtonStyles = css`
  font-size: 14px;
  font-weight: 500;
  border: 1px solid transparent;
  border-radius: 9999px;
  padding: ${spacing["1"]} ${spacing["3"]};
  flex: 1;
  text-align: center;
  cursor: pointer;
  line-height: 20px;
`;

/** The default outcome, so it carries the primary colour. */
export const passkeyPrimaryButtonStyles = (theme: Theme) => css`
  background-color: ${themes[theme].primary["600"]};
  color: ${themes[theme].text.contrast};

  &:hover {
    border-color: ${themes[theme].primary["700"]};
    background-color: ${themes[theme].primary["700"]};
  }
`;

/**
 * The opt-out. Deliberately quieter than the primary action: two equally bright buttons read as
 * two separate objects rather than one decision.
 */
export const passkeyGhostButtonStyles = (theme: Theme) => css`
  background-color: transparent;
  border-color: ${themes[theme].secondary["300"]};
  color: ${themes[theme].text.main};

  &:hover {
    background-color: ${themes[theme].background.alt2};
  }
`;
