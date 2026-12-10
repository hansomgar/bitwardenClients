// FIXME: Update this file to be type safe and remove this and next line
// @ts-strict-ignore
import { CommonModule } from "@angular/common";
import { Component, OnDestroy, OnInit, signal } from "@angular/core";
import { FormBuilder, FormsModule, ReactiveFormsModule } from "@angular/forms";
import { Router, RouterModule } from "@angular/router";
import {
  BehaviorSubject,
  combineLatest,
  concatMap,
  distinctUntilChanged,
  firstValueFrom,
  map,
  Observable,
  of,
  Subject,
  switchMap,
  takeUntil,
  timer,
} from "rxjs";

import { JslibModule } from "@bitwarden/angular/jslib.module";
import { NudgesService, NudgeType } from "@bitwarden/angular/vault";
import { FingerprintDialogComponent } from "@bitwarden/auth/angular";
import { LockService } from "@bitwarden/auth/common";
import { PolicyService } from "@bitwarden/common/admin-console/abstractions/policy/policy.service.abstraction";
import { PolicyType } from "@bitwarden/common/admin-console/enums";
import { getFirstPolicy } from "@bitwarden/common/admin-console/services/policy/default-policy.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { UserVerificationService } from "@bitwarden/common/auth/abstractions/user-verification/user-verification.service.abstraction";
import {
  PasskeyAutoAllowDuration,
  PasskeyAutoAllowServiceAbstraction,
  PASSKEY_AUTO_ALLOW_LABEL_KEYS,
  PASSKEY_AUTO_ALLOW_OPTIONS,
} from "@bitwarden/common/auth/passkey-auto-allow";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { PhishingDetectionSettingsServiceAbstraction } from "@bitwarden/common/dirt/services/abstractions/phishing-detection-settings.service.abstraction";
import { FeatureFlag } from "@bitwarden/common/enums/feature-flag.enum";
import { PinServiceAbstraction } from "@bitwarden/common/key-management/pin/pin.service.abstraction";
import { SharedUnlockSettingsService } from "@bitwarden/common/key-management/shared-unlock";
import {
  isUiLockTimeoutNumeric,
  UiLockServiceAbstraction,
  UiLockTimeout,
  UiLockTimeoutStringType,
} from "@bitwarden/common/key-management/ui-lock";
import { VaultTimeoutSettingsService } from "@bitwarden/common/key-management/vault-timeout";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { EnvironmentService } from "@bitwarden/common/platform/abstractions/environment.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { LogService } from "@bitwarden/common/platform/abstractions/log.service";
import { MessagingService } from "@bitwarden/common/platform/abstractions/messaging.service";
import { PlatformUtilsService } from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { ValidationService } from "@bitwarden/common/platform/abstractions/validation.service";
import {
  DialogRef,
  CardComponent,
  CheckboxModule,
  DialogService,
  FormFieldModule,
  IconButtonModule,
  IconModule,
  ItemModule,
  LinkModule,
  SectionComponent,
  SectionHeaderComponent,
  SelectModule,
  TypographyModule,
  ToastService,
  SwitchComponent,
  CalloutModule,
  SpinnerComponent,
  ButtonModule,
} from "@bitwarden/components";
import {
  KeyService,
  BiometricsService,
  BiometricStateService,
  BiometricsStatus,
} from "@bitwarden/key-management";
import { SessionTimeoutSettingsComponent } from "@bitwarden/key-management-ui";

import { BiometricErrors, BiometricErrorTypes } from "../../../models/biometricErrors";
import { BrowserApi } from "../../../platform/browser/browser-api";
import BrowserPopupUtils from "../../../platform/browser/browser-popup-utils";
import { PopOutComponent } from "../../../platform/popup/components/pop-out.component";
import { PopupHeaderComponent } from "../../../platform/popup/layout/popup-header.component";
import { PopupPageComponent } from "../../../platform/popup/layout/popup-page.component";
import { SetPinComponent } from "../components/set-pin.component";
import { AuthExtensionRoute } from "../constants/auth-extension-route.constant";

import { AwaitDesktopDialogComponent } from "./await-desktop-dialog.component";

