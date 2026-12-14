import { AsyncLocalStorage } from 'node:async_hooks';
import { onExit } from 'signal-exit';
import Contracts, { REQUIRE, REQUIRE_DEBUG } from './Contracts.ts';
import { LockAcquisitionTimeout, DeadlockDetected, InvalidConfiguration, LockError, LockRequestsExceeded, TTLExceeded } from './LockBaseErrors.ts';
import { type AllOptions } from './AllOptions.ts';
import { type LockBaseOptions } from './LockBaseOptions.ts';
import { type LockBaseInternalState } from './LockBaseInternalState.ts'
import { type LockBaseConfig, type LogProvider } from './LockBaseConfig.ts'
import { checkValuesType, includesAllKeysOf } from './Util.ts';
import { type Monitor } from './LockMonitor.ts';
import { QueueManager, QueueMaxRequestsExceeded, QueueWaitTimeout, type QueueRequest, type TimerInfo } from './QueueManager.ts';

/** Definition of the callback function to be executed after acquiring the lock. */
export type CallbackOnLock<T> = (monitor: Monitor) => MaybePromise<T>;

/** Definition of an options type consisting solely of the required numeric properties of `LockBaseOptions`. */
export type LockBaseRequiredNumericOptions = Pick<LockBaseRequiredOptions, 'timeoutMs' | 'ttlMs'>;

/** Required basic options. */
export type LockBaseRequiredOptions = Required<Pick<LockBaseOptions, 'timeoutMs' | 'ttlMs' | 'allowReentry'>>;

/** Definition of the return type of callback function to be executed after acquiring the lock. */
export type MaybePromise<T> = T | PromiseLike<T>;

/** 
 * @internal
 * Required basic congigurations.
 */
type LockBaseRequiredConfig = Required<Omit<LockBaseConfig, 'logger'>> & { logger: Required<LogProvider> };

/** 
 * @internal
 * Context object for lock invocations.
 */
interface LockContext  {
  /** Context id. */
  id: string;
  /** Monitor for the context. */
  monitor: Monitor;
  /** 
   * Set of lock ids in this context.
   */
  heldLocks: Set<string>;
}

/**
 * @internal
 * A default queue manager common to the process. 
 * Configuration is { maxConcurrency: 5, maxRequests: 500 }.
 */
const _defaultQueueManager = new QueueManager({ maxConcurrency: 5, maxRequests: 500 });

/**
 * @internal
 * Default values of LockBaseConfig.
 */
const _defaultLockBaseConfig: Readonly<LockBaseRequiredConfig> = {
  logger: _resolveLogger(console),
  queueManager: _defaultQueueManager,
  _debug: false,
}

/**
 * @internal
 * Default values of LockBaseRequiredOptions.
 */
const _defaultLockBaseOptions: Readonly<LockBaseRequiredOptions> = {
  timeoutMs:      5000,   // Default maximum wait time for lock release is 5 seconds
  ttlMs:          5000,   // Default lock validity period (time to live) is 5 seconds
  allowReentry:   false,  // Default to disallowing re-entrant locks
};

/**
 * @internal
 * Definition of the minimum value for the numeric properties of LockBaseOptions. 
 */
const _minimumLockBaseOptions: Readonly<LockBaseRequiredNumericOptions> = {
  timeoutMs:      0,    // Not wait for the release of the preceding-stage lock.
  ttlMs:          1000, // The minimum lifetime for the callback processing after acquiring the lock is 1 second.
}

/**
 * @internal
 * Copy config. 
 */
