import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { type FileLockConfig, FileLock, QueueManager, QueueWaitTimeout, type QueueMgrConfig, type QueueType } from '../src/index.ts';
import { sleepAsync } from './FileLockTestCommon.ts'
import { QueueMaxRequestsExceeded } from '../src/lib/QueueManager.ts' 

let orgConfig: FileLockConfig;
beforeEach(() => {
  vi.restoreAllMocks();
  orgConfig = FileLock.getConfig();
});

afterEach(() => {
  vi.restoreAllMocks();
  FileLock.setConfig(orgConfig);
});

describe('QueueManager', () => {

  it('exports public types', () => {
    expectTypeOf<QueueMgrConfig>().toEqualTypeOf<{
      maxConcurrency?: number,
      maxRequests?: number,
     }>();
  });

  it("new QueueManager.", () => {
    const qm = new QueueManager();
    expect(qm.maxConcurrency).toBe(5);
    expect(qm.maxRequests).toBe(500);
  });

  it("new QueueManager.", () => {
    const qm = new QueueManager({ maxConcurrency:10, maxRequests: 100 });
    expect(qm.maxConcurrency).toBe(10);
    expect(qm.maxRequests).toBe(100);
  });

  it("maxRequests: undefined, maxConcurrency: undefined.", () => {
    const qm = new QueueManager({});
    expect(qm.maxConcurrency).toBe(5);
    expect(qm.maxRequests).toBe(500);
  });
    
  it("maxConcurrency:1, maxRequests: 10, add 5 tasks.", async () => {
    const qm = new QueueManager({ maxConcurrency:1, maxRequests: 10 });
    const pr = [] as Promise<number>[];
    const n = 5;
    for (let i = 0; i < n; i++) {
      pr.push(qm.enqueue({
        id: `queue-${i}`, 
        //contextId: `queue-${i}`,
        queueId: `queue-${i}`,
        task: async () => {
        await sleepAsync(500);
        return i;
      }, 
      type: 'regular'
    }, {
        timeout: 5000,
    }));}

    expect(qm.numberOfRequests).toBe(5);
    expect(qm.numberOfRunning).toBe(1);
    expect(qm.numberOfUnprocessed).toBe(4);
    expect(qm.numberOfQueued).toBe(0);
    expect(qm.numberOfQueues).toBe(5);
    const results = await Promise.allSettled(pr);
    expect(results.length).toBe(5);
    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      expect(res).toMatchObject({
        status: 'fulfilled',
        value: i,
      });
    }
  });

  it("maxConcurrency:3, maxRequests: 10, add 5 tasks.", async () => {
    const qm = new QueueManager({ maxConcurrency:3, maxRequests: 10 });
    const pr = [] as Promise<number>[];
    const n = 5;
    for (let i = 0; i < n; i++) {
      pr.push(qm.enqueue({
        id: `queue-${i}`, 
        queueId: `queue-${i}`,
        task: async () => {
        await sleepAsync(500);
        return i;
      }, type: 'regular' }, {
        timeout: 5000,
      }));
    }
    expect(qm.numberOfRequests).toBe(5);
    expect(qm.numberOfRunning).toBe(3);
    expect(qm.numberOfUnprocessed).toBe(2);
    expect(qm.numberOfQueued).toBe(0);
    expect(qm.numberOfQueues).toBe(5);
    const results = await Promise.allSettled(pr);
    expect(results.length).toBe(5);
    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      expect(res).toMatchObject({
        status: 'fulfilled',
        value: i,
      });
    }
  });

  it("maxConcurrency:1, maxRequests: 1, add 5 tasks.", async () => {
    const qm = new QueueManager({ maxConcurrency:1, maxRequests: 1 });
    const pr = [] as Promise<number>[];
    const n = 5;
    for (let i = 0; i < n; i++) {
      pr.push(qm.enqueue({
        id: `queue-${i}`,
        //contextId: `queue-${i}`,
        queueId: `queue-${i}`,
        task: async () => {
        await sleepAsync(500);
        return i;
      },
    }, {
        timeout: 5000,
      }));
    }
    expect(qm.numberOfRequests).toBe(1);
    expect(qm.numberOfRunning).toBe(1);
    expect(qm.numberOfUnprocessed).toBe(0);
    expect(qm.numberOfQueued).toBe(0);
    expect(qm.numberOfQueues).toBe(1);
    const results = await Promise.allSettled(pr);
    let i= 0;
    for (; i < 1; i++) {
      expect(results[i]).toMatchObject({
        status: 'fulfilled',
        value: i,
      });
    }
    for (; i < results.length; i++) {
      const res = results[i] as PromiseRejectedResult;
      expect(res).toMatchObject({
        status: 'rejected',
      });
      expect(res.reason).instanceOf(QueueMaxRequestsExceeded);
    }
  });

  async function QueueWaitTimeoutError(type: QueueType) {
    const qm = new QueueManager({ maxConcurrency:1, maxRequests: 2 });
    const pr = qm.enqueue({
      id: `req-001`,
      queueId: `queue-001`,
      type,
      task: async () => {
        await sleepAsync(750);
        return "completed-001";
      },
    }, { timeout: 1000 });

    try {
      await qm.enqueue({
        id: `req-002`,
        queueId: `queue-001`,
        type,
        task: async () => {
          await sleepAsync(750);
          return "completed-002";
        },
      }, { timeout: 0 });
    }
    catch (err) {
      expect(err).instanceOf(QueueWaitTimeout);
      expect(err).toMatchObject({
        message: "Queue wait timeout.",
        queueType: "regular"
      })
    }
    expect(qm.numberOfRequests).toBe(1);
    expect(qm.numberOfRunning).toBe(1);
    expect(qm.numberOfUnprocessed).toBe(0);
    expect(qm.numberOfQueued).toBe(0);
    expect(qm.numberOfQueues).toBe(1);
    await pr;
  }

  it("タイムアウト0の2個目以降のリクエストは、キューに積まれずにタイムアウトエラー(regular queue)", async () => {
    await QueueWaitTimeoutError('regular');
  });

  it("タイムアウト0の2個目以降のリクエストは、キューに積まれずにタイムアウトエラー(nested queue)", async () => {
    await QueueWaitTimeoutError('nested');
  });

  it("タイムアウト0の2個目以降のリクエスト、かつ、別キーだったときは、キュータイムアウトエラー", async () => {
    const qm = new QueueManager({ maxConcurrency:1, maxRequests: 2 });
    const pr = qm.enqueue({
      id: `req-001`,
      queueId: `queue-001`,
      type: 'regular',
      task: async () => {
        await sleepAsync(1000);
        return "completed-001";
      },
    }, { timeout: 1000 });

    expect.assertions(7);
    try {
      await qm.enqueue({
        id: `req-002`,
        queueId: `queue-002`,
      type: 'regular',
        task: async () => {
          await sleepAsync(750);
          return "completed-002";
        },
      }, { timeout: 0 });
    }
    catch (err) {
      expect(err).instanceOf(QueueWaitTimeout);
      expect(err).toMatchObject({
        message: "Queue wait timeout.",
        queueType: "execution"
      })
    }
    expect(qm.numberOfRequests).toBe(1);
    expect(qm.numberOfRunning).toBe(1);
    expect(qm.numberOfUnprocessed).toBe(0);
    expect(qm.numberOfQueued).toBe(0);
    expect(qm.numberOfQueues).toBe(2);
    await pr;
  });

});