// FIXME(https://bitwarden.atlassian.net/browse/CL-764): Migrate to OnPush
// eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
@Component({
  templateUrl: "account-security.component.html",
  imports: [
    CardComponent,
    CheckboxModule,
    CommonModule,
    FormFieldModule,
    FormsModule,
    ReactiveFormsModule,
    IconButtonModule,
    IconModule,
    ItemModule,
    JslibModule,
    LinkModule,
    PopOutComponent,
    PopupHeaderComponent,
    PopupPageComponent,
    RouterModule,
    SectionComponent,
    SectionHeaderComponent,
    SelectModule,
    SessionTimeoutSettingsComponent,
    TypographyModule,
    SwitchComponent,
    CalloutModule,
    SpinnerComponent,
    ButtonModule,
  ],
})
export class AccountSecurityComponent implements OnInit, OnDestroy {
  showMasterPasswordOnClientRestartOption = true;
  biometricUnavailabilityReason: string;
  showChangeMasterPass = true;
  pinEnabled$: Observable<boolean> = of(true);
  protected readonly loading = signal(true);

  form = this.formBuilder.group({
    pin: [null as boolean | null],
    pinLockWithMasterPassword: false,
    biometric: false,
    enableAutoBiometricsPrompt: true,
    enablePhishingDetection: true,
    allowSharingUnlockState: true,
    uiLockTimeout: [UiLockTimeoutStringType.Never as UiLockTimeout],
    passkeyAutoAllowDuration: [PasskeyAutoAllowDuration.Never as PasskeyAutoAllowDuration],
  });

  protected readonly passkeyAutoAllowOptions: { label: string; value: PasskeyAutoAllowDuration }[] =
    PASSKEY_AUTO_ALLOW_OPTIONS.map((value) => ({
      label: this.i18nService.t(PASSKEY_AUTO_ALLOW_LABEL_KEYS[value]),
      value,
    }));

  /**
   * Human readable remaining time for the active passkey auto-allow window, or `null` when
   * the feature is off.
   *
   * Recomputed on a one-minute tick and whenever the deadline changes, so the countdown stays
   * truthful without writing any state. The deadline itself is an absolute timestamp, which is
   * what lets the wording be derived rather than persisted.
   */
  protected readonly passkeyAutoAllowRemaining$: Observable<string | null> = combineLatest([
    timer(0, 60_000),
    this.passkeyAutoAllowService.expiresAt$,
    this.passkeyAutoAllowService.duration$,
  ]).pipe(
    map(([, expiresAt, duration]) => {
      if (expiresAt == null) {
        return null;
      }
      // "Permanent" is stored as a far-future deadline, which would otherwise be printed as a
      // meaningless nine-digit minute count. It never expires, so say that instead.
      if (duration === PasskeyAutoAllowDuration.Permanent) {
        return this.i18nService.t("passkeyAutoAllowPermanentActive");
      }
      const remainingMs = expiresAt - Date.now();
      if (remainingMs <= 0) {
        return this.i18nService.t("passkeyAutoAllowExpired");
      }
      const minutes = Math.ceil(remainingMs / 60_000);
      return minutes <= 1
        ? this.i18nService.t("passkeyAutoAllowLessThanMinute")
        : this.i18nService.t("passkeyAutoAllowRemaining", minutes.toString());
    }),
  );

  protected uiLockTimeoutOptions: { label: string; value: UiLockTimeout }[] = [
    { label: this.i18nService.t("onPopupOpen"), value: UiLockTimeoutStringType.OnPopupOpen },
    { label: "1 " + this.i18nService.t("minutes"), value: 1 },
    { label: "5 " + this.i18nService.t("minutes"), value: 5 },
    { label: "10 " + this.i18nService.t("minutes"), value: 10 },
    { label: "30 " + this.i18nService.t("minutes"), value: 30 },
    { label: "1 " + this.i18nService.t("hours"), value: 60 },
    { label: "2 " + this.i18nService.t("hours"), value: 120 },
    { label: "4 " + this.i18nService.t("hours"), value: 240 },
    { label: "8 " + this.i18nService.t("hours"), value: 480 },
    { label: "12 " + this.i18nService.t("hours"), value: 720 },
    { label: "24 " + this.i18nService.t("hours"), value: 1440 },
    { label: this.i18nService.t("onLocked"), value: UiLockTimeoutStringType.OnLocked },
    { label: this.i18nService.t("onRestart"), value: UiLockTimeoutStringType.OnRestart },
    { label: this.i18nService.t("never"), value: UiLockTimeoutStringType.Never },
  ];