function _copyConfig<T extends LockBaseConfig>(config: T, publicUse: boolean): T {
  const withoutInstance  = { ...config };
  // Since function objects cannot be copied via `structuredClone`, they are excluded for the time being.
  const { logger, queueManager } = withoutInstance;
  delete withoutInstance.logger;
  delete withoutInstance.queueManager;
  // Properties with `undefined` values ​​are removed for design reasons.
  for (const key in withoutInstance) {
    if (withoutInstance[key] == null) delete withoutInstance[key];
  }
  // Adds `logger` to the copied object and returns it.
  const cloned = structuredClone(withoutInstance);
  const setObjects = (q: QueueManager | undefined, l: LogProvider | undefined) => {
    const objects = {} as Record<string, unknown>;
    if (q) {
      objects.queueManager = q;
    }
    else if ('queueManager' in config) {
      // `queueManager` may be set to `undefined`.
      objects.queueManager = undefined;
    }
    if (l) {
      objects.logger = l;
    }
    return objects;
  };
  let qm = queueManager;
  let lg = logger;
  if (publicUse) {
    queueManager && (qm = {
      get maxConcurrency() { return queueManager.maxConcurrency },
      get maxRequests() { return queueManager.maxRequests },
      get numberOfRequests() { return queueManager.numberOfRequests },
      get numberOfUnprocessed() { return queueManager.numberOfUnprocessed },
      get numberOfRunning() { return queueManager.numberOfRunning },
      get numberOfQueues() { return queueManager.numberOfQueues },
      get numberOfQueued() { return queueManager.numberOfQueued },
      get numberOfWaiting() { return queueManager.numberOfWaiting },
      enqueue: async (req: QueueRequest<T>, timerInfo: TimerInfo) => { return queueManager.enqueue<T>(req, timerInfo); },
    } as unknown as QueueManager);
    logger && (lg = {
      trace: (...args: unknown[]) => logger.trace(...args),
      debug:  (...args: unknown[]) => logger.debug(...args),
      log:  (...args: unknown[]) => logger.log(...args),
      info:  (...args: unknown[]) => logger.info(...args),
      warn:  (...args: unknown[]) => logger.warn(...args),
      error:  (...args: unknown[]) => logger.error(...args),
      fatal:  (...args: unknown[]) => logger.fatal && logger.fatal(...args),
    } as LogProvider);
  }

  return Object.assign(cloned, setObjects(qm, lg));
}

  /**
 * @internal
 * Get a logger where all methods are mandatory.
 * @param config 
 * @returns A logger where all methods are mandatory.
 */
function _resolveLogger(logger: LogProvider/*, debug: boolean*/): Readonly<Required<LogProvider>> {
  let ret = logger;
  if (ret === console) {
    ret = { ...console as LogProvider };
    ret.trace = ret.error;
  }
  // There are cases where 'fatal' is not present; in such instances, use 'error'.
  if (!ret.fatal) ret.fatal = ret.error;
  // Make `fatal` mandatory.
  return Object.freeze(ret as Required<LogProvider>);
}

  /**
 * Base class for implementing mutual exclusion (locking). 
 * Uses AsyncLocalStorage to prevent re-entrant locking issues. 
 *
 * Note: Preventing re-entrant locking via AsyncLocalStorage is effective
 * only within the same asynchronous context in the same Node process. 
 * It does not extend to controlling re-entrancy across processes launched
 * from within that context.
 * @abstract
 */
export abstract class LockBase <O extends LockBaseRequiredOptions = LockBaseRequiredOptions, I extends LockBaseInternalState = LockBaseInternalState>  {

  /** Get default QueueManager. */
  public static get defaultQueueManager(): Readonly<QueueManager> {
    return _defaultQueueManager;
  }

  /** Get number of queues. */
  public static get numberOfQueues(): number {
    return this._config.queueManager?.numberOfQueues ?? 0;
  }
  
  /** @internal */
  public static get _defaultLockBaseConfig(): Readonly<LockBaseRequiredConfig> {
    return LockBase._copyConfig(_defaultLockBaseConfig, false);
  }

  /** @internal */
  public static get _defaultLockBaseOptions(): Readonly<LockBaseRequiredOptions> {
    return { ..._defaultLockBaseOptions };
  }

  /** @internal */
  public static get _minimumLockBaseOptions(): Readonly<LockBaseRequiredNumericOptions> {
    return { ..._minimumLockBaseOptions };
  }

  /** 
   * @internal
   * Current basic configurations.
   * **Note: This class does not perform static storage of the configuration; 
   * therefore, saving the configuration is the responsibility of the inheriting class.**
   */
  protected static get _config(): Readonly<Required<LockBaseConfig>> {
    REQUIRE(false, 'not implementd.', LockError, { code: 'NotImplemented' });
    return {} as Readonly<Required<LockBaseConfig>>;
  }

