import { AsyncQueueBase, AsyncQueue, ParallelAsyncQueue, type QueueRequest as Request, type QueueTask } from './Queue .ts';

/**
 * Queue manager configuration.
 */
interface Config {
  /**
   * The maximum number of concurrent top-level executions of independent lock requests.
   * Nested locks invoked from within a top-level execution are treated as belonging to that same top-level execution and do not consume additional execution slots.
   * However, if multiple nested locks are initiated without using `await`, they may end up executing concurrently.
   * Even in such cases, these nested locks are not counted toward the limit for top-level executions.
   * 
   * For example, in the following scenario, Lock A1 is a top-level execution, Lock A2 is a nested lock within Lock A1, and Lock A3 is a nested lock within Lock A2:
   * ```
   * Process A
   *    └─ Lock A1
   *        └─ Lock A2
   *            └─ Lock A3
   * ```
   * Default is 5.　Min is 1.
   */
  maxConcurrency?: number;

  /**
   * The maximum number of all requests, including those currently being processed, 
   * for all queues managed by the QueueManager.
   * Default is 500.　Min is 1.
   */
  maxRequests?: number;
}

/**
 * Queue type.
 * - 'regular': A queue type that accepts standard requests, that means the request for top-level executions.
 * - 'nested':    A queue type that accepts nested requests, that means the request for nested operation's witthin a top-level executions,
 *  such as those involving nested locks—within the same execution context.
 *  Requests added here are executed without consuming additional execution slots. 
 * 
 * Note: In the case of nested locks, the completion of a parent lock operation may depend on the completion of a child (nested) lock operation. 
 * This can potentially lead to a deadlock-like situation. To address this, the 'nested' type has been provided, 
 * ensuring that nested lock operations are prioritized for execution. 
 */
export type QueueType = 'regular' | 'nested';

export interface QueueRequest<T> extends Request<T> {
  /** Type of the queue. Default is 'regular'*/
  type?: QueueType;
}

/**
 * Queue definition.
 */
interface Queue {
  /** Queue. */
  queue: AsyncQueueBase,
  /** 
   * The unique identifier for the queue. 
   * It is the same as the request ID.
   */
  //id: string; // ★★不要だね、これ
  /** Type of the queue. */
  type: QueueType;
  /** Add a request to the queue. */
  enqueue: <T>(request: QueueRequest<T>, timerInfo: TimerInfo) => T | Promise<T>;
}

/** 
 * Queue timeout infomation.
 * 
 * The allowable duration for items to remain pending in the queue, 
 * and the error information to be returned if this limit is exceeded. 
 */
export interface TimerInfo {
  /** Timeout millisecconds. */
  timeout: number; 
  /** An error class instance to be thrown upon timeout.*/
  //reason: unknown;
}

/**
 * A class that manages lock request queues. 
 * 
 * A request is added to the end of the regular queue associated with its request ID, and the entry’s status becomes `queued`.
 * 
 * Entries in each queue are moved to the execution queue one by one, 
 * in sequential order (starting from the front), and are added to the end of the execution queue, and the entry’s status is `waiting`.
 * 
 * In the execution queue, the tasks associated with the requests are executed asynchronously, 
 * starting from the entry at the front. The number of tasks that can be executed asynchronously 
 * at any given time is limited by specified configuration `maxConcurrency` is instantiated, and the entry’s status becomes `running`.
 * 
 * Once a request task is completed, the request is removed from the queue management system, and the entry’s status becomes `completed`.
 * 
 * Request entry status: 
 * - queued: The number of entries in the regular queue waiting to be moved to the execution queue.
 * - waiting: The number of entries in the execution queue waiting for execution to begin.
 * - running: The number of entries currently being executed within the execution queue.
 * - completed: The number of entries that have completed execution within the execution queue.
 */
export class QueueManager {
  readonly #config: Required<Config>;
  readonly #regularQueues = new Map<string, AsyncQueue>();
  readonly #nestedQueues = new Map<string, AsyncQueue>();
  readonly #executionQueue;