  protected showAccountSecurityNudge$: Observable<boolean> =
    this.accountService.activeAccount$.pipe(
      getUserId,
      switchMap((userId) =>
        this.vaultNudgesService.showNudgeSpotlight$(NudgeType.AccountSecurity, userId),
      ),
    );

  protected readonly phishingDetectionAvailable$: Observable<boolean>;
  protected readonly sharedUnlockFeatureEnabled$: Observable<boolean>;
  protected readonly multiClientPasswordManagement$: Observable<boolean>;

  protected refreshTimeoutSettings$ = new BehaviorSubject<void>(undefined);
  private destroy$ = new Subject<void>();
  private readonly BIOMETRICS_POLLING_INTERVAL = 2000;

  constructor(
    private accountService: AccountService,
    private pinService: PinServiceAbstraction,
    private configService: ConfigService,
    private router: Router,
    private policyService: PolicyService,
    private formBuilder: FormBuilder,
    private platformUtilsService: PlatformUtilsService,
    private i18nService: I18nService,
    private lockService: LockService,
    private vaultTimeoutSettingsService: VaultTimeoutSettingsService,
    public messagingService: MessagingService,
    private environmentService: EnvironmentService,
    private keyService: KeyService,
    private userVerificationService: UserVerificationService,
    private dialogService: DialogService,
    private biometricStateService: BiometricStateService,
    private toastService: ToastService,
    private biometricsService: BiometricsService,
    private vaultNudgesService: NudgesService,
    private validationService: ValidationService,
    private logService: LogService,
    private phishingDetectionSettingsService: PhishingDetectionSettingsServiceAbstraction,
    private sharedUnlockSettingsService: SharedUnlockSettingsService,
    private uiLockService: UiLockServiceAbstraction,
    private passkeyAutoAllowService: PasskeyAutoAllowServiceAbstraction,
  ) {
    this.multiClientPasswordManagement$ = this.configService.getFeatureFlag$(
      FeatureFlag.PM32413_MultiClientPasswordManagement,
    );

    // Check if user phishing detection available
    this.phishingDetectionAvailable$ = this.phishingDetectionSettingsService.available$;
    this.sharedUnlockFeatureEnabled$ = this.configService.getFeatureFlag$(
      FeatureFlag.SharedUnlockPart2,
    );
  }

  get sharedUnlockDescriptionKey(): string {
    if (this.platformUtilsService.isSafari()) {
      return "sharedUnlockDescriptionSafari";
    }

    if (this.platformUtilsService.isFirefox()) {
      return "sharedUnlockDescriptionFirefox";
    }

    return "sharedUnlockDescription";
  }

