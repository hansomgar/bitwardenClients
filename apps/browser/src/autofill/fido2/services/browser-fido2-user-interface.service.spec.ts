import { of } from "rxjs";

import { PasskeyAutoAllowDuration } from "@bitwarden/common/auth/passkey-auto-allow";

import { BrowserFido2UserInterfaceSession } from "./browser-fido2-user-interface.service";

describe("BrowserFido2UserInterfaceSession passkey result notice", () => {
  it("passes a permanent flag instead of converting the far-future deadline to minutes", async () => {
    const showPasskeyAutoAllowNotice = jest.fn().mockResolvedValue(true);
    const tab = { id: 1, url: "https://1panel.cubs" } as chrome.tabs.Tab;
    const context = {
      tab,
      passkeyAutoAllowService: {
        duration$: of(PasskeyAutoAllowDuration.Permanent),
        // Deliberately huge: the implementation must not read it as a minute count.
        remainingMs$: of(Number.MAX_SAFE_INTEGER),
      },
      getNotificationBackground: () => ({ showPasskeyAutoAllowNotice }),
      systemNotificationService: { create: jest.fn() },
      i18nService: { t: jest.fn() },
    };

    await (BrowserFido2UserInterfaceSession.prototype as any).notifyPasskeyAutoAllowed.call(
      context,
      { site: "1panel.cubs", userName: "hsg1panel" },
    );

    expect(showPasskeyAutoAllowNotice).toHaveBeenCalledWith(
      tab,
      "1panel.cubs",
      "hsg1panel",
      0,
      true,
    );
  });

  it("keeps a fixed duration in minutes and marks it non-permanent", async () => {
    const showPasskeyAutoAllowNotice = jest.fn().mockResolvedValue(true);
    const tab = { id: 1, url: "https://1panel.cubs" } as chrome.tabs.Tab;
    const context = {
      tab,
      passkeyAutoAllowService: {
        duration$: of(PasskeyAutoAllowDuration.OneHour),
        remainingMs$: of(27 * 60_000),
      },
      getNotificationBackground: () => ({ showPasskeyAutoAllowNotice }),
      systemNotificationService: { create: jest.fn() },
      i18nService: { t: jest.fn() },
    };

    await (BrowserFido2UserInterfaceSession.prototype as any).notifyPasskeyAutoAllowed.call(
      context,
      { site: "1panel.cubs", userName: "hsg1panel" },
    );

    expect(showPasskeyAutoAllowNotice).toHaveBeenCalledWith(
      tab,
      "1panel.cubs",
      "hsg1panel",
      27,
      false,
    );
  });
});
