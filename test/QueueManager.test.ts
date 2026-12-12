import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { type FileLockConfig, FileLock, QueueManager, QueueMaxRequestsExceeded, type QueueMgrConfig } from '../src/index.ts';
import { sleepAsync } from './FileLockTestCommon.ts'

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
        //for (let j = 0; j < 5; j++) {
          await sleepAsync(500);
        //}
        return i;
      }, 
      type: 'regular'
    }, {
        timeout: 5000,
        reason: new Error("timeout!"),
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
        //contextId: `queue-${i}`,
        queueId: `queue-${i}`,
        task: async () => {
        //for (let j = 0; j < 5; j++) {
          await sleepAsync(500);
        //},
        return i;
      }, type: 'regular' }, {
        timeout: 5000,
        reason: new Error("timeout!"),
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
    const reason = new Error("timeout!");
    for (let i = 0; i < n; i++) {
      pr.push(qm.enqueue({
        id: `queue-${i}`,
        //contextId: `queue-${i}`,
        queueId: `queue-${i}`,
        task: async () => {
        //for (let j = 0; j < 5; j++) {
          await sleepAsync(500);
        //}
        return i;
      },
      //type: 'regular'
    }, {
        timeout: 5000,
        reason,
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

});