  async ngOnInit() {
    const hasMasterPassword = await this.userVerificationService.hasMasterPassword();
    this.showMasterPasswordOnClientRestartOption = hasMasterPassword;

    const activeAccount = await firstValueFrom(this.accountService.activeAccount$);

    this.pinEnabled$ = this.accountService.activeAccount$.pipe(
      getUserId,
      switchMap((userId) =>
        this.policyService.policiesByType$(PolicyType.RemoveUnlockWithPin, userId),
      ),
      getFirstPolicy,
      map((policy) => {
        return policy == null || !policy.enabled;
      }),
    );

    const initialValues = {
      pin: await this.pinService.isPinSet(activeAccount.id),
      pinLockWithMasterPassword:
        (await this.pinService.getPinLockType(activeAccount.id)) == "AfterFirstUnlock",
      biometric: await this.vaultTimeoutSettingsService.isBiometricLockSet(activeAccount.id),
      enableAutoBiometricsPrompt: await firstValueFrom(
        this.biometricStateService.promptAutomatically$,
      ),
      enablePhishingDetection: await firstValueFrom(this.phishingDetectionSettingsService.enabled$),
      allowSharingUnlockState: await firstValueFrom(
        this.sharedUnlockSettingsService.allowSharingUnlockState$(activeAccount.id),
      ),
      uiLockTimeout: await firstValueFrom(this.uiLockService.getUiLockTimeout$(activeAccount.id)),
      passkeyAutoAllowDuration: await firstValueFrom(this.passkeyAutoAllowService.duration$),
    };
    this.form.patchValue(initialValues, { emitEvent: false });
    this.loading.set(false);

    // Changing the dropdown starts a fresh window from the current moment, which is what the
    // user expects from a temporary "allow for the next hour" switch.
    this.form.controls.passkeyAutoAllowDuration.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((duration) => {
        void this.passkeyAutoAllowService.setDuration(
          duration ?? PasskeyAutoAllowDuration.Never,
        );
      });

    timer(0, this.BIOMETRICS_POLLING_INTERVAL)
      .pipe(
        switchMap(async () => {
          const biometricSettingAvailable = await this.biometricsService.canEnableBiometricUnlock();
          if (!biometricSettingAvailable) {
            this.form.controls.biometric.disable({ emitEvent: false });
          } else {
            this.form.controls.biometric.enable({ emitEvent: false });
          }

          // Biometrics status shouldn't be checked if permissions are needed.
          const needsPermissionPrompt =
            !(await BrowserApi.permissionsGranted(["nativeMessaging"])) &&
            !this.platformUtilsService.isSafari();
          if (needsPermissionPrompt) {
            return;
          }

          const status = await this.biometricsService.getBiometricsStatusForUser(activeAccount.id);
          if (status === BiometricsStatus.DesktopDisconnected && !biometricSettingAvailable) {
            this.biometricUnavailabilityReason = this.i18nService.t(
              "biometricsStatusHelptextDesktopDisconnected",
            );
          } else if (
            status === BiometricsStatus.NotEnabledInConnectedDesktopApp &&
            !biometricSettingAvailable
          ) {
            this.biometricUnavailabilityReason = this.i18nService.t(
              "biometricsStatusHelptextNotEnabledInDesktop",
              activeAccount.email,
            );
          } else if (
            status === BiometricsStatus.HardwareUnavailable &&
            !biometricSettingAvailable
          ) {
            this.biometricUnavailabilityReason = this.i18nService.t(
              "biometricsStatusHelptextHardwareUnavailable",
            );
          } else {
            this.biometricUnavailabilityReason = "";
          }
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();

    this.showChangeMasterPass = await this.userVerificationService.hasMasterPassword();

    this.form.controls.pin.valueChanges
      .pipe(
        concatMap(async (value) => {
          await this.updatePin(value);
          this.refreshTimeoutSettings$.next();
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();

    this.form.controls.pinLockWithMasterPassword.valueChanges
      .pipe(
        concatMap(async (value) => {
          const userId = (await firstValueFrom(this.accountService.activeAccount$)).id;
          const pin = await this.pinService.getPin(userId);
          await this.pinService.setPin(
            pin,
            value ? "AfterFirstUnlock" : "BeforeFirstUnlock",
            userId,
          );
          this.refreshTimeoutSettings$.next();
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();

    this.form.controls.biometric.valueChanges
      .pipe(
        distinctUntilChanged(),
        concatMap(async (enabled) => {
          await this.updateBiometric(enabled);
          if (enabled) {
            this.form.controls.enableAutoBiometricsPrompt.enable();
          } else {
            this.form.controls.enableAutoBiometricsPrompt.disable();
          }
          this.refreshTimeoutSettings$.next();
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();

    this.form.controls.enableAutoBiometricsPrompt.valueChanges
      .pipe(
        concatMap(async (enabled) => {
          await this.biometricStateService.setPromptAutomatically(enabled);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();

    this.form.controls.enablePhishingDetection.valueChanges
      .pipe(
        concatMap(async (enabled) => {
          const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
          await this.phishingDetectionSettingsService.setEnabled(userId, enabled);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();

    this.form.controls.allowSharingUnlockState.valueChanges
      .pipe(
        concatMap(async (enabled) => {
          await this.updateAllowSharingUnlockState(enabled);
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();

    this.form.controls.uiLockTimeout.valueChanges
      .pipe(
        concatMap(async (value) => {
          const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
          await this.uiLockService.setUiLockTimeout(userId, value);
          if (isUiLockTimeoutNumeric(value) && (value as number) > 0) {
            await this.uiLockService.setLastUnlockTime(userId);
          }
        }),
        takeUntil(this.destroy$),
      )
      .subscribe();
  }

  protected async dismissAccountSecurityNudge() {
    const activeAccount = await firstValueFrom(this.accountService.activeAccount$);
    if (!activeAccount) {
      return;
    }
    await this.vaultNudgesService.dismissNudge(NudgeType.AccountSecurity, activeAccount.id);
  }

  async updatePin(value: boolean) {
    if (value) {
      const dialogRef = SetPinComponent.open(this.dialogService);

      if (dialogRef == null) {
        this.form.controls.pin.setValue(false, { emitEvent: false });
        return;
      }

      const userId = await firstValueFrom(
        this.accountService.activeAccount$.pipe(map((account) => account.id)),
      );
      const userHasPinSet = await firstValueFrom(dialogRef.closed);
      this.form.controls.pin.setValue(userHasPinSet, { emitEvent: false });
      const requireReprompt = (await this.pinService.getPinLockType(userId)) == "AfterFirstUnlock";
      this.form.controls.pinLockWithMasterPassword.setValue(requireReprompt, { emitEvent: false });
      if (userHasPinSet) {
        this.toastService.showToast({
          variant: "success",
          title: null,
          message: this.i18nService.t("unlockPinSet"),
        });
        await this.vaultNudgesService.dismissNudge(NudgeType.AccountSecurity, userId);
      }
    } else {
      const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
      await this.pinService.unsetPin(userId);
    }
  }

  async updateBiometric(enabled: boolean) {
    if (enabled) {
      let granted;
      try {
        granted = await BrowserApi.requestPermission({ permissions: ["nativeMessaging"] });
      } catch (e) {
        // eslint-disable-next-line
        console.error(e);

        if (this.platformUtilsService.isFirefox() && BrowserPopupUtils.inSidebar(window)) {
          await this.dialogService.openSimpleDialog({
            title: { key: "nativeMessaginPermissionSidebarTitle" },
            content: { key: "nativeMessaginPermissionSidebarDesc" },
            acceptButtonText: { key: "ok" },
            cancelButtonText: null,
            type: "info",
          });

          this.form.controls.biometric.setValue(false);
          return;
        }
      }

      if (!granted) {
        await this.dialogService.openSimpleDialog({
          title: { key: "nativeMessaginPermissionErrorTitle" },
          content: { key: "nativeMessaginPermissionErrorDesc" },
          acceptButtonText: { key: "ok" },
          cancelButtonText: null,
          type: "danger",
        });

        this.form.controls.biometric.setValue(false);
        return;
      }

      try {
        const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
        await this.keyService.refreshAdditionalKeys(userId);

        const successful = await this.trySetupBiometrics();
        this.form.controls.biometric.setValue(successful);
        await this.biometricStateService.setBiometricUnlockEnabled(successful);
        if (!successful) {
          await this.biometricStateService.setFingerprintValidated(false);
          return;
        }
        this.toastService.showToast({
          variant: "success",
          title: null,
          message: this.i18nService.t("unlockWithBiometricSet"),
        });
      } catch (error) {
        this.form.controls.biometric.setValue(false);
        this.validationService.showError(error);
      }
    } else {
      await this.biometricStateService.setBiometricUnlockEnabled(false);
      await this.biometricStateService.setFingerprintValidated(false);
    }
  }

  async trySetupBiometrics(): Promise<boolean> {
    let awaitDesktopDialogRef: DialogRef<boolean, unknown> | undefined;
    let biometricsResponseReceived = false;
    let setupResult = false;

    const waitForUserDialogPromise = async () => {
      // only show waiting dialog if we have waited for 500 msec to prevent double dialog
      // the os will respond instantly if the dialog shows successfully, and the desktop app will respond instantly if something is wrong
      await new Promise((resolve) => setTimeout(resolve, 500));
      if (biometricsResponseReceived) {
        return;
      }

      awaitDesktopDialogRef = AwaitDesktopDialogComponent.open(this.dialogService);
      await firstValueFrom(awaitDesktopDialogRef.closed);
      if (!biometricsResponseReceived) {
        setupResult = false;
      }
      return;
    };

    const biometricsPromise = async () => {
      try {
        const userId = await firstValueFrom(
          this.accountService.activeAccount$.pipe(map((a) => a.id)),
        );
        let result = false;
        try {
          const userKey = await this.biometricsService.unlockWithBiometricsForUser(userId);
          result = await this.keyService.validateUserKey(userKey, userId);
          // FIXME: Remove when updating file. Eslint update
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
        } catch (e) {
          result = false;
        }

        // prevent duplicate dialog
        biometricsResponseReceived = true;
        if (awaitDesktopDialogRef) {
          await awaitDesktopDialogRef.close(result);
        }

        if (!result) {
          this.platformUtilsService.showToast(
            "error",
            this.i18nService.t("errorEnableBiometricTitle"),
            this.i18nService.t("errorEnableBiometricDesc"),
          );
          setupResult = false;
          return;
        }
        setupResult = true;
      } catch (e) {
        // prevent duplicate dialog
        biometricsResponseReceived = true;
        if (awaitDesktopDialogRef) {
          await awaitDesktopDialogRef.close(true);
        }

        if (e.message == "canceled") {
          setupResult = false;
          return;
        }

        const error = BiometricErrors[e.message as BiometricErrorTypes];
        const shouldRetry = await this.dialogService.openSimpleDialog({
          title: { key: error.title },
          content: { key: error.description },
          acceptButtonText: { key: "retry" },
          cancelButtonText: null,
          type: "danger",
        });
        if (shouldRetry) {
          setupResult = await this.trySetupBiometrics();
        } else {
          setupResult = false;
          return;
        }
      } finally {
        if (awaitDesktopDialogRef) {
          await awaitDesktopDialogRef.close(true);
        }
      }
    };

    await Promise.all([waitForUserDialogPromise(), biometricsPromise()]);
    return setupResult;
  }

  async updateAllowSharingUnlockState(enabled: boolean) {
    const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
    await this.sharedUnlockSettingsService.setAllowSharingUnlockState(enabled, userId);
    if (!enabled) {
      await this.vaultTimeoutSettingsService.clearVaultTimeoutSuppression(userId);
    }
  }

  async updateAutoBiometricsPrompt() {
    await this.biometricStateService.setPromptAutomatically(
      this.form.value.enableAutoBiometricsPrompt,
    );
  }

  async changePassword() {
    const multiClientPasswordManagementFlagEnabled = await this.configService.getFeatureFlag(
      FeatureFlag.PM32413_MultiClientPasswordManagement,
    );

    if (multiClientPasswordManagementFlagEnabled) {
      await this.router.navigate(["/" + AuthExtensionRoute.SettingsPassword]);
      return;
    }

    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "continueToWebApp" },
      content: { key: "changeMasterPasswordOnWebConfirmation" },
      type: "info",
      acceptButtonText: { key: "continue" },
      cancelButtonText: { key: "cancel" },
    });
    if (confirmed) {
      const env = await firstValueFrom(this.environmentService.environment$);
      await BrowserApi.createNewTab(env.getWebVaultUrl());
    }
  }

  async twoStep() {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "twoStepLoginConfirmationTitle" },
      content: { key: "twoStepLoginConfirmationContent" },
      type: "info",
      acceptButtonText: { key: "continue" },
      cancelButtonText: { key: "cancel" },
    });
    if (confirmed) {
      // FIXME: Verify that this floating promise is intentional. If it is, add an explanatory comment and ensure there is proper error handling.
      // eslint-disable-next-line @typescript-eslint/no-floating-promises
      BrowserApi.createNewTab("https://bitwarden.com/help/setup-two-step-login/");
    }
  }

  async openAcctFingerprintDialog() {
    const activeUserId = await firstValueFrom(getUserId(this.accountService.activeAccount$));
    const publicKey = await firstValueFrom(this.keyService.userPublicKey$(activeUserId));
    if (publicKey == null) {
      this.logService.error(
        "[AccountSecurityComponent] No public key available for the user: " +
          activeUserId +
          " fingerprint can't be displayed.",
      );
      return;
    }
    const fingerprint = await this.keyService.getFingerprint(activeUserId, publicKey);

    const dialogRef = FingerprintDialogComponent.open(this.dialogService, {
      fingerprint,
    });

    return firstValueFrom(dialogRef.closed);
  }

  async lock() {
    const activeUserId = await firstValueFrom(getUserId(this.accountService.activeAccount$));
    await this.lockService.lock(activeUserId);
  }

  async lockNow() {
    const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
    await this.uiLockService.lockNow(userId);
    await this.router.navigate(["/ui-lock"]);
    setTimeout(() => window.close(), 500);
  }

  async logOut() {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "logOut" },
      content: { key: "logOutConfirmation" },
      type: "info",
    });

    const userId = (await firstValueFrom(this.accountService.activeAccount$))?.id;
    if (confirmed) {
      this.messagingService.send("logout", { userId: userId });
    }
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
