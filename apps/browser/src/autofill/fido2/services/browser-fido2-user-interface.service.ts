import {
  BehaviorSubject,
  EmptyError,
  filter,
  firstValueFrom,
  fromEvent,
  map,
  merge,
  Observable,
  Subject,
  switchMap,
  take,
  takeUntil,
  throwError,
} from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import {
  PasskeyAutoAllowDuration,
  PasskeyAutoAllowServiceAbstraction,
} from "@bitwarden/common/auth/passkey-auto-allow";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { UserRequestedFallbackAbortReason } from "@bitwarden/common/platform/abstractions/fido2/fido2-client.service.abstraction";
import {
  Fido2UserInterfaceService as Fido2UserInterfaceServiceAbstraction,
  Fido2UserInterfaceSession,
  NewCredentialParams,
  PickCredentialParams,
} from "@bitwarden/common/platform/abstractions/fido2/fido2-user-interface.service.abstraction";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { Utils } from "@bitwarden/common/platform/misc/utils";
import { SystemNotificationsService } from "@bitwarden/common/platform/system-notifications";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";

import { BrowserApi } from "../../../platform/browser/browser-api";
import { fromChromeEvent } from "../../../platform/browser/from-chrome-event";
// FIXME (PM-22628): Popup imports are forbidden in background
// eslint-disable-next-line no-restricted-imports
import { closeFido2Popout, openFido2Popout } from "../../../vault/popup/utils/vault-popout-window";
// Type-only import: `NotificationBackground` already depends on `Fido2Background`, so a value
// import here would form a cycle. Only the type is needed — the instance arrives through a
// getter supplied by `main.background.ts`.
import type NotificationBackground from "../../background/notification.background";

const BrowserFido2MessageName = "BrowserFido2UserInterfaceServiceMessage";

export const BrowserFido2MessageTypes = {
  ConnectResponse: "ConnectResponse",
  NewSessionCreatedRequest: "NewSessionCreatedRequest",
  PickCredentialRequest: "PickCredentialRequest",
  PickCredentialResponse: "PickCredentialResponse",
  ConfirmNewCredentialRequest: "ConfirmNewCredentialRequest",
  ConfirmNewCredentialResponse: "ConfirmNewCredentialResponse",
  InformExcludedCredentialRequest: "InformExcludedCredentialRequest",
  InformCredentialNotFoundRequest: "InformCredentialNotFoundRequest",
  AbortRequest: "AbortRequest",
  AbortResponse: "AbortResponse",
} as const;

export type BrowserFido2MessageTypeValue =
  (typeof BrowserFido2MessageTypes)[keyof typeof BrowserFido2MessageTypes];

export class SessionClosedError extends Error {
  constructor() {
    super("Fido2UserInterfaceSession was closed");
  }
}

export type BrowserFido2Message = { sessionId: string } & (
  | /**
   * This message is used by popouts to announce that they are ready
   * to receive messages.
   **/ {
      type: typeof BrowserFido2MessageTypes.ConnectResponse;
    }
  /**
   * This message is used to announce the creation of a new session.
   * It is used by popouts to know when to close.
   **/
  | {
      type: typeof BrowserFido2MessageTypes.NewSessionCreatedRequest;
    }
  | {
      type: typeof BrowserFido2MessageTypes.PickCredentialRequest;
      cipherIds: string[];
      userVerification: boolean;
      fallbackSupported: boolean;
    }
  | {
      type: typeof BrowserFido2MessageTypes.PickCredentialResponse;
      cipherId: string;
      userVerified: boolean;
    }
  | {
      type: typeof BrowserFido2MessageTypes.ConfirmNewCredentialRequest;
      credentialName: string;
      userName: string;
      userHandle: string;
      userVerification: boolean;
      fallbackSupported: boolean;
      rpId: string;
    }
  | {
      type: typeof BrowserFido2MessageTypes.ConfirmNewCredentialResponse;
      cipherId: string;
      userVerified: boolean;
    }
  | {
      type: typeof BrowserFido2MessageTypes.InformExcludedCredentialRequest;
      existingCipherIds: string[];
      fallbackSupported: boolean;
    }
  | {
      type: typeof BrowserFido2MessageTypes.InformCredentialNotFoundRequest;
      fallbackSupported: boolean;
    }
  | {
      type: typeof BrowserFido2MessageTypes.AbortRequest;
    }
  | {
      type: typeof BrowserFido2MessageTypes.AbortResponse;
      fallbackRequested: boolean;
    }
);

