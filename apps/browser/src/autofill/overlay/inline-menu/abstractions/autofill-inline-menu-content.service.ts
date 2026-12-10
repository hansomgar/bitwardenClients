import { AutofillExtensionMessageParam } from "../../../content/abstractions/autofill-init";

export type InlineMenuExtensionMessageHandlers = {
  [key: string]: CallableFunction;
  closeAutofillInlineMenu: ({ message }: AutofillExtensionMessageParam) => void;
  appendAutofillInlineMenuToDom: ({ message }: AutofillExtensionMessageParam) => Promise<void>;
};

export interface AutofillInlineMenuContentService {
  messageHandlers: InlineMenuExtensionMessageHandlers;
  isElementInlineMenu(element: HTMLElement): boolean;
  getOwnedTagNames: () => string[];
  getUnownedTopLayerItems: (includeCandidates?: boolean) => NodeListOf<Element>;
  refreshTopLayerPosition: () => void;
  /**
   * Narrows the open list against typed text, delivered straight to the list iframe so filtering
   * does not wait on a background round trip.
   */
  narrowInlineMenuList: (value: string) => void;
  /** Whether the list is attached to the page, without asking the background. */
  isInlineMenuListOpen: () => boolean;
  destroy(): void;
}
