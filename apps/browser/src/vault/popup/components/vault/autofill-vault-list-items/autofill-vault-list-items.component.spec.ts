import { Component, EventEmitter, Input, NO_ERRORS_SCHEMA, Output } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, of } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { PlatformUtilsService } from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { GlobalStateProvider } from "@bitwarden/common/platform/state";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { VaultSettingsService } from "@bitwarden/common/vault/abstractions/vault-settings/vault-settings.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { VaultListSortOrder } from "@bitwarden/common/vault/enums/vault-list-sort-order.enum";
import {
  ChipActionComponent,
  CompactModeService,
  DialogService,
  ToastService,
  TooltipDirective,
} from "@bitwarden/components";
import { StateProvider } from "@bitwarden/state";
import { PasswordRepromptService } from "@bitwarden/vault";

import BrowserPopupUtils from "../../../../../platform/browser/browser-popup-utils";
import { VaultPopupAutofillService } from "../../../services/vault-popup-autofill.service";
import { VaultPopupItemsService } from "../../../services/vault-popup-items.service";
import { PopupCipherViewLike } from "../../../views/popup-cipher.view";
import { SimplifiedAutofillInfoComponent } from "../simplified-autofill-info/simplified-autofill-info.component";

import { AutofillVaultListItemsComponent } from "./autofill-vault-list-items.component";
import { VaultListItemsContainerComponent } from "../vault-list-items-container/vault-list-items-container.component";

/**
 * Projects its content so the `slot="title-end"` children rendered by the component under
 * test stay in the DOM. The real container relies on `bit-section-header` for projection,
 * which `NO_ERRORS_SCHEMA` stubs out without an `ng-content`.
 */
@Component({
  selector: "app-vault-list-items-container",
  template: `<ng-content></ng-content>`,
  standalone: true,
})
class MockVaultListItemsContainerComponent {
  @Input() ciphers: PopupCipherViewLike[] = [];
  @Input() title?: string;
  @Input() description?: string;
  @Input() showRefresh = false;
  @Input() disableDescriptionMargin = false;
  @Input() groupByType = false;
  @Input() primaryActionAutofill = false;
  @Input() isAutofillList = false;
  @Input() showAutofillButton = false;
  @Output() onRefresh = new EventEmitter<void>();
}