  /** 
   * @internal
   * Array of termination handler functions.
   */
  protected static get _onExitFns() { return [...LockBase.#onExitFns]; }

  /**
   * @internal
   * AsyncLocalStorage. 
   * Used for reentrant lock detection.
   * Since the goal is to share reentrancy context information (via `getStore()`) regardless of the specific instance, 
   * it is implemented as a static property to enable sharing across instances.  
   */
  static #als: AsyncLocalStorage<LockContext> = new AsyncLocalStorage<LockContext>();

  /** 
   * @internal
   * Array of termination handler functions.
   */
  static #onExitFns = [] as ((code: number | null | undefined, signal: NodeJS.Signals | null) => void)[];

  
  /**
   * Static methods.
   */

  /**
   * @internal
   * Termination processing. 
   * On Windows, this is not called upon forced termination (process.kill()), but the implementation is retained.
   * @param code 
   * @param signal 
   */
  public static onExit(code: number | null | undefined, signal: NodeJS.Signals | null) {
    LockBase.#onExitFns.forEach(fn => fn(code, signal));
  }

  /**
   * @internal
   * Register an additional handler for the termination event.
   * @param fn  The termination callback function to register.
   * @returns 
   */
  protected static _addOnExit(fn: (code: number | null | undefined, signal: NodeJS.Signals | null) => void): void {
    if (LockBase.#onExitFns.find(f => f === fn)) return;
    LockBase.#onExitFns.push(fn);
  }

  /**
   * @internal
   * Copy config. 
   * @param config Configurations.
   */
  protected static _copyConfig<T extends LockBaseConfig>(config: T, publicUse: boolean = false): T {
    return _copyConfig(config, publicUse);
  }

  /**
   * @internal
   * Statically holds the specified `config` (type: `LockBaseConfig`).
   * **Note:** 
   * - This method does not perform static storage of the configuration; therefore, saving the configuration is the responsibility of the inheriting class.
   * - In this method, properties with a value of null or undefined are not copied.
   * @param config  Configurations. 
   * @return Configuration with resolved LockBaseConfig properties.
   */
  protected static _setConfig<T extends LockBaseConfig = LockBaseConfig>(config: T): T {
    LockBase.#checkValuesType(config);
    //const rConfig = this._resolveConfig<T>(config) as Required<LockBaseConfig>;
    const curConf = this._config as Record<string, unknown>;
    const orgLogger = curConf.logger;
    const newConf = this._copyConfig(config) as Record<string, unknown>;
    const rConf = { ...curConf } as Record<string, unknown>;
    Object.keys(newConf).forEach(key => {
      if (newConf[key] != null) rConf[key] = newConf[key];
    });
    if (orgLogger != rConf.logger) rConf.logger = _resolveLogger(rConf.logger as LogProvider/*, rConf._debug as boolean*/);
    // Since `queueManager` also allows `undefined` values, it is re-assigned after the check above.
    if ('queueManager' in config && config.queueManager === undefined)
      rConf.queueManager = undefined;

    // Set configurations of `Contrats`.
    Contracts.setConfig({ debug: rConf._debug as boolean, logger: rConf.logger as LogProvider });
    return rConf as T;
  }

  /**
   * @internal
   * Check configuration value types.
   */
  static #checkValuesType(config: LockBaseConfig) {
    checkValuesType(config, _defaultLockBaseConfig, 'configuration', InvalidConfiguration);
    const msg = 'The specified configuration contains values of invalid types.';
    if (config.logger) {
      REQUIRE(includesAllKeysOf(config.logger, ['trace', 'debug', 'log', 'info', 'warn', 'error']),
        msg, InvalidConfiguration, { name: 'logger' });
    }
    if (config.queueManager) {
      REQUIRE(includesAllKeysOf(config.queueManager, [
        'maxConcurrency', 'maxRequests', 'numberOfRequests', 'numberOfUnprocessed', 'numberOfRunning', 
        'numberOfQueues', 'enqueue', 'numberOfQueued', 'numberOfWaiting'
      ]), msg, InvalidConfiguration, {
        name: 'queueManager'
      });
    }
  }

  /**
   * @internal
   * Whether or not a lock is acquired.
   */
  protected get _acquired() { return this.#acquired };
  
  /**
   * @internal
   * get configurations.
   */
  protected abstract get _config(): Readonly<Required<LockBaseConfig>>;

  /**
   * @internal
   * Lock instance ID. When a lock is acquired, 
   * this ID is stored within the "lock file" as the "owner ID" of the lock.
   */
  protected get _id() { return this.#id; }

  /** 
   * @internal
   * Lock key
   */
  protected get _key() { return this.#key; };

  /**
   * @internal
   * get logger.
   */
  protected abstract get _logger(): Required<LogProvider>;

  /** @internal */
  #acquired: boolean = false;

  /** @internal */
  #id: string;

  /** @internal */
  #key: string;

  /**
   * @internal
   * Function to report a forced termination during asynchronous processing.
   */
  #onExitRejects: Record<string, ((reason?: unknown) => void)> = {};

  /**
   * @internal
   * Function to report that an lock compromised error occurred during asynchronous processing.
   */
  #onInterruptRejects: Record<string, ((reason?: unknown) => void)> = {};

  /**
   * @internal
   * Constructor.
   * @param key     Lock key.
   * @param config  Configuration.
   */
  protected constructor(key: string/*, config: LockBaseConfig = LockBase.#config*/) {
    this.#key = key;
    this.#id  = crypto.randomUUID();
  }

  /**
   * @internal
   * @abstract
   * Acquire the lock.
   * @param options Lock options.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  protected async _acquire(options: AllOptions<O, I>): Promise<void> {
    return this._acquireSync(options);
  }
 
  /**
   * @internal
   *  
   */
  protected _acquireSync(_: AllOptions<O, I>): void {
    this.#acquired = true;
  }

  /**
   * @internal
   * @abstract
   * Decrement the re-entry lock counter.
   * @param options Lock options.
   */
  protected abstract _decReantryCount(_options: AllOptions<O, I>): Promise<void>;

  /**
   * @internal
   * @abstract
   * Increment the re-entry lock counter.
   * @param options Lock options.
   */
  protected abstract _incReantryCount(_options: AllOptions<O, I>): Promise<void>;

  /**
   * @internal
   * Check whether it has been cancelled.
   * @param options Lock options.
   * @returns 
   */
  protected _isAlreadyCancelled(options: AllOptions<O, I>) {
    return options._monitor?.cancelled as boolean;
  }

  /**
   * @internal
   * Get debug mode.
   * @returns `true` if debug mode is on.
   */
  protected get _isDebug() {
    return this._config._debug;
  }

  /** 
   * @internal
   * @abstract
   * Get the lock ID.
   * @returns Lock ID.
   */
  protected abstract get _lockId(): string;

  /**
   * @internal
   * @abstract
   * A synchronous function that is called immediately after a lock callback completes or is cancelled (due to an error).
   */
  protected abstract _onDoneOrCancelled(_options: AllOptions<O, I>): void;

  /**
   * @internal
   * @abstract
   * Handle errors that occur while locked.
   * @param err       Error instance.
   * @param operation Operation description
   * @param options   Lock options.
   * @param codeIfNon Error code.
   */
  protected _onError(err: unknown, operation: string, options: AllOptions<O, I>, codeIfNon: string = 'LockError') {
    if (this._isAlreadyCancelled(options)) return;
    const code: string = (err instanceof Error && 'code' in err && err.code ? String(err.code) : codeIfNon);
    this.#setMonitor({ cancelled: true, reason: code, cause: err, operation}, options);
    // If it is anything other than `TTLExceeded`, reject the interrupt promise.
    if (err instanceof TTLExceeded === false) {
      this.#rejectPromise(this.#onInterruptRejects, options._sharerId, err);
    };
  }

  /**
   * @internal
   * @abstract
   * Execute termination processing.<br>
   * In the Windows version, this is not called upon forced termination (process.kill()), but the implementation is being retained.
   * @param code    Exit code.
   * @param signal  Recieved signal.
   */
  protected _onExit(code: number | null | undefined, signal: NodeJS.Signals | null) {
    // If there is an unresolved promise, set an interruption error and abort the lock process.
    Object.keys(this.#onExitRejects).forEach(key => {
      this.#rejectPromise(this.#onExitRejects, key, new LockError("Forced termination.", {
        code: 'ETERM',
        props: { reason: { code, signal } }
      }));
    });
  }

  /** 
   * @internal
   * @abstract
   * Make preparations for the lock.
   * @param options Lock options.
   */
  protected _prepare(options: AllOptions<O, I>): void {
    this.#newMonitor(options);
    options._lockId  = this._lockId;
    options._sharerId = crypto.randomUUID();
    // Note: This ID is a unique identifier assigned to each lock request.
    // If the lock is successfully acquired via the request (i.e., the key is not currently locked),
    // `_sharerId` is set to match this instance's ID (`this.#id`) upon acquisition.
  }

  /**
   * @internal
   * @abstract
   * Release the lock.
   * @param options Lock options.
   */
  // eslint-disable-next-line @typescript-eslint/require-await
  protected async _release(options: AllOptions<O, I>): Promise<void> {
    return this._releaseSync(options);
  }

  /**
   * @internal
   * @abstract
   * Release the lock.
   * @param options Lock options.
   */
  protected _releaseSync(_: AllOptions<O, I>): void {
    this.#acquired = false;
  }
  
  /**
   * @internal
   * @abstract
   * Acquires a lock for the specified key,
   * executes the function `onLockFn` under exclusive control, 
   * and returns a Promise that resolves with the return value of `onLockFn` after the lock is released.
   * @param onLockFn  A user-specified callback function to be executed after acquiring the lock.
   * @param options   Lock options.
   * @returns A `Promise` that resolves with the return value of `onLockFn`.
   */
  protected async _withLock<T>(onLockFn: CallbackOnLock<T>, options: AllOptions<O, I>): Promise<T> {
    REQUIRE_DEBUG(onLockFn && typeof onLockFn === 'function', 'Invalid onLockFn.', LockError, {code: 'InvalidError'});

    const whithLockInContext = async (): Promise<T> => {
      // Preparing for recursive lock checks.
      const rc = this.#getLockContext();
      if (!rc) {
        // Since there is no context for reentrancy lock detection yet, I will create a new context and call `withLock` again within it.
        return this.#runInNewContext<T>(whithLockInContext, options);
      }

      // Re-entry lock check.
      if (this.#isReentry(options)) {
        // Error if reentrant locks are not permitted.
        if (!options.allowReentry) throw new DeadlockDetected(undefined, { key: this.#key });

        // Since re-entry is permitted, increment the lock count and then execute the callback.
        this._logger.trace(`Allow re-entry lock(key=${this.#key}) ` + "in accordance with `options.allowReentry`.");
        return this.#execLockCommon<T>(
          onLockFn,
          async () => this._incReantryCount(options),
          async () => this._decReantryCount(options),
          'Re-entrant locking callback.',
          options
        );
      }

      // Exeute locking operations.
      const start = Date.now();
      const exec = async (): Promise<T> => {
        options._queueTimeSpent = Date.now() - start;
        return this.#execLockCommon<T>(
          onLockFn,
          async () => this._acquire(options),
          async () => this._release(options),
          'Callback or Timer in withLock().',
          options,
        );
      };

      return this._config.queueManager === undefined ? exec() : this.#enqueue(exec, options)
    }

    return whithLockInContext();
  }

  /**
   * @internal 
   * Create a promise with externally accessible resolve and reject functions. 
   */
  #createPromise() {
    let resolve!: (value: unknown) => void;
    let reject!: (reason?: unknown) => void;
    return {
      promise: new Promise((resolvePromise, rejectPromise) => {
        // Promise executor runs synchronously, so these are initialized before return.
        resolve = resolvePromise;
        reject = rejectPromise;
      }),
      resolve,
      reject
    };
  }

