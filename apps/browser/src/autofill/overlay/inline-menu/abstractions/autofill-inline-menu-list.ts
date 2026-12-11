import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";

import { InlineMenuCipherData } from "../../../background/abstractions/overlay.background";
import { InlineMenuFillType } from "../../../enums/autofill-overlay.enum";

type AutofillInlineMenuListMessage = { command: string };

export type UpdateAutofillInlineMenuListCiphersParams = {
  ciphers: InlineMenuCipherData[];
  showInlineMenuAccountCreation?: boolean;
  /**
   * Set when the list is being narrowed by typed text. The rendered rows are reused instead of
   * rebuilt, so filtering does not re-fetch icons or reset the scroll position.
   */
  isNarrowingUpdate?: boolean;
  /**
   * Set when the list was opened by an explicit user action (shield button / arrow key).
   * An explicit open with zero candidates renders the no-results card; an automatic open with
   * zero candidates hides the list instead.
   */
  isExplicitOpen?: boolean;
};

export type UpdateAutofillInlineMenuListCiphersMessage = AutofillInlineMenuListMessage &
  UpdateAutofillInlineMenuListCiphersParams;

export type UpdateAutofillInlineMenuGeneratedPasswordMessage = AutofillInlineMenuListMessage & {
  generatedPassword: string;
};

export type InitAutofillInlineMenuListMessage = AutofillInlineMenuListMessage & {
  authStatus: AuthenticationStatus;
  styleSheetUrl: string;
  theme: string;
  translations: Record<string, string>;
  ciphers?: InlineMenuCipherData[];
  inlineMenuFillType?: InlineMenuFillType;
  showInlineMenuAccountCreation?: boolean;
  showPasskeysLabels?: boolean;
  portKey: string;
  token: string;
  generatedPassword?: string;
  showSaveLoginMenu?: boolean;
  showAnimations?: boolean;
  vaultListDisplayCount?: number;
  isExplicitOpen?: boolean;
};

export type AutofillInlineMenuListWindowMessageHandlers = {
  [key: string]: CallableFunction;
  initAutofillInlineMenuList: ({ message }: { message: InitAutofillInlineMenuListMessage }) => void;
  checkAutofillInlineMenuListFocused: () => void;
  updateAutofillInlineMenuListCiphers: ({
    message,
  }: {
    message: UpdateAutofillInlineMenuListCiphersMessage;
  }) => void;
  /**
   * Narrows the already-delivered list against the text typed into the username field.
   *
   * Sent straight from the content script to this iframe: the full list is already here, so
   * involving the background would add a round trip to every keystroke for no extra information.
   */
  narrowAutofillInlineMenuList: ({
    message,
  }: {
    message: NarrowAutofillInlineMenuListMessage;
  }) => void;
  updateAutofillInlineMenuGeneratedPassword: ({
    message,
  }: {
    message: UpdateAutofillInlineMenuGeneratedPasswordMessage;
  }) => void;
  focusAutofillInlineMenuList: () => void;
  adjustVaultListDisplayCount: ({
    message,
  }: {
    message: { availableHeight: number };
  }) => void;
};

export type NarrowAutofillInlineMenuListMessage = AutofillInlineMenuListMessage & {
  /** Current text of the username field; empty restores the full list. */
  value: string;
};