describe("AutofillVaultListItemsComponent", () => {
  let fixture: ComponentFixture<AutofillVaultListItemsComponent>;

  const autoFillCiphers$ = new BehaviorSubject<PopupCipherViewLike[]>([]);
  const hasFilterApplied$ = new BehaviorSubject<boolean>(false);
  const autofillAllowed$ = new BehaviorSubject<boolean>(true);
  const currentTabIsOnBlocklist$ = new BehaviorSubject<boolean>(false);
  const clickItemsToAutofillVaultView$ = new BehaviorSubject<boolean>(true);
  const autofillTemporarilyLastUsed$ = new BehaviorSubject<boolean>(false);
  const autofillSortsByUsername$ = new BehaviorSubject<boolean>(false);
  const configuredSortIsLastUsed$ = new BehaviorSubject<boolean>(true);
  const configuredSortOrder$ = new BehaviorSubject<VaultListSortOrder>(
    VaultListSortOrder.LastUsed,
  );
  const toggleAutofillSortOrder = jest.fn();

  beforeEach(async () => {
    autofillTemporarilyLastUsed$.next(false);
    autofillSortsByUsername$.next(false);
    configuredSortIsLastUsed$.next(true);
    configuredSortOrder$.next(VaultListSortOrder.LastUsed);
    toggleAutofillSortOrder.mockClear();

    // Mock getAnimations for all span elements before any components are created
    if (!HTMLSpanElement.prototype.getAnimations) {
      HTMLSpanElement.prototype.getAnimations = jest.fn().mockReturnValue([]);
    }

    jest.spyOn(BrowserPopupUtils, "inSidebar").mockReturnValue(false);
    jest.spyOn(BrowserPopupUtils, "inPopup").mockReturnValue(false);

    await TestBed.configureTestingModule({
      imports: [AutofillVaultListItemsComponent],
      providers: [
        { provide: PasswordRepromptService, useValue: mock<PasswordRepromptService>() },
        { provide: CipherService, useValue: mock<CipherService>() },
        { provide: GlobalStateProvider, useValue: mock<GlobalStateProvider>() },
        {
          provide: AccountService,
          useValue: { activeAccount$: new BehaviorSubject({ id: "acct-id" }) },
        },
        { provide: PlatformUtilsService, useValue: mock<PlatformUtilsService>() },
        { provide: ToastService, useValue: mock<ToastService>() },
        { provide: DialogService, useValue: mock<DialogService>() },
        { provide: I18nService, useValue: { t: (key: string) => key } },
        { provide: CompactModeService, useValue: { enabled$: new BehaviorSubject(false) } },
        { provide: ConfigService, useValue: { getFeatureFlag$: () => new BehaviorSubject(true) } },
        {
          provide: StateProvider,
          useValue: {
            getUserState$: jest.fn().mockReturnValue(of(null)),
            getUser: jest.fn().mockReturnValue({ update: jest.fn().mockResolvedValue(undefined) }),
            getGlobal: jest.fn().mockReturnValue({
              update: jest.fn().mockResolvedValue(undefined),
              state$: new BehaviorSubject(undefined),
            }),
          },
        },
        {
          provide: VaultPopupItemsService,
          useValue: {
            autoFillCiphers$,
            hasFilterApplied$,
            autofillTemporarilyLastUsed$,
            autofillSortsByUsername$,
            configuredSortIsLastUsed$,
            configuredSortOrder$,
            toggleAutofillSortOrder,
          },
        },
        {
          provide: VaultPopupAutofillService,
          useValue: {
            autofillAllowed$,
            currentTabIsOnBlocklist$,
            refreshCurrentTab: jest.fn(),
            currentAutofillTab$: of(null),
          },
        },
        {
          provide: VaultSettingsService,
          useValue: { clickItemsToAutofillVaultView$ },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    })
      .overrideComponent(AutofillVaultListItemsComponent, {
        remove: { imports: [VaultListItemsContainerComponent] },
        add: { imports: [MockVaultListItemsContainerComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(AutofillVaultListItemsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  describe("app-simplified-autofill-info visibility", () => {
    it("is always declared as a static child so it can be projected", async () => {
      autoFillCiphers$.next([]);
      fixture.detectChanges();
      await fixture.whenStable();

      // It must not sit inside an `@if`, otherwise `ng-content select` cannot project it.
      // Whether anything is actually shown is decided by the container.
      expect(
        fixture.debugElement.query(By.directive(SimplifiedAutofillInfoComponent)),
      ).not.toBeNull();
    });

    it("is rendered when ciphers are present", async () => {
      autoFillCiphers$.next([{ type: CipherType.Login } as PopupCipherViewLike]);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(
        fixture.debugElement.query(By.directive(SimplifiedAutofillInfoComponent)),
      ).not.toBeNull();
    });
  });

  describe("autofill sort toggle", () => {
    const sortToggleButton = () =>
      fixture.debugElement.query(By.directive(ChipActionComponent))?.nativeElement as
        | HTMLButtonElement
        | undefined;

    beforeEach(() => {
      autoFillCiphers$.next([{ type: CipherType.Login } as PopupCipherViewLike]);
    });

    it("is always shown when ciphers are present, regardless of the configured sort order", async () => {
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()).toBeDefined();
    });

    it("labels the chip with the configured order, not a generic 'by setting'", async () => {
      configuredSortIsLastUsed$.next(false);
      configuredSortOrder$.next(VaultListSortOrder.NameAsc);
      autofillTemporarilyLastUsed$.next(false);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()?.textContent?.trim()).toBe("autofillSortByNameAsc");
    });

    it("labels the chip with the descending name order", async () => {
      configuredSortIsLastUsed$.next(false);
      configuredSortOrder$.next(VaultListSortOrder.NameDesc);
      autofillTemporarilyLastUsed$.next(false);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()?.textContent?.trim()).toBe("autofillSortByNameDesc");
    });

    it("labels the chip with the ascending username order", async () => {
      configuredSortIsLastUsed$.next(false);
      configuredSortOrder$.next(VaultListSortOrder.UsernameAsc);
      autofillTemporarilyLastUsed$.next(false);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()?.textContent?.trim()).toBe("autofillSortByUsernameAsc");
    });

    it("labels the chip with the descending username order", async () => {
      configuredSortIsLastUsed$.next(false);
      configuredSortOrder$.next(VaultListSortOrder.UsernameDesc);
      autofillTemporarilyLastUsed$.next(false);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()?.textContent?.trim()).toBe("autofillSortByUsernameDesc");
    });

    it("offers username ordering while the setting is the default and most-recently-used is active", async () => {
      // Following the default setting would be a no-op, so the chip offers username order.
      configuredSortIsLastUsed$.next(true);
      configuredSortOrder$.next(VaultListSortOrder.LastUsed);
      autofillTemporarilyLastUsed$.next(false);
      autofillSortsByUsername$.next(false);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()?.textContent?.trim()).toBe("autofillSortByLastUsed");
    });

    it("labels the chip by username once username ordering is active", async () => {
      configuredSortIsLastUsed$.next(true);
      autofillSortsByUsername$.next(true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()?.textContent?.trim()).toBe("autofillSortByUsernameAsc");
    });

    it("switches the label back to most-recently-used when the order is temporarily overridden", async () => {
      configuredSortIsLastUsed$.next(false);
      configuredSortOrder$.next(VaultListSortOrder.NameAsc);
      autofillTemporarilyLastUsed$.next(true);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(sortToggleButton()?.textContent?.trim()).toBe("autofillSortByLastUsed");
    });

    it("explains the current state through a tooltip", async () => {
      const tooltipText = () =>
        fixture.debugElement
          .query(By.directive(TooltipDirective))
          ?.injector.get(TooltipDirective).tooltipContent();

      // Default setting, currently most-recently-used => next click sorts by username.
      configuredSortIsLastUsed$.next(true);
      configuredSortOrder$.next(VaultListSortOrder.LastUsed);
      autofillTemporarilyLastUsed$.next(false);
      autofillSortsByUsername$.next(false);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(tooltipText()).toBe("autofillSortByUsernameAscTooltip");

      // Username ordering active => next click goes back to most recent.
      autofillSortsByUsername$.next(true);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(tooltipText()).toBe("autofillSortByLastUsedTooltip");

      // Meaningful setting configured and currently applied => next click shows most recent.
      configuredSortIsLastUsed$.next(false);
      configuredSortOrder$.next(VaultListSortOrder.NameAsc);
      autofillSortsByUsername$.next(false);
      autofillTemporarilyLastUsed$.next(false);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(tooltipText()).toBe("autofillSortByLastUsedTooltip");

      // Temporarily showing most recent => next click returns to the configured order.
      autofillTemporarilyLastUsed$.next(true);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(tooltipText()).toBe("autofillSortByConfiguredTooltip");
    });

    it("delegates toggling to the items service", async () => {
      fixture.detectChanges();
      await fixture.whenStable();

      sortToggleButton()?.click();

      expect(toggleAutofillSortOrder).toHaveBeenCalled();
    });
  });
});
