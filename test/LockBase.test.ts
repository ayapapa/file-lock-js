import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FileLock, LockError, type FileLockConfig, type LockMonitor, type LogProvider } from '../src/index.ts';
import { LockBase } from '../src/lib/LockBase.ts';
import { TestLock } from './FileLockTestCommon.ts'
import { getCallStack, isEqualObjectType, sleepAsync/*, sleepSync*/ } from '../src/lib/Util.ts'

let orgConfig: FileLockConfig;
beforeEach(() => {
  vi.restoreAllMocks();
  orgConfig = FileLock.getConfig();
});

afterEach(() => {
  vi.restoreAllMocks();
  FileLock.setConfig(orgConfig);
});

describe('LockBase and Util', () => {

  it("`sleepAsync()` sleeps for the specified duration.", async () => {
    const start = Date.now();
    await sleepAsync(100);

    const elapsed = Date.now() - start;
    // Verify that at least 98 ms have elapsed to account for margin of error.
    expect(elapsed).toBeGreaterThanOrEqual(98);
  });
/*
  it("`sleepSync()` sleeps for the specified duration.", () => {
    const start = Date.now();
    sleepSync(100);
    
    const elapsed = Date.now() - start;
    // Verify that at least 98 ms have elapsed to account for margin of error.
    expect(elapsed).toBeGreaterThanOrEqual(98);
  });
*/
  class TestLockBase extends LockBase {
    constructor() {
      super("Key");
    }

    protected get _lockId() { return 'tekitou'; }

    protected override get _logger() { return console as unknown as Required<LogProvider> };
    protected override get _config() { return FileLock.defaultConfig as Required<FileLockConfig>; };


    protected async _incReantryCount(_: unknown): Promise<void> {
    }
    protected async _decReantryCount(_: unknown): Promise<void> {
    }
    protected _onDoneOrCancelled(_: unknown): void {
    }
    /*
    async test_incReantryCount() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return await this._incReantryCount({ _ownerId: "", _contextId: "" } as any);
    }

    async test_decReantryCount() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
       return await this._decReantryCount({ _ownerId: "", _contextId: "" } as any);
    }
*/
    async test_acquire() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return await this._acquire({ _ownerId: "", _contextId: "" } as any);
    }

    async test_release() {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return await this._release({ _ownerId: "", _contextId: "" } as any);
    }

    test_onError(err: Error, op: string) : LockMonitor {
      const opts = { _ownerId: "", _contextId: "" };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this._onError(err, op, opts as any);
      return '_monitor' in opts ? opts._monitor as LockMonitor : { cancelled: false };
    }

    get acquired() {
      return this._acquired;
    }

    static test_config(): FileLockConfig {
      return super._config;
    }
  }

  it("`LockBase._acquire()`.", async () => {  
      const tlb = new TestLockBase();
      await tlb.test_acquire();
      expect(tlb.acquired).toBeTruthy();
  });

  it("`LockBase._release()`.", async () => {
      const tlb = new TestLockBase();
      await tlb.test_acquire();
      expect(tlb.acquired).toBeTruthy();
      await tlb.test_release();
      expect(tlb.acquired).toBeFalsy();
  });

  it("When you specify an error that does not have a code in `LockBase._onError()`.", () => {
    const tl = new TestLockBase();
    const operation = 'OP';
    const mon = tl.test_onError(new Error("test `LockBase._onError()`"), operation);
    expect(mon.cancelled).toBeTruthy();
    expect(typeof mon.id === 'string' && mon.id.length > 0).toBeTruthy()
    expect(mon.operation).toBe(operation)
    expect(mon.reason).toBe('LockError'); // Reason for the default when unspecified
  });

  it("If `stack` is undefined, return `Call stack: couldn't get.`", () => {
    const spy = vi.spyOn(Error, 'captureStackTrace').mockImplementation(() => {});

    try {
      expect(getCallStack()).toBe(`Call stack: couldn't get.`);
    }
    finally {
      spy.mockRestore();
    }
  });

  it("isEqualObjectType error", () => {
    expect(isEqualObjectType({ a: 123, b: "hello"}, { b: "hello", a: 123 })).toBeTruthy();
    expect(isEqualObjectType({ a: 123, b: "hello"}, { a: 123, b: "hello", c: new Error() })).toBeFalsy();
    expect(isEqualObjectType({ a: "goodbye", b: "hello"}, { a: 123, b: "hello" })).toBeFalsy();
  });

  it("Register Duplicate Termination Function", () => {
    expect.assertions(4);
    let count = 0;
    function onExit(code: unknown, signal: unknown): void {
      expect(code).toBe(0);
      expect(signal).toBe(null);
      count++;
    };
    const before = TestLock.getExitFuncs().length;
    TestLock.testAddOnExit(onExit);
    TestLock.testAddOnExit(onExit);
    expect(TestLock.getExitFuncs().length).toBe(before + 1);
    LockBase.onExit(0, null);
    expect(count).toBe(1);
  });

  //test_config
  it("_config.", () => {
    expect.assertions(2);
    try {
      TestLockBase.test_config();
    }
    catch (err) {
      expect(err).instanceOf(LockError);
      expect(err).toMatchObject({
        code: 'NotImplemented',
        message: '[REQUIRE] not implementd.',
      });
    }
  });

});


