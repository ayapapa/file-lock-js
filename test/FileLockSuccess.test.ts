import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getHistoryPath, removeLockFiles, sleepAsync, TestLock  } from './FileLockTestCommon.ts';
import { type FileLockConfig, FileLock, QueueManager, type FileLockOptions } from '../src/index.ts';
import fs from 'node:fs';

let orgConfig: FileLockConfig;
beforeEach(() => {
  vi.restoreAllMocks();
  orgConfig = FileLock.getConfig();
});

afterEach(() => {
  vi.restoreAllMocks();
  FileLock.setConfig(orgConfig);
});

describe('FileLock', () => {

  it("timeoutMs: 0.", async () => {
    const retVal = "timeoutMs: 0", key = retVal;
    const opts =  {timeoutMs : 0 } as FileLockOptions;
    try {
    expect(await FileLock.withLock(key, 
      async () => {
        await sleepAsync(500);
        return retVal
      },
      opts
    )).toBe(retVal);
    }
    catch (err) {
      console.log(err);
    }
    expect(TestLock.isReleasedState(key)).toBeTruthy();
  });

  it("timeoutMs: -100.", async () => {
    const retVal = "timeoutMs: 100", key = retVal;
    const opts =  {timeoutMs : -100 } as FileLockOptions;
    try {
    expect(await FileLock.withLock(key, 
      async () => {
        await sleepAsync(500);
        return retVal
      },
      opts
    )).toBe(retVal);
    }
    catch (err) {
      console.log(err);
    }
    expect(TestLock.isReleasedState(key)).toBeTruthy();
  });

  it("The lock is successfully acquired, and the return value of the callback is obtained.", async () => {
    const retVal = "callbackRetrunedValue", key = retVal;
    const opts =  {timeoutSec : 120 } as FileLockOptions;
    try {
    expect(await FileLock.withLock(key, 
      async () => {
        await sleepAsync(500);
        return retVal
      },
      opts
    )).toBe(retVal);
    }
    catch (err) {
      console.log(err);
    }
    expect(TestLock.isReleasedState(key)).toBeTruthy();
  });

  it("The process completes without interference between the two locks using different keys.", async () => {
    const key1 = 'testKey1', retVal1 = key1;
    const a =  FileLock.withLock(key1, 
      async () => {
        await sleepAsync(3000);
        return retVal1;
      },
      { timeoutSec : 1 }
    );
    
    const key2 = 'testKey2', retVal2 = key2;
    const b =  FileLock.withLock(key2, 
      async () => {
        await sleepAsync(3000);
        return retVal2;
      },
      { timeoutSec : 1 }
    );
    let res: unknown[] = [];
    try {
      res = await Promise.all([a, b])
    }
    catch (err) {
      console.log(err);
    }
    expect(res).toHaveLength(2);
    expect(res[0]).toBe(retVal1);
    expect(res[1]).toBe(retVal2);
    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
  });

  it("The monitor is shared within the same context. ", async () => {

    const key1 = "monitorShared1";
    const key2 = "monitorShared2";
    await FileLock.withLock(key1, 
      async (monitor) => {
        await FileLock.withLock(
          key2, 
          async (monitor2) => {
            // The monitor should be shared when the key is re-entered (re-entrant lock).
            expect(monitor2).toBe(monitor);
            await sleepAsync(500);
          },
          { allowReentry: true }
        );
      }
    );
    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
  });

  it("If reentrant locking is enabled, calling `withLock` with the same key from within " +
    "a callback function while the lock is already held will complete successfully.", async () => {

    const key = "testKey", retVal = "Reentrant-lock is enabled.";
    expect (await FileLock.withLock(key, 
      async (monitor) => {
        return await FileLock.withLock(
          key, 
          async (monitor2) => {
            // The monitor should be shared when the key is re-entered (re-entrant lock).
            expect(monitor2).toBe(monitor);
            await sleepAsync(500)
            return retVal;
          },
          { allowReentry: true }
        );
      }
    )).toBe(retVal);
    expect(TestLock.isReleasedState(key)).toBeTruthy();
  });

  it("With three-level lock nesting, if `options.allowReentry` is set to `true`, " +
    "the operation completes successfully even if the first and third locks target the same key.", async () => {
 
    const key1 = "testKey_10000", key2 = 'testKey_20000';
    const ret = "OK";
    const options: FileLockOptions = { allowReentry: true }
    try {
      expect(await FileLock.withLock(key1, async () => {
        return await FileLock.withLock(key2, async () => {
          return await FileLock.withLock(
            key1, 
            async () => {
              await sleepAsync(500);
              return ret;
            },
            options
          );
        });
      })).toBe(ret);
    }
    catch (err) {
      console.log(err);
    }
    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
  });
 
  it("When reentrant locking is enabled, if `withLock` is called from within " +
    "a callback function using a different lock instance but the same key while the lock " + 
    "is already held, the call completes successfully.", async () => {
    // Disabling caching results in a new instance being created each time.
    FileLock.setConfig({ cache: false });
    const key = "testKey", retVal = "Reentrant-lock is enabled.";
    expect (await FileLock.withLock(key, async () => {
      return await FileLock.withLock(
        key, 
        async () => {
          await sleepAsync(500)
          return retVal;
        },
        { allowReentry: true }
      );
    })).toBe(retVal);
    expect(TestLock.isReleasedState(key)).toBeTruthy();
  });

  it("With tow-level lock nesting, tow same-key in depth 2.", async () => {
 
    const key1 = "testKey_10000", key2 = 'testKey_20000';
    const ret = "OK";
    expect(await FileLock.withLock(key1, async () => {
      const p1 = FileLock.withLock(key2, async () => {
          await sleepAsync(500);
          return ret;
      });
      const p2 = FileLock.withLock(key2, async () => {
          await sleepAsync(500);
          return ret;
      });
      const restuls = await Promise.allSettled([p1, p2]);
      expect(restuls[0].status).toBe('fulfilled');
      expect(restuls[1].status).toBe('fulfilled');
      return ret;
    })).toBe(ret);
    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
  });

  it("Since a different key is used, it completes successfully even if re-entry locking is disabled.", async () => {
    const key1 = "testKey1001", key2 = "testKey1002", retVal = "Different kyes's Reentrant-lock is ok.";
    expect(await FileLock.withLock(key1, async () => {
      return await FileLock.withLock(key2, async () => {
        await sleepAsync(500);
        return retVal;
      },
      { allowReentry: false }
    )})).toBe(retVal);
    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
  });

  it("When debug mode is enabled, if no history, it has to be created.", async () => {
    const hist = getHistoryPath();
    const hist_bu = hist + '.backup';
    if (fs.existsSync(hist)) {
      fs.renameSync(hist, hist_bu);
    }
    expect.assertions(1);
    FileLock.setConfig({ _debug: true });
    try {
      await FileLock.withLock('debug_mode_key', 
        async () => {
          await sleepAsync(100);
        },
      );
      expect(fs.existsSync(hist)).toBeTruthy();
    }
    finally {
      if (fs.existsSync(hist)) {
        fs.rmSync(hist);
      }
      if (fs.existsSync(hist_bu)) {
        fs.renameSync(hist_bu, hist);
      }
    }
  });

  it("maxHistoryEntries: 1", async () => {
    const histInfo = FileLock.historyInfo;
    FileLock.setConfig({ _debug: true, _maxHistoryEntries: 1 });
    await FileLock.withLock('debug_mode_key', 
      async () => {
        await sleepAsync(100);
      },
    );
    expect(fs.existsSync(histInfo.historyPath)).toBeTruthy();
    const h = JSON.parse(fs.readFileSync(histInfo.historyPath, 'utf8'));
    expect(Object.keys(h).length).toBe(1);
  });

  it("maxHistoryEntries: 0", async () => {
    const hist = getHistoryPath();
    FileLock.setConfig({ _debug: true, _maxHistoryEntries: 0 });
    await FileLock.withLock('debug_mode_key', 
      async () => {
        await sleepAsync(100);
      },
    );
    expect(fs.existsSync(hist)).toBeTruthy();
    const c = fs.readFileSync(hist, 'utf8');
    const h = JSON.parse(c);
    expect(Object.keys(h).length).toBe(1);
  });

  it("queueManager: undefined", async () => {
    const key = "queue_false";
    FileLock.setConfig({ queueManager: undefined });
    await FileLock.withLock(key, 
      async () => {
        await sleepAsync(100);
      },
    );
    const c = FileLock.getConfig();
    expect('queueManager' in c && c.queueManager === undefined).toBeTruthy();
    expect(TestLock.isReleasedState(key)).toBeTruthy();
  });

  it("nested queues, depth: 3", async () => {
    const key1 = "queue_1";
    const key2 = "queue_2";
    const key3 = "queue_3";
    FileLock.setConfig({ queueManager: new QueueManager({ maxConcurrency: 1 }) });

    const prs = [] as { key: string, pr: Promise<void>, resolve: () => void, reject: (reason?: unknown) => void }[];
    const pushPr = (key: string) => {
      const po = {} as { key: string, pr: Promise<void>, resolve: () => void, reject: (reason?: unknown) => void };
      po.key = key;
      po.pr = new Promise<void>((resolve, reject) => {
        po.resolve = resolve;
        po.reject = reject;
      });
      prs.push(po);
    }

    for (let i = 0; i < 3; i++) {
      pushPr(`queue_${i+1}`);
    };

    try {

      await FileLock.withLock(key1, 
        async () => {
          try {
            await FileLock.withLock(key2, 
              async () => {
                try {
                  await FileLock.withLock(key3, 
                    async () => {
                      await sleepAsync(500);
                    },
                  );
                  prs[2].resolve();
                }
                catch (err) {
                  prs[2].reject(err);
                }
                await sleepAsync(500);
              },
            );
            prs[1].resolve();
          }
          catch (err) {
            prs[1].reject(err);
          }
          await sleepAsync(500);
          prs[0].resolve();
        },
      );
    }
    catch (err) {
      prs[0].reject(err);
      console.log(err);
    }
    const results = await Promise.allSettled(prs.map(async p => p.pr));
    for (const r of results) {
      if (r.status === 'rejected') {
        console.log((r as PromiseRejectedResult).reason);
        removeLockFiles(prs[results.indexOf(r)].key);
        expect.assert(false, 'ERROR');
      }
    }
    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
    expect(TestLock.isReleasedState(key3)).toBeTruthy();
  });

  it("nested queue 1", async () => {
    const key1 = "extra_queue_1";
    const key2 = "extra_queue_2";
    const q = new QueueManager({ maxConcurrency: 2 });
    FileLock.setConfig({ queueManager: q });
    await FileLock.withLock(key1, 
      async () => {
        // one normal queue, beause of {maxConcurrency: 1}
        expect(FileLock.numberOfQueues).toBe(1);
        await FileLock.withLock(key2, async () => {
          // `extra queue` for key2 has been created.
          expect(FileLock.numberOfQueues).toBe(2);
          await sleepAsync(100);
        });
        // once more
        await FileLock.withLock(key2, async () => {
          // `extra queue` for key2 has been created.
          expect(FileLock.numberOfQueues).toBe(2);
          expect(q.numberOfQueues).toBe(FileLock.numberOfQueues);
          await sleepAsync(100);
        });
        await sleepAsync(100);
      },
    );
    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
  });

  it("nested queue 2", async () => {
    const key1 = "extra_queue_1";
    const key2 = "extra_queue_2";
    const q = new QueueManager({ maxConcurrency: 1 });
    FileLock.setConfig({ queueManager: q });
    await FileLock.withLock(key1, 
      async () => {
        // one normal queue, beause of {maxConcurrency: 1}
        expect(FileLock.numberOfQueues).toBe(1);
        await FileLock.withLock(key2, async () => {
          // `extra queue` for key2 has been created.
          expect(FileLock.numberOfQueues).toBe(2);
          await sleepAsync(100);
        });
        // once more
        await FileLock.withLock(key2, async () => {
          // `extra queue` for key2 has been created.
          expect(FileLock.numberOfQueues).toBe(2);
          expect(q.numberOfQueues).toBe(FileLock.numberOfQueues);
          expect(q.numberOfQueues).toBe(2);
          //expect(q.numberOfDedicatedQueues).toBe(1);
          await sleepAsync(100);
        });
        await sleepAsync(100);
      },
    );

    expect(TestLock.isReleasedState(key1)).toBeTruthy();
    expect(TestLock.isReleasedState(key2)).toBeTruthy();
  });

});