  /** Get max concurrency. */
  public get maxConcurrency() { return this.#config.maxConcurrency };

  /** Get the maximum number of all requests, including those currently being executed. */
  public get maxRequests() { return this.#config.maxRequests };

  /** Get number of queued task entries. */
  public get numberOfQueued() {
    return this.#getNumberOfQueued(this.#regularQueues) 
    + this.#getNumberOfQueued(this.#nestedQueues);
  }

  /** Get number of regular queues. */
  public get numberOfQueues() {
    return this.#regularQueues.size + this.#nestedQueues.size;
  }

  /** Get number of all entries, including those currently being executed. */
  public get numberOfRequests() {
    return this.numberOfUnprocessed + this.numberOfRunning;
  }

  /** Get number of running entries. */
  public get numberOfRunning() {
   return this.#getNumberOfRunning(this.#nestedQueues) 
    + this.#executionQueue.numberOfRunning;
  }

  /**
   * Get the number of unprocessed requests,
   * not including requests that are currently being executed. 
   */
  public get numberOfUnprocessed() {
    return this.numberOfQueued + this.numberOfWaiting;
  }

  /** Get number of waiting entries. */
  public get numberOfWaiting() {
    return this.#executionQueue.numberOfQueued;
  }

  /**
   * Constructor
   * @param config  Configurations.
   */
  public constructor(config: Config = { maxConcurrency: 5, maxRequests: 500 }) {
    const conf = { ...config };
    if (conf.maxConcurrency == null) conf.maxConcurrency = 5;
    if (conf.maxRequests == null) conf.maxRequests = 500;
    conf.maxConcurrency = Math.max(conf.maxConcurrency, 1);
    conf.maxRequests = Math.max(conf.maxRequests, 1);
    this.#config = conf as Required<Config>;
    this.#executionQueue = new ParallelAsyncQueue(/*'executionQueue', */this.#config.maxConcurrency, new QueueWaitTimeout('execution'));
  }

  /**
   * Add a task to the least busy queue.
   * @param request A lock request task—that is, a function that is called back when its turn arrives.
   * @param timerInfo Timeout information: the timeout duration and the error object to be thrown upon timeout.
   * @returns A promise that resolves to the return value of a `task`.
   */
  public async enqueue<T>(request: QueueRequest<T>, timerInfo: TimerInfo): Promise<T> {
    if (this.numberOfRequests >= this.#config.maxRequests) {
      throw new QueueMaxRequestsExceeded(this.#config.maxRequests)
    }

    const qInfo = this.#getQueueInfo(request.queueId, request.type ?? 'regular');
    // If the timeout is 0 and there are remaining items in the queue, treat it as an immediate timeout.
    if (timerInfo.timeout <= 0 && (qInfo.queue.numberOfQueued + qInfo.queue.numberOfRunning) > 0) {
      throw new QueueWaitTimeout('regular');
    }

    return qInfo.enqueue<T>(request, timerInfo);
  }

  /** 
   * Get a dedicated queue 
   * @param id  An identifier for a dedicated queue. It is recommended to use one that is uniquely linked to the lock key.
   * @returns A queue dedicated to a specific ID.
   */
  #getQueueInfo(id: string, type: QueueType): Queue {
    let queues, pq;
    if (type === 'regular') {
      queues = this.#regularQueues;
      pq = this.#executionQueue;
     }
     else {
      queues = this.#nestedQueues;
     }
    let q = queues.get(id);
    if (!q) {
      queues.set(id, (q = new AsyncQueue(/*id, */new QueueWaitTimeout(type), pq)));
    }
    return {
      queue: q,
      type,
      enqueue: async <T>(request: QueueRequest<T>, timerInfo: TimerInfo) => {
        return this.#enqueue(q, request, timerInfo);
      }
    }
  }

  /** 
   * @internal
   * Add a task to the queue.
   */
  async #enqueue<T>(queue: AsyncQueue, request: QueueRequest<T>, timerInfo: TimerInfo): Promise<T> {
    return queue.enqueue(request, timerInfo);
  }

  /**
   * @internal
   * Get number of queued entries in the queues.
   */
  #getNumberOfQueued(qeues: AsyncQueue[] | Map<unknown, AsyncQueue>) {
    let ret = 0;
    qeues.forEach(q => { ret += q.numberOfQueued });
    return ret;
  }

  /**
   * @internal
   * Get number of running entries in the queues.
   */
  #getNumberOfRunning(qeues: AsyncQueue[] | Map<unknown, AsyncQueue>) {
    let ret = 0;
    qeues.forEach(q => { ret += q.numberOfRunning });
    return ret;
  }
}

/** Max requests exceeded error. */
export class QueueMaxRequestsExceeded extends Error {
  /** Maximum number of reauests. */
  public readonly maxRequests: number;
  /** 
   * Constructor
   * @param maxRequests - Maximum number of requests managed in queue manager.
   */
  constructor(maxRequests: number) {
    super('The number of entries being managed has reached the limit.');
    this.maxRequests = maxRequests;
  }
}

/** Queue wait time timeout error. */
export class QueueWaitTimeout extends Error {
	/** Maximum number of reauests. */
	public queueType: QueueType | 'execution';
	/**
	 * Constructor.
	 * @param type  Type of queue.
	 */
	constructor(type: QueueType | 'execution') {
		super("Queue wait timeout.");
		this.queueType = type;
	}
}

export { type Config as QueueMgrConfig, type QueueTask };
