import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import path from 'node:path';
//import fs from 'node:fs';
import { createFileLock, FileLock, QueueManager, type FileLockConfig } from '../src/index.ts';
import {  eachAfterStressTest, isCI, resetExecResources, sleepAsync } from './FileLockTestCommon.ts';
import { FileCache } from '@ayapapa-npm/file-cache-js';

let orgConfig: FileLockConfig;

beforeAll(() => {
  //init();
});

beforeEach(() => {
  vi.restoreAllMocks();
  orgConfig = FileLock.getConfig();
  resetExecResources();
});

afterEach(() => {
  vi.restoreAllMocks();
  FileLock.setConfig(orgConfig);
  eachAfterStressTest();
});

afterAll(() => {
  //report();
});

type Params = { n: number, sameKeyRatio: number, queue: boolean, maxConcurrency: number, sleep: number, jitter: number, timeout: number, tries: number };

const dummyLogger = {trace(){}, debug(){}, log(){}, info(){}, warn(){}, error(){}};

async function singleProcessMultiLockTest(param: Params) {
  console.log("##setting: ", param);
  const start = Date.now();
  let success = 0, error = 0;
  let sameKey_err = 0;
  let sameKeyCount= 0;
  const cache = new FileCache();

  const exec = async () => {
    const pr: Promise<unknown>[] = [];
    const queueManager = param.queue ? new QueueManager({ maxConcurrency: param.maxConcurrency }) : undefined;
    const FileLock = createFileLock({ queueManager, logger: dummyLogger });
    expect(FileLock.getConfig().queueManager !== undefined).toBe(param.queue);

    for (let i = 0; i < param.n; ++i) {
      const key = Math.random() <= param.sameKeyRatio ? (sameKeyCount++, 'singleProcessMultiLockTest_sameKey') : `singleProcessMultiLockTest_${i}}`;
      pr.push(FileLock.withLock(key, async () => {
        const nKey = `test_file_${String(i).padStart(3, '0')}`;
        const fpath = path.join(path.resolve('test'), 'tmp', `test_file_${String(i).padStart(3, '0')}`);

        const cached = await cache.get(nKey);
        
        /*
        await FileLock.withLock(nKey, () => {
          if (fs.existsSync(fpath)) fs.readFileSync(fpath);
        }, { timeoutMs: param.timeout });
        */
        const sleep = param.sleep * ((1 - param.jitter) + Math.random() * param.jitter * 2)
        await sleepAsync(sleep);
        
        if (cached === undefined) {
          await cache.set(nKey, { nKey, fpath });
        }

        /*
        await FileLock.withLock(nKey, () => {
          fs.writeFileSync(fpath, "test");
        }, { timeoutMs: param.timeout });
        */

        return "completed for " + nKey + ".";
      }, { timeoutMs: param.timeout, ttlMs: param.timeout }));
    }
    const res = await Promise.allSettled(pr);
    //console.log(res);
    res.forEach(r => {
      if (r.status === 'fulfilled') success++;
      else {
        const err = r.reason as Error;
        //console.error(err);
        const key = 'key' in err ? err.key: undefined;
        if (key === 'singleProcessMultiLockTest_sameKey') {
          sameKey_err++;
        }
        error++;
      }
    })
  };

  for (let i = 0; i < param.tries; i++) {
    await exec();
  }

  const timeSpent = Date.now() - start;
  console.log("Total time spent =", timeSpent)
  console.log(
    `Average value of '${param.tries}' tries: `,
    "success =", success / param.tries, 
    "errors =", error / param.tries, 
    `(sameKey error: ${sameKey_err / param.tries})`, 
    "sameKeyCount =", sameKeyCount / param.tries,
    //"queues count =", queueManager?.numberOfAllQueues,
    "timeSpent(ms) =", timeSpent / param.tries,
  );
}

/*
describe('Simultaneous lock test for single processes using the same key.', () => {
  it("dummy test for CI.", async () => {});

  if (isCI) return;

  const options = {
      sameKeyRatio : 1.0, 
      queue: true, 
      maxConcurrency: 1,  // これを調整しています。
      sleep: 200, 
      jitter: 0.5,
      timeout: 5000
    } as Omit<Params, 'n'>;

  it("2 processes.", async () => {
    await singleProcessMultiLockTest({ n: 2, ...options});
  });

  if (isCI) return;

  it("5 processes.", async () => {
    await singleProcessMultiLockTest({ n: 5, ...options});
  });

  it("10 processes.", async () => {
    await singleProcessMultiLockTest({ n: 10, ...options});
  });

  it("25 processes.", async () => {
    await singleProcessMultiLockTest({ n: 25, ...options});
  });

  it("50 processes.", async () => {
    await singleProcessMultiLockTest({ n: 50, ...options});
  });

  it("100 processes.", async () => {
    await singleProcessMultiLockTest({ n: 100, ...options});
  });

});
*/
describe('Simultaneous lock test for single processes using each key.', () => {
  it("dummy test for CI.", async () => {});

  if (isCI) return;

  const options = {
    sameKeyRatio : 0.0, 
    queue: true, 
    maxConcurrency: 100, 
    sleep: 200, 
    jitter: 0.25,
    timeout: 100000,
    tries: 10
  } as Omit<Params, 'n'>;

  // 実験
  it("実験", async () => {
    await singleProcessMultiLockTest({ n: 100, ...options});
  });

  /*
  it("2 processes.", async () => {
    await singleProcessMultiLockTest({ n: 2, ...options});
  });

  it("5 processes.", async () => {
    await singleProcessMultiLockTest({ n: 5, ...options});
  });

  it("10 processes.", async () => {
    await singleProcessMultiLockTest({ n: 10, ...options});
  });

  it("25 processes.", async () => {
    await singleProcessMultiLockTest({ n: 25, ...options});
  });

  it("50 processes.", async () => {
    await singleProcessMultiLockTest({ n: 50, ...options});
  });

  it("100 processes.", async () => {
    await singleProcessMultiLockTest({ n: 100, ...options});
  });

  it("200 processes.", async () => {
    await singleProcessMultiLockTest({ n: 200, ...options});
  });

  it("500 processes.", async () => {
    await singleProcessMultiLockTest({ n: 500, ...options});
  });
*/
});

