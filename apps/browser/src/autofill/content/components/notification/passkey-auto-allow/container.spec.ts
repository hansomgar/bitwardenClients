import { ThemeTypes } from "@bitwarden/common/platform/enums";

import { mockI18n } from "../../lit-stories/mock-data";

import { PasskeyAutoAllowNotification } from "./container";

// The project test config does not process Lit's ESM module definitions, so mirror the existing
// notification tests and assert the rendered template values instead of mounting the component.
jest.mock("lit", () => ({
  html: jest.fn((_strings: TemplateStringsArray, ...values: any[]) => values),
  nothing: Symbol("nothing"),
}));
jest.mock("../header", () => ({
  NotificationHeader: jest.fn(),
  componentClassPrefix: "header",
}));
jest.mock("./card", () => ({
  passkeyBodyStyles: jest.fn(() => ""),
  passkeyCardStyles: jest.fn(() => ""),
  passkeyMetaStyles: jest.fn(() => ""),
  passkeySubjectStyles: "",
  passkeySuccessHeaderStyles: jest.fn(() => ""),
}));

describe("PasskeyAutoAllowNotification", () => {
  const baseProps = {
    handleCloseNotification: jest.fn(),
    i18n: mockI18n,
    notificationTestId: "passkey-auto-allow-notification-bar",
    theme: ThemeTypes.Light,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows 永久生效 instead of converting a permanent window into minutes", () => {
    PasskeyAutoAllowNotification({
      ...baseProps,
      params: {
        site: "1panel.cubs",
        account: "hsg1panel",
        remainingMinutes: 0,
        permanent: true,
      },
    });

    expect(chrome.i18n.getMessage).toHaveBeenCalledWith("passkeyAutoAllowPermanentActive");
    expect(chrome.i18n.getMessage).not.toHaveBeenCalledWith(
      "passkeyAutoAllowRemaining",
      expect.anything(),
    );
  });

  it("still shows the minute count for a fixed window", () => {
    PasskeyAutoAllowNotification({
      ...baseProps,
      params: {
        site: "1panel.cubs",
        account: "hsg1panel",
        remainingMinutes: 27,
        permanent: false,
      },
    });

    expect(chrome.i18n.getMessage).toHaveBeenCalledWith("passkeyAutoAllowRemaining", ["27"]);
  });
});