  /**
   * @internal
   * Create a timer for TTL.
   * @param options Lock options.
   */
  #createTtlTimer(options: AllOptions<O, I>): { id: NodeJS.Timeout | null, promise: Promise<unknown> } {
    let id: NodeJS.Timeout | null = null;
    const ttlMs = options.ttlMs;
    const promise = new Promise((_, reject) => {
      id = setTimeout(() => {
        reject(new TTLExceeded(undefined, { ttlMs, key: this.#key }));
      },
      ttlMs);
    });
    return { id, promise };
  }

  /**
   * @internal
   */
  #getQueueId(options: AllOptions<O, I>): string {
    return options._lockId;
  }

  /**
   * @internal
   * Add a lock request (callback) to the queue. 
   */
  // 受付キューのタイムアウトー＞既にロックされているから、タイムアウト（LockAcquisitionTimeout？）　タイムアウトエラーで、理由は、同キー解除待ち（LockAcquisitionTimeout）
  // 実行キューのタイムアウトー＞ロック取得タイムアウト、、別ロックが処理中でロック取得できなかった。
  // ★★★結論！　LockAcquisitionTimeout　改め ロック取得タイムアウト、そして、その理由(cause)に、受付キュー内タイムアウト、あるいは、実行キュー内タイムアウト、ネストキュー内タイムアウト、、、となる。
  async #enqueue<T>(cb: () => Promise<T>, options: AllOptions<O, I>): Promise<T> {
    REQUIRE_DEBUG(this._config.queueManager !== undefined, 'queueManager is undefined!', LockError, { code: 'InvalidError' });
    options._queueId = this.#getQueueId(options);
    try {
      return await this._config.queueManager!.enqueue<T>({
        id: options._sharerId,
        queueId: options._queueId,
        task: cb,
        type: this.#isNested ? 'nested' : 'regular',
      }, {
        timeout: options.timeoutMs,
      });
    }
    catch (err) {
      if (err instanceof QueueMaxRequestsExceeded) {
        throw new LockRequestsExceeded(undefined, {
          maxRequests: err.maxRequests,
          key: this.#key,
          props: { cause: err }
        })
      }
      if (err instanceof QueueWaitTimeout) {
        throw new LockAcquisitionTimeout(
          err.queueType === 'execution' 
          ? "Timeout while waiting for the completion of other requests."
          : "Timeout while waiting for the completion of requests with the same key.", {
          key: this.#key,
          timeoutMs: options.timeoutMs,
          reason: err.queueType === 'execution' ? 'QueueTimeout' : 'LockInProgress',
          props: { cause: err }
        })
      } 
      throw err;
    }
  }