export type BrowserFido2ParentWindowReference = chrome.tabs.Tab;

/**
 * Browser implementation of the {@link Fido2UserInterfaceService}.
 * The user interface is implemented as a popout and the service uses the browser's messaging API to communicate with it.
 */
export class BrowserFido2UserInterfaceService implements Fido2UserInterfaceServiceAbstraction<BrowserFido2ParentWindowReference> {
  constructor(
    private authService: AuthService,
    private passkeyAutoAllowService: PasskeyAutoAllowServiceAbstraction,
    private cipherService: CipherService,
    private systemNotificationService: SystemNotificationsService,
    private i18nService: I18nService,
    private accountService: AccountService,
    // Resolved lazily: `NotificationBackground` is constructed after this service, so a direct
    // reference would not exist yet. It is only read during a ceremony, long after startup.
    private getNotificationBackground: () => NotificationBackground,
  ) {}

  async newSession(
    fallbackSupported: boolean,
    tab: chrome.tabs.Tab,
    abortController?: AbortController,
  ): Promise<Fido2UserInterfaceSession> {
    return await BrowserFido2UserInterfaceSession.create(
      this.authService,
      fallbackSupported,
      tab,
      this.passkeyAutoAllowService,
      this.cipherService,
      this.systemNotificationService,
      this.i18nService,
      this.accountService,
      this.getNotificationBackground,
      abortController,
    );
  }
}

export class BrowserFido2UserInterfaceSession implements Fido2UserInterfaceSession {
  static async create(
    authService: AuthService,
    fallbackSupported: boolean,
    tab: chrome.tabs.Tab,
    passkeyAutoAllowService: PasskeyAutoAllowServiceAbstraction,
    cipherService: CipherService,
    systemNotificationService: SystemNotificationsService,
    i18nService: I18nService,
    accountService: AccountService,
    getNotificationBackground: () => NotificationBackground,
    abortController?: AbortController,
  ): Promise<BrowserFido2UserInterfaceSession> {
    return new BrowserFido2UserInterfaceSession(
      authService,
      fallbackSupported,
      tab,
      passkeyAutoAllowService,
      cipherService,
      systemNotificationService,
      i18nService,
      accountService,
      getNotificationBackground,
      abortController,
    );
  }

  static sendMessage(msg: BrowserFido2Message) {
    void BrowserApi.sendMessage(BrowserFido2MessageName, msg);
  }

  static abortPopout(sessionId: string, fallbackRequested = false) {
    this.sendMessage({
      sessionId: sessionId,
      type: BrowserFido2MessageTypes.AbortResponse,
      fallbackRequested: fallbackRequested,
    });
  }

  static confirmNewCredentialResponse(sessionId: string, cipherId: string, userVerified: boolean) {
    this.sendMessage({
      sessionId: sessionId,
      type: BrowserFido2MessageTypes.ConfirmNewCredentialResponse,
      cipherId,
      userVerified,
    });
  }

  private closed = false;
  private messages$ = (BrowserApi.messageListener$() as Observable<BrowserFido2Message>).pipe(
    filter((msg) => msg.sessionId === this.sessionId),
  );
  private connected$ = new BehaviorSubject(false);
  private windowClosed$: Observable<number>;
  private destroy$ = new Subject<void>();

