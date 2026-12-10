import { BehaviorSubject } from "rxjs";

import { StateProvider } from "../../platform/state";

import { PasskeyAutoAllowService } from "./passkey-auto-allow.service";
import { PasskeyAutoAllowDuration } from "./passkey-auto-allow.types";

describe("PasskeyAutoAllowService", () => {
  let service: PasskeyAutoAllowService;
  let duration$: BehaviorSubject<PasskeyAutoAllowDuration>;
  let expiresAt$: BehaviorSubject<number | null>;

  beforeEach(() => {
    duration$ = new BehaviorSubject<PasskeyAutoAllowDuration>(PasskeyAutoAllowDuration.Never);
    expiresAt$ = new BehaviorSubject<number | null>(null);

    // `getActive` is called once for the duration key and once for the deadline key, in that
    // order, so the factory hands out the two subjects positionally.
    let call = 0;
    const stateProvider = {
      getActive: () => {
        call++;
        return call === 1
          ? {
              state$: duration$.asObservable(),
              update: async (fn: () => PasskeyAutoAllowDuration) => duration$.next(fn()),
            }
          : {
              state$: expiresAt$.asObservable(),
              update: async (fn: () => number | null) => expiresAt$.next(fn()),
            };
      },
    } as unknown as StateProvider;

    service = new PasskeyAutoAllowService(stateProvider);
  });

  describe("isActive", () => {
    it("is false when no window has been opened", async () => {
      expect(await service.isActive()).toBe(false);
    });

    it("is true while the deadline is in the future", async () => {
      expiresAt$.next(Date.now() + 60_000);
      expect(await service.isActive()).toBe(true);
    });

    it("is false once the deadline has passed", async () => {
      expiresAt$.next(Date.now() - 1_000);
      expect(await service.isActive()).toBe(false);
    });
  });

  describe("setDuration", () => {
    it("opens a window starting from the moment it is set", async () => {
      const before = Date.now();
      await service.setDuration(PasskeyAutoAllowDuration.OneHour);

      const expiresAt = expiresAt$.getValue()!;
      expect(expiresAt).toBeGreaterThanOrEqual(before + 60 * 60_000);
      expect(duration$.getValue()).toBe(PasskeyAutoAllowDuration.OneHour);
    });

    it("closes the window when set to never", async () => {
      expiresAt$.next(Date.now() + 60_000);
      await service.setDuration(PasskeyAutoAllowDuration.Never);

      expect(expiresAt$.getValue()).toBeNull();
      expect(await service.isActive()).toBe(false);
    });

    it("keeps the selected duration on disk even when off, so the dropdown holds its value", async () => {
      await service.setDuration(PasskeyAutoAllowDuration.TwentyFourHours);
      await service.setDuration(PasskeyAutoAllowDuration.Never);

      expect(duration$.getValue()).toBe(PasskeyAutoAllowDuration.Never);
    });
  });

  describe("remainingMs$", () => {
    it("emits 0 when inactive", (done) => {
      service.remainingMs$.subscribe((ms) => {
        expect(ms).toBe(0);
        done();
      });
    });

    it("counts down towards the deadline", (done) => {
      const expiresAt = Date.now() + 5 * 60_000;
      expiresAt$.next(expiresAt);

      service.remainingMs$.subscribe((ms) => {
        expect(ms).toBeGreaterThan(4 * 60_000);
        expect(ms).toBeLessThanOrEqual(5 * 60_000);
        done();
      });
    });
  });

  describe("shouldNotify", () => {
    it("allows the first notice for a site", () => {
      expect(service.shouldNotify("github.com")).toBe(true);
    });

    it("throttles repeats for the same site", () => {
      expect(service.shouldNotify("github.com")).toBe(true);
      expect(service.shouldNotify("github.com")).toBe(false);
    });

    it("treats different sites independently", () => {
      expect(service.shouldNotify("github.com")).toBe(true);
      expect(service.shouldNotify("example.com")).toBe(true);
    });
  });
});