  /**
   * @internal
   * Execute callback function in child context (for reentrant lock detection).
   * @param onLockFn  A user-specified function called during the lock.
   * @param options   Lock options.
   * @returns A `Promise` that resolves to the return value of onLockFn.
   */
  async #execCallback<T>(onLockFn: CallbackOnLock<T>, options: AllOptions<O, I>): Promise<T> {
    REQUIRE_DEBUG(options._monitor !== undefined, 'options._monitor is undefined!', LockError, { code: 'InvalidError' });
    let context = this.#getLockContext();
    REQUIRE_DEBUG(context !== undefined, 're-entrant context is undefined!', LockError, { code: 'InvalidError' });
    options._contextId = context!.id;
    options._monitor = context!.monitor;
    // Execute the callback within a context that inherits the current context information 
    // and includes an additional lock ID.
    if (!context!.heldLocks.has(options._lockId)) {
      context = { id: options._contextId, monitor: options._monitor, heldLocks: new Set(context?.heldLocks) };
      context.heldLocks.add(options._lockId);
    }

    return LockBase.#als.run(context!, async () => onLockFn(context!.monitor));
  }

  /**
   * @internal
   * A common method for executing a callback function while holding a lock.
   * @param onLockFn  Callback function to execute while locked.
   * @param aquire    Lock acquisition function
   * @param release   Lock release function
   * @param operation Operation description.
   * @param options   Lock options.
   */
  async #execLockCommon<T>(onLockFn: CallbackOnLock<T>, aquire: () => Promise<void>, 
    release: () => Promise<void>, operation: string, options: AllOptions<O, I>): Promise<T> {
    // Acquire the lock.
    await aquire();

    // Created promises.
    const ttlTimer      = this.#createTtlTimer(options);
    const onExitPromise = this.#createPromise();
    const cbPromise     = this.#execCallback(onLockFn, options);
    const racePrs = [cbPromise, ttlTimer.promise, onExitPromise.promise];
    // Register reject functions.
    this.#onExitRejects[options._sharerId] = onExitPromise.reject;

    const interruptPromise = this.#createPromise();
    racePrs.push(interruptPromise.promise);
    this.#onInterruptRejects[options._sharerId] = interruptPromise.reject;

    // A race between callback processing and the TTL timer.
    try {
      return await Promise.race(racePrs)
        .finally(() => { // In any case, turn off the timer.
          // Call the following to clean up timers or other mechanisms set up outside of this scope
          this._onDoneOrCancelled(options);
          // Avoid if statements as a measure against coverage issue
          ttlTimer.id && clearTimeout(ttlTimer.id);
          onExitPromise.resolve('No forced termination');
          delete this.#onExitRejects[options._sharerId];
          interruptPromise.resolve('Ok');
          delete this.#onInterruptRejects[options._sharerId];
        }
      ) as T;
    }
    catch (err) {
      this._onError(err, operation, options, 'ECALLBACK');
      throw err;
    }
    finally {
      await release();
    }
  }

  /** 
   * @internal
   * Retrieve the current context. <br>
   * It is set to `private` for testing purposes.
   */
  #getLockContext() : LockContext | undefined {
    return LockBase.#als.getStore();
  }

  /**
   * @internal
   * Check whether it is nested lock.
   * @param options   Lock options.
   */
  get #isNested(): boolean {
    REQUIRE_DEBUG(this.#getLockContext()?.heldLocks !== undefined, "Lock context is undefined. Maybe a bug.", LockError, { 
      code: 'InvalidError'
    }, {
      name: 'LockContext'
    });
    return this.#getLockContext()?.heldLocks.size as number > 0;
  }

  /**
   * @internal
   * Check whether re-entrant locking is used.
   * @param options   Lock options.
   */
  #isReentry(options: AllOptions<O, I>): boolean {
    return Boolean(this.#getLockContext()?.heldLocks.has(options._lockId));
  }

  /**
   * @internal
   * Create a new monitor and set it in `options`.
   * @param options   Lock options.
   * @returns Created new monitor.
   */
  #newMonitor(options: AllOptions<O, I>): Monitor {
    return options._monitor = {
      cancelled:false, 
      id: Math.random().toString(36).slice(2)
    };
  }

  /**
   * @internal
   * Reject the promise due to an occurrence such as an interrupt error.
   */
  #rejectPromise(rejects: Record<string, (reason?: unknown) => void>, id: string, reason: unknown) {
    if (rejects[id]) {
      const reject = rejects[id];
      delete rejects[id];
      reject(reason);
    }
  }

  /**
   * @internal
   * Create a new context and execute the function `fn` within the context.
   */
  async #runInNewContext<T>(fn: () => Promise<T>, options: AllOptions<O, I>): Promise<T> {
    const id = options._contextId = crypto.randomUUID();
    const monitor = options._monitor;
    const initialContext: LockContext = { id, monitor, heldLocks: new Set<string>() };
    return LockBase.#als.run(initialContext, async () => fn());
  }

  /**
   * @internal
   * Set the value on the monitor.
   * @param monitor Lock monitor.
   * @param options Lock options.
   * @returns Monitor reflecting the values.
   */
  #setMonitor(mon: Monitor, options: AllOptions<O, I>): void {
    options._monitor = options._monitor || this.#newMonitor(options);
    Object.assign(options._monitor, mon);
  }

}

/**
 * Register termination processing (for both normal termination and forced termination via `kill()` or similar).
 * In the Windows version, this is not called upon forced termination (process.kill()), but the implementation is being retained.
 */
onExit(LockBase.onExit);
