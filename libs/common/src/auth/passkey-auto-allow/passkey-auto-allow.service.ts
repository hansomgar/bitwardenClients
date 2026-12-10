import { Observable, combineLatest, firstValueFrom, map, shareReplay } from "rxjs";

import { StateProvider, ActiveUserState } from "../../platform/state";

import { PasskeyAutoAllowServiceAbstraction } from "./passkey-auto-allow.service.abstraction";
import { PASSKEY_AUTO_ALLOW_DURATION, PASSKEY_AUTO_ALLOW_EXPIRES_AT } from "./passkey-auto-allow.state";
import {
  PasskeyAutoAllowDuration,
  PASSKEY_AUTO_ALLOW_DURATION_MS,
} from "./passkey-auto-allow.types";

/**
 * {@link PasskeyAutoAllowServiceAbstraction}
 *
 * The service keeps no timers: the deadline is persisted and compared against `Date.now()`
 * on every check. That keeps the behaviour correct after restarts without a scheduled task,
 * and means an expired window needs no cleanup.
 */
export class PasskeyAutoAllowService implements PasskeyAutoAllowServiceAbstraction {
  private readonly durationState: ActiveUserState<PasskeyAutoAllowDuration> =
    this.stateProvider.getActive(PASSKEY_AUTO_ALLOW_DURATION);

  private readonly expiresAtState: ActiveUserState<number | null> = this.stateProvider.getActive(
    PASSKEY_AUTO_ALLOW_EXPIRES_AT,
  );

  readonly duration$: Observable<PasskeyAutoAllowDuration> = this.durationState.state$.pipe(
    map((value) => value ?? PasskeyAutoAllowDuration.Never),
  );

  readonly expiresAt$: Observable<number | null> = this.expiresAtState.state$.pipe(
    map((value) => value ?? null),
  );

  readonly remainingMs$: Observable<number> = combineLatest([
    this.duration$,
    this.expiresAt$,
  ]).pipe(
    map(([, expiresAt]) => (expiresAt == null ? 0 : Math.max(0, expiresAt - Date.now()))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor(private readonly stateProvider: StateProvider) {}

  async isActive(): Promise<boolean> {
    const expiresAt = await firstValueFrom(this.expiresAt$);
    return expiresAt != null && Date.now() < expiresAt;
  }

  async setDuration(duration: PasskeyAutoAllowDuration): Promise<void> {
    const windowMs = PASSKEY_AUTO_ALLOW_DURATION_MS[duration];

    // Always write the duration so the dropdown keeps the user's choice, even once expired.
    await this.durationState.update(() => duration);

    if (windowMs == null) {
      // `Never` closes any open window right away.
      await this.expiresAtState.update(() => null);
      return;
    }

    await this.expiresAtState.update(() => Date.now() + windowMs);
  }
}