  private constructor(
    private readonly authService: AuthService,
    private readonly fallbackSupported: boolean,
    private readonly tab: chrome.tabs.Tab,
    private readonly passkeyAutoAllowService: PasskeyAutoAllowServiceAbstraction,
    private readonly cipherService: CipherService,
    private readonly systemNotificationService: SystemNotificationsService,
    private readonly i18nService: I18nService,
    private readonly accountService: AccountService,
    private readonly getNotificationBackground: () => NotificationBackground,
    readonly abortController = new AbortController(),
    readonly sessionId = Utils.newGuid(),
  ) {
    this.messages$
      .pipe(
        filter((msg) => msg.type === BrowserFido2MessageTypes.ConnectResponse),
        take(1),
        takeUntil(this.destroy$),
      )
      .subscribe(() => {
        this.connected$.next(true);
      });

    // Handle session aborted by RP
    fromEvent(abortController.signal, "abort")
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        void this.close();
        BrowserFido2UserInterfaceSession.sendMessage({
          type: BrowserFido2MessageTypes.AbortRequest,
          sessionId: this.sessionId,
        });
      });

    // Handle session aborted by user
    this.messages$
      .pipe(
        filter((msg) => msg.type === BrowserFido2MessageTypes.AbortResponse),
        take(1),
        takeUntil(this.destroy$),
      )
      .subscribe((msg) => {
        if (msg.type === BrowserFido2MessageTypes.AbortResponse) {
          void this.close();
          void this.abort(msg.fallbackRequested);
        }
      });

    this.windowClosed$ = fromChromeEvent(chrome.windows.onRemoved).pipe(
      map(([windowId]) => windowId),
    );

    BrowserFido2UserInterfaceSession.sendMessage({
      type: BrowserFido2MessageTypes.NewSessionCreatedRequest,
      sessionId,
    });
  }

  async pickCredential({
    cipherIds,
    userVerification,
    assumeUserPresence,
    masterPasswordRepromptRequired,
  }: PickCredentialParams): Promise<{ cipherId: string; userVerified: boolean }> {
    // NOTE: For now, we are defaulting to a userVerified status of `true` when the request
    // is for a conditionally mediated authentication. This will allow for mediated conditional
    // authentication to function without requiring user interaction. This is a product
    // decision, rather than a decision based on the expected technical specifications.
    if (assumeUserPresence && cipherIds.length === 1 && !masterPasswordRepromptRequired) {
      return { cipherId: cipherIds[0], userVerified: userVerification };
    }

    // Temporary "passkey auto allow" window. Only a single matching credential is eligible:
    // several matches means several accounts on the same site, and silently choosing one
    // would sign the user into an account they did not pick. The vault lock is already
    // enforced upstream by `ensureUnlockedVault`, so reaching this point means the vault is
    // unlocked; this check only decides whether a click is still required.
    if (cipherIds.length === 1 && !masterPasswordRepromptRequired) {
      if (await this.passkeyAutoAllowService.isActive()) {
        const cipherId = cipherIds[0];
        const info = await this.describePasskey(cipherId);

        // Give the user a short window to intervene before the credential is used. Choosing
        // manual falls through to the normal picker below rather than failing the request.
        const decision =
          this.tab == null
            ? "continue"
            : await this.getNotificationBackground().requestPasskeyAutoAllowDecision(
                this.tab,
                info.site,
                info.userName,
              );

        if (decision === "continue") {
          await this.notifyPasskeyAutoAllowed(info);
          return { cipherId, userVerified: userVerification };
        }
      }
    }

    const data: BrowserFido2Message = {
      type: BrowserFido2MessageTypes.PickCredentialRequest,
      cipherIds,
      sessionId: this.sessionId,
      userVerification,
      fallbackSupported: this.fallbackSupported,
    };

    await this.send(data);
    const response = await this.receive(BrowserFido2MessageTypes.PickCredentialResponse);

    return { cipherId: response.cipherId, userVerified: response.userVerified };
  }

  /**
   * Reads the display details of a passkey once, so the question and the result notice describe
   * the same credential without decrypting twice.
   *
   * `cipherService.get` returns the domain model, whose `rpId` / `userName` are `EncString`
   * objects; rendering those yields "[object Object]". Decrypting yields the view, where both
   * fields are plain strings.
   */
  private async describePasskey(
    cipherId: string,
  ): Promise<{ site: string; userName: string | null }> {
    try {
      const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
      const cipher = await this.cipherService.get(cipherId, userId);
      if (cipher == null) {
        return { site: this.tab?.url ?? "", userName: null };
      }

      const cipherView = await this.cipherService.decrypt(cipher, userId);
      const passkey = cipherView?.login?.fido2Credentials?.[0];

      return {
        site: passkey?.rpId || this.tab?.url || "",
        userName: passkey?.userName ?? null,
      };
    } catch {
      // Describing the credential is cosmetic; never let it block an authentication.
      return { site: this.tab?.url ?? "", userName: null };
    }
  }

  /**
   * Tells the user why no picker appeared, naming the site, account and time left.
   *
   * The page-level bar is preferred because a passkey ceremony always happens inside a page,
   * and the popup is usually closed at that moment. The system notification is a fallback for
   * pages where the content script cannot render the bar.
   */
  private async notifyPasskeyAutoAllowed(info: {
    site: string;
    userName: string | null;
  }): Promise<void> {
    try {
      const { site, userName } = info;

      const permanent =
        (await firstValueFrom(this.passkeyAutoAllowService.duration$)) ===
        PasskeyAutoAllowDuration.Permanent;
      // A permanent window is a far-future timestamp, not a meaningful number of minutes.
      const remainingMinutes = permanent
        ? 0
        : Math.max(
            1,
            Math.ceil((await firstValueFrom(this.passkeyAutoAllowService.remainingMs$)) / 60_000),
          );

      const shownInPage =
        this.tab != null &&
        (await this.getNotificationBackground().showPasskeyAutoAllowNotice(
          this.tab,
          site,
          userName,
          remainingMinutes,
          permanent,
        ));

      if (shownInPage) {
        return;
      }

      // Fallback: no content script on this page, so use the system notification.
      await this.systemNotificationService.create({
        title: this.i18nService.t("passkeyAutoAllowNoticeTitle"),
        body: userName
          ? this.i18nService.t("passkeyAutoAllowNotice", site, userName)
          : this.i18nService.t("passkeyAutoAllowNoticeNoUser", site),
        buttons: [],
      });
    } catch {
      // Never block an authentication because the notice could not be shown.
    }
  }

  async confirmNewCredential({
    credentialName,
    userName,
    userHandle,
    userVerification,
    rpId,
  }: NewCredentialParams): Promise<{ cipherId: string; userVerified: boolean }> {
    const data: BrowserFido2Message = {
      type: BrowserFido2MessageTypes.ConfirmNewCredentialRequest,
      sessionId: this.sessionId,
      credentialName,
      userName,
      userHandle,
      userVerification,
      fallbackSupported: this.fallbackSupported,
      rpId,
    };

    await this.send(data);
    const response = await this.receive(BrowserFido2MessageTypes.ConfirmNewCredentialResponse);

    return { cipherId: response.cipherId, userVerified: response.userVerified };
  }

  async informExcludedCredential(existingCipherIds: string[]): Promise<void> {
    const data: BrowserFido2Message = {
      type: BrowserFido2MessageTypes.InformExcludedCredentialRequest,
      sessionId: this.sessionId,
      existingCipherIds,
      fallbackSupported: this.fallbackSupported,
    };

    await this.send(data);
    await this.receive(BrowserFido2MessageTypes.AbortResponse);
  }

  async ensureUnlockedVault(): Promise<void> {
    if ((await this.authService.getAuthStatus()) !== AuthenticationStatus.Unlocked) {
      await this.connect();
    }
  }

  async informCredentialNotFound(): Promise<void> {
    const data: BrowserFido2Message = {
      type: BrowserFido2MessageTypes.InformCredentialNotFoundRequest,
      sessionId: this.sessionId,
      fallbackSupported: this.fallbackSupported,
    };

    await this.send(data);
    await this.receive(BrowserFido2MessageTypes.AbortResponse);
  }

  async close() {
    await closeFido2Popout(this.sessionId);
    this.closed = true;
    this.destroy$.next();
    this.destroy$.complete();
  }

  private async abort(fallback = false) {
    this.abortController.abort(fallback ? UserRequestedFallbackAbortReason : undefined);
  }

  private async send(msg: BrowserFido2Message): Promise<void> {
    if (!this.connected$.value) {
      await this.connect();
    }
    BrowserFido2UserInterfaceSession.sendMessage(msg);
  }

  private async receive<T extends BrowserFido2Message["type"]>(
    type: T,
  ): Promise<BrowserFido2Message & { type: T }> {
    try {
      const response = await firstValueFrom(
        this.messages$.pipe(
          filter((msg) => msg.sessionId === this.sessionId && msg.type === type),
          takeUntil(this.destroy$),
        ),
      );
      return response as BrowserFido2Message & { type: T };
    } catch (error) {
      if (error instanceof EmptyError) {
        throw new SessionClosedError();
      }
      throw error;
    }
  }

  private async connect(): Promise<void> {
    if (this.closed) {
      throw new Error("Cannot re-open closed session");
    }

    const connectPromise = firstValueFrom(
      merge(
        this.connected$.pipe(filter((connected) => connected === true)),
        fromEvent(this.abortController.signal, "abort").pipe(
          switchMap(() => throwError(() => new SessionClosedError())),
        ),
      ),
    );

    // Defensive measure in case an existing notification appeared before the passkey popout
    await BrowserApi.tabSendMessageData(this.tab, "closeNotificationBar");

    const popoutId = await openFido2Popout(this.tab, {
      sessionId: this.sessionId,
      fallbackSupported: this.fallbackSupported,
    });

    this.windowClosed$
      .pipe(
        filter((windowId) => {
          return popoutId === windowId;
        }),
        takeUntil(this.destroy$),
      )
      .subscribe(() => {
        void this.close();
        void this.abort(true);
      });

    await connectPromise;
  }
}
