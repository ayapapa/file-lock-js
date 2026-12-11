import { AsyncLocalStorage } from 'node:async_hooks';
import { onExit } from 'signal-exit';
import Contracts, { REQUIRE, REQUIRE_DEBUG } from './Contracts.ts';
import { AlreadyLocked, DeadlockDetected, InvalidConfiguration, LockError, PendingLocksExceeded, QueueWaitTimeout, TTLExceeded } from './LockBaseErrors.ts';
import { type AllOptions } from './AllOptions.ts';
import { type LockBaseOptions } from './LockBaseOptions.ts';
import { type LockBaseInternalState } from './LockBaseInternalState.ts'
import { type LockBaseConfig, type LogProvider } from './LockBaseConfig.ts'
import { checkValuesType, includesAllKeysOf } from './Util.ts';
import { type Monitor } from './LockMonitor.ts';
import { QueueManager, QueueMaxRequestsExceeded, type QueueRequest, type TimerInfo } from './QueueManager.ts';

/** 
 * @internal
 * Required basic congigurations.
 */
type LockBaseRequiredConfig = Required<Omit<LockBaseConfig, 'logger'>> & { logger: Required<LogProvider> };

/**
 * @internal
 * Required basic options.
 */
export type LockBaseRequiredOptions = Required<Pick<LockBaseOptions, 'timeoutMs' | 'ttlMs' | 'allowReentry'>>;

/**
 * A default queue manager common to the process. 
 * Configuration is { maxConcurrency: 5, maxRequests: 500 }.
 */
export const defaultQueueManager = new QueueManager({ maxConcurrency: 5, maxRequests: 500 });

/**
 * @internal
 * Default values of LockBaseConfig.
 */
 //export const defaultLockBaseConfig: Readonly<Required<LockBaseConfig>> = {
 export const defaultLockBaseConfig: Readonly<LockBaseRequiredConfig> = {
  logger: _resolveLogger(console/*, false*/),
  queueManager: defaultQueueManager,
  _debug: false,
}

/**
 * Default values of LockBaseRequiredOptions.
 */
export const defaultLockBaseOptions: Readonly<LockBaseRequiredOptions> = {
  timeoutMs:      5000,   // Default maximum wait time for lock release is 5 seconds
  ttlMs:          5000,   // Default lock validity period (time to live) is 5 seconds
  allowReentry:   false,  // Default to disallowing re-entrant locks
};

/**
 * Definition of an options type consisting solely of the required numeric properties of `LockBaseOptions`.
 */
export type LockBaseRequiredNumericOptions = Pick<LockBaseRequiredOptions, 'timeoutMs' | 'ttlMs'>;

/**
 * Definition of the minimum value for the numeric properties of LockBaseOptions. 
 */
export const minimumLockBaseOptions: Readonly<LockBaseRequiredNumericOptions> = {
  timeoutMs:      0,    // Not wait for the release of the preceding-stage lock.
  ttlMs:          1000, // The minimum lifetime for the callback processing after acquiring the lock is 1 second.
}

/** Definition of the return type of callback function to be executed after acquiring the lock. */
export type MaybePromise<T> = T | PromiseLike<T>;

/** Definition of the callback function to be executed after acquiring the lock. */
export type CallbackOnLock<T> = (monitor: Monitor) => MaybePromise<T>;

/** 
 * @internal
 * Value of ReentrantContext.
 */ //★★★queeuIdはコンテキストには、不要かもしれない。　以前、並列キュー＝＝＝受付キューだったとき、空いているところを探すために、追加しもの
 // 従って、これを消すならば、単にSetで良い！（最初の実装に戻る感じです。）
type HeldLockValue = { queueId: string/*, monitor: Monitor*/ };

/** 
 * ★★　名前変更せよ！　リエントラントではなく、単に、コンテキスト情報である。
 * @internal
 * Context object for reentrancy lock detection.
 */
