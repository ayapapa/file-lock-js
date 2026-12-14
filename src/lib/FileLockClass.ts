import { type CallbackOnLock } from './LockBase.ts';
import { type FileLockOptions } from './FileLockOptions.ts';
import { type FileLockConfig } from './FileLockConfig.ts';
import { QueueManager } from './QueueManager.ts';

/**
 * History informations.
 */
export interface HistoryInfo {
  historyEnabled: boolean; 
  historyId: string;
  historyPath: string;
  processId: number;
}

/**
 * Interface of FileLock.
 */
export interface FileLockClass {
  /** Get current configurations. */
  getConfig(): Readonly<FileLockConfig>;
  /** Get default configurations. */
  get defaultConfig(): Readonly<FileLockConfig>;
  /** Get default options. */
  get defaultOptions(): Readonly<FileLockOptions>;
  /** get default QueueManager. */
  get defaultQueueManager(): Readonly<QueueManager>;
  /**
   * @internal 
   * Get the history informations.
   */
  get historyInfo(): Readonly<HistoryInfo>;
  /** Get `lock directory` */
  get lockDir(): string;
  /** 
   * get number of queues.
   * The initial value matches `maxConcurrency`. 
   * If any `extra queue`s are created, their count is also included.
   */
  get numberOfQueues(): number;
  /** Resets the current settings to their default values. */
  resetConfig(): void;
  /** Set configurations. Overwrite part of the current settings.
   * At the same time, the cache is cleared.
   */
  setConfig(config: FileLockConfig): void;
  /**
   * Acquires a lock for the specified key, executes the function `onLockFn` under exclusive control, 
   * and returns a Promise that resolves with the return value of `onLockFn` after the lock is released. 
   *
   * @param key       Lock key.
   * If the specified key contains characters that are invalid for a file path, 
   * it is converted into a valid file path by replacing those characters with underscores 
   * and removing double quotation marks.
   * @param onLockFn  Callback function to execute while the lock is held.
   *                  Both synchronous and asynchronous functions can be specified.
   * @param options   Lock options.
   * @returns A Promise that resolves with the return value of onLockFn.
   * @throws {@link InvalidOptions} Invalid options.
   * @throws {@link LockAcquisitionTimeout}  Failed to acquire the lock within the specified time. See {@link FileLockOptions}'s `timeoutMs`.
   * @throws {@link TTLExceeded}  Failed to release the lock within the specified time. See {@link FileLockOptions}'s`ttlMs`.
   * @throws {@link DeadlockDetected} A deadlock has been detected. See {@link FileLockOptions}'s `allowReentry`.
   * @throws {@link LockDirectoryCreationFailed} Failed to create the `lock directory`.
   * @throws {@link LockCompromised} The lock was compromised during the locking process.
   */
  withLock<T>(key: string, onLockFn: CallbackOnLock<T>, options?: FileLockOptions): Promise<T>;
};
