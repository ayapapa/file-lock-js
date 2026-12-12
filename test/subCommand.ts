import { FileLock, type LockMonitor } from "../src/index.ts";

import { sleepAsync } from "./FileLockTestCommon.ts";

// extract command args
const args: string[] = [];
for (let i = 2; i < process.argv.length; i++) {
  args.push(process.argv[i]);
}

const instruction = {
  'sleep': async () => {
    await sleepAsync(Number(args[1]))
    console.log('sleep completed')
  },
  'lock': async () => {
    const key = args[1];
    let sleepTime = Number(args[2]);
    const timeoutMs = args[3] ? Number(args[3]) : 5000;
    const ttlMs = args[4] ? Number(args[4]) : 2000;
    const heartbeatTtlMs = args[5] ? Number(args[5]) : 5000;
    let monitor: LockMonitor;
    const options = { timeoutMs, ttlMs, heartbeatTtlMs };

    await FileLock.withLock(
      key, async (mon) => {
        console.info("Child acquired lock");
        monitor = mon;
        const sleep = Math.floor(sleepTime / 10);
        for (; sleepTime > 0; sleepTime -= sleep) {
          await sleepAsync(sleep);
          if (monitor.cancelled) {
            //console.info('###lock interrupted.###')
          }
        }
      },
      options
    );
    console.log('lock completed.')
  },
} as Record<string, (() => Promise<unknown>)>;

const ins = instruction[args[0]];
//console.log('do it.')
try {
  if (ins) await ins();
}
catch (err) {
  console.error("## Child caught [ERROR]", err); 
  process.exit(1);
}