interface ReentrantContext  {
  /** Context id. */
  id: string;
  /** Monitor for the context. */
  monitor: Monitor;
  /** 
   * Set of lock ids in this context.
   * key: `string` Specify lock-id.
   */
  heldLocks: Map<string, HeldLockValue>;
}

/**
 * @internal
 * Copy config. 
 * ★★　copyはこれでよいかも。。ただ、getCongfigや、config getterで返すのConfigViewとするこのViewは、
 * 　loggerConfigured: boolean, queueManagerConfigured: booleanだけ返しインスタンスや返さない。
 *   後に、実態が必要になったなら、状態変更させないメソッドのみを持つラッパーを返す。ラッパーを返すことで、logger.trace = logger.info みたいな変更も無効化できる！！
 * このメソッドは、toConfigViewとする、返すConfigViewは、logger, queueManager以外をPickした型 & {loggerConfigured: boolean, queueManagerConfigured: boolean} 
 * @param config Configurations.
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
      //getCandidates: () => { return queueManager.getCandidates(); },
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
    /*const orgDebug = ret.debug;
    ret.debug = (...args:unknown[]) => { 
      if (debug) orgDebug(...args);
     }
    */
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

  /**
   * Default QueueManager instance. 
   */
  public static get defaultQueueManager(): Readonly<QueueManager> {
    return defaultQueueManager;
  }

  /**
   * Number of queues.
   */
  public static get numberOfQueues(): number {
    return this._config.queueManager?.numberOfQueues ?? 0;
  }
  
  /** 
   * @internal
   * Current basic configurations.
   * **Note: This class does not perform static storage of the configuration; 
   * therefore, saving the configuration is the responsibility of the inheriting class.**
   */
  protected static get _config(): Readonly<Required<LockBaseConfig>> {
    REQUIRE(false, 'not implementd.', LockError, { code: 'ENOTIMPL' });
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
  static #als: AsyncLocalStorage<ReentrantContext> = new AsyncLocalStorage<ReentrantContext>();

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
/*
    const withoutLogger  = { ...config };
    // Since function objects cannot be copied via `structuredClone`, they are excluded for the time being.
    const logger = withoutLogger.logger;
    delete withoutLogger.logger;
    // Properties with `undefined` values ​​are removed for design reasons.
    for (const key in withoutLogger) {
      if (withoutLogger[key] == null) delete withoutLogger[key];
    }
    // Adds `logger` to the copied object and returns it.
    const cloned = structuredClone(withoutLogger);
    return logger ? Object.assign(cloned, { logger: { ...logger } }) : cloned;
    //return Object.assign(structuredClone(withoutLogger), { logger });
*/
  }

  static #checkValuesType(config: LockBaseConfig) {
    checkValuesType(config, defaultLockBaseConfig, 'configuration', InvalidConfiguration);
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
   * Instance fieilds. 
   */

  /**
   * @internal
   * Whether or not a lock is acquired.
   */
  protected get _acquired() { return this.#acquired };
  
  /** 
   * @internal
   * Lock key
   */
  protected get _key() { return this.#key; };

  /**
   * @internal
   *  Logger.
   */
  protected abstract get _logger(): Required<LogProvider>;

  protected abstract get _config(): Readonly<Required<LockBaseConfig>>;

  /**
   * @internal
   * Lock instance ID. When a lock is acquired, 
   * this ID is stored within the "lock file" as the "owner ID" of the lock.
   */
  protected get _id() { return this.#id; }

  /** @internal */
  #acquired: boolean = false;

  /** @internal */
  #id: string;

  /** 
   * @internal
   * Lock key
   */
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
   * Task queue dedicated to a key. 
   * When using this, ensure you use the queue obtained via #getDedicatedQueue().
   */
  //#dedicatedQueue: AsyncQueue | undefined = undefined;

/*  #getDedicatedQueue() {
    if (this.#dedicatedQueue === undefined) {
     this.#dedicatedQueue = LockBase.#getQueue(this.#key);
    }
    return this.#dedicatedQueue!;
  }
    */
  /**
   *  Instance methods. 
   */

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
    this._acquireSync(options);
  }
 
  protected _acquireSync(_: AllOptions<O, I>): void {
    this.#acquired = true;
  }

  /**
   * @internal
   * Outputs a debug log.<br>
   * Outputs via `logger.log()` only when `_debug` in the configuration (the `config` constructor argument) is set to `true`.
   * Headers (such as [DEBUG]) are not automatically added.
   * @param args The arguments passed to `logger.log()`.
   */
/*  protected _debugLog(...args: unknown[]): void {
    this._isDebug && this._logger.log(...args);
  }
*/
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
  protected _onError(err: unknown, operation: string, options: AllOptions<O, I>, codeIfNon: string = 'ELOCK') {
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
    this._releaseSync(options);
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
    REQUIRE_DEBUG(onLockFn && typeof onLockFn === 'function', 'Invalid onLockFn.', LockError, {code: 'EINVAL'});

    const whithLockInContext = async (): Promise<T> => {
      // Preparing for recursive lock checks.
      const rc = this.#getReentrantContext();
      if (!rc) {
        // Since there is no context for reentrancy lock detection yet, I will create a new context and call `withLock` again within it.
        return this.#runInNewContext<T>(/*async () => */whithLockInContext/*()*/, options);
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
      //const timeout = options.timeoutMs;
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
      //const queue = this.#selectQueue(options);
      //return queue === undefined
      return this._config.queueManager === undefined
      ? exec()
      : this.#enqueue(exec, options)
    }

    return whithLockInContext();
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
  async #enqueue<T>(cb: () => Promise<T>, options: AllOptions<O, I>): Promise<T> {
    REQUIRE_DEBUG(this._config.queueManager !== undefined, 'queueManager is undefined!', LockError, { code: 'EINVAL' });
    options._queueId = this.#getQueueId(options);
    try {
      return await this._config.queueManager!.enqueue<T>({
        id: options._sharerId,
        contextId: options._contextId, // ★★★　見直し
        queueId: options._queueId,
        task: cb,
        type: this.#isNested ? 'nested' : 'regular',
      }, {
        timeout: options.timeoutMs,
        reason: new QueueWaitTimeout(undefined, {
          timeoutMs: options.timeoutMs,
          key: this.#key,
        })
      });
    }
    catch (err) {
      if (err instanceof QueueMaxRequestsExceeded) {
        throw new PendingLocksExceeded(undefined, {
          maxPending: err.maxRequests,
          key: this.#key,
          props: { cause: err }
        })
      }
      if (err instanceof QueueWaitTimeout) {
        throw new AlreadyLocked(undefined, {
          key: this.#key,
          timeoutMs: options.timeoutMs,
          props: { cause: err, reason: 'ExistingLock' }
        })
      } 
      throw err;
    }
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
   * Execute callback function in child context (for reentrant lock detection).
   * @param onLockFn  A user-specified function called during the lock.
   * @param options   Lock options.
   * @returns A `Promise` that resolves to the return value of onLockFn.
   */
  async #execCallback<T>(onLockFn: CallbackOnLock<T>, options: AllOptions<O, I>): Promise<T> {
    REQUIRE_DEBUG(options._monitor !== undefined, 'options._monitor is undefined!', LockError, { code: 'EINVAL' });
    let context = this.#getReentrantContext();
    REQUIRE_DEBUG(context !== undefined, 're-entrant context is undefined!', LockError, { code: 'EINVAL' });
    options._contextId = context!.id;
    options._monitor = context!.monitor;
    // 現コンテキスト情報を引き継いぎ、自身のロックIDを追加したコンテキストで、コールバックを実行する
    if (!context!.heldLocks.has(options._lockId)) {
      //context!.heldLocks.set(options._lockId, { queueId: options._queueId });
      context = { id: options._contextId, monitor: options._monitor, heldLocks: new Map(context?.heldLocks) };
      context.heldLocks.set(options._lockId, { queueId: options._queueId });
    }
    // 
    return LockBase.#als.run(context!, async () => onLockFn(context!.monitor));
    /*
    let child: ReentrantContext;
    let monitor: Monitor = options._monitor as Monitor; // Type-cast it, as it has already been checked via a precondition.
    const contextId: string = options._contextId;
    if (parent?.heldLocks.has(contextId)) {
      // Share the parent's monitor to share process interruption information between them.
      options._monitor = monitor = parent.heldLocks.get(contextId)!.monitor;
      child = parent;
    }
    else {
      child = { heldLocks: new Map(parent?.heldLocks) };
      child.heldLocks.set(contextId, { queueId: options._queueId, monitor });
    }

    return LockBase.#als.run(child, async () => onLockFn(monitor));
    */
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
    const onExitPromise = this.#createDeferredPromise();
    const cbPromise     = this.#execCallback(onLockFn, options);
    const racePrs = [cbPromise, ttlTimer.promise, onExitPromise.promise];
    // Register reject functions.
    this.#onExitRejects[options._sharerId] = onExitPromise.reject;

    const interruptPromise = this.#createDeferredPromise();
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
  #getReentrantContext() : ReentrantContext | undefined {
    return LockBase.#als.getStore();
  }

  /**
   * @internal
   * Check whether it is nested lock.
   * @param options   Lock options.
   */
  get #isNested(): boolean {
    REQUIRE_DEBUG(this.#getReentrantContext()?.heldLocks !== undefined, "Lock context is undefined. Maybe a bug.", LockError, { 
      code: 'EINVAL'
    }, {
      name: 'LockContext'
    });
    return this.#getReentrantContext()?.heldLocks.size as number > 0;
  }

  /**
   * @internal
   * Check whether re-entrant locking is used.
   * @param options   Lock options.
   */
  #isReentry(options: AllOptions<O, I>): boolean {
    return Boolean(this.#getReentrantContext()?.heldLocks.has(options._lockId));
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

  /** Create a promise with externally accessible resolve and reject functions. */
  #createDeferredPromise() {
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
   * @param rejects 
   * @param key 
   * @param reason 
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
   * @param {function} fn Callback function to be called within the context.
   * @returns 
   */
  async #runInNewContext<T>(fn: () => Promise<T>, options: AllOptions<O, I>): Promise<T> {
    const id = options._contextId = crypto.randomUUID();
    const monitor = options._monitor;
    const initialContext: ReentrantContext = { id, monitor, heldLocks: new Map<string, HeldLockValue>() };
    return LockBase.#als.run(initialContext, async () => fn());
  }

  /**
   * @internal
   * Select a queue while checking the context to avoid nested locks. 
   * If no suitable queue can be found among the `regular queue`s, use a `dedicated queue`.
   */
  /*
  #selectQueue(options: AllOptions): Queue | undefined {
    if (!this._config.queueManager) return undefined;
    let selected = undefined;
    try {
/*
      const queues = this._config.queueManager.getCandidates();
      const heldLocks = this.#getReentrantContext()?.heldLocks;
      if (heldLocks == null || heldLocks.size === 0)
        return selected = queues[0];
      const hla = [...heldLocks.values()];
      for(const q of queues) {
        if (hla.find(hl => hl.queueId === q.id) === undefined) {
          return selected = q;
        }
      };
*
      return selected = this._config.queueManager.getDedicatedQueue(this._key);
    }
    finally {
      ENSURE_DEBUG(selected !== undefined, "Failed to select queue.", LockError, {
        code: 'EINVAL', props: { name: 'selected' }
      });
      options._queueId = selected?.id;
    }
  }
*/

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
