/** Task definition to be registered in a queue. */
export type QueueTask<T> = (id: string) => T | Promise<T>;

/**
 * Queue request.
 */
export interface QueueRequest<T> {
  /** Request ID. */
  id: string;

  /** The unique identifier for the queue which the request belongs to. */
  queueId: string;

  /** The task to be executed. */
  task: QueueTask<T>;
}

/** Data structure to be added to a queue. */
interface QueueItem<T> {
	/** The request to be executed. */
	request: QueueRequest<T>;
	/** Resolve the Promise upon successful processing. */
	resolve: (value: T) => void;
	/**Reject the Promise if the operation fails. */
	reject: (reason: unknown) => void;
	/** Time of registration to the queue. */
	enqueuedAt: number;
	/** Maximum wait time for the task to be processed. */
	timeout: number;
	/** Reason for the timeout. */
	reason: unknown;
	/** Timer for the timeout. */
	timer: NodeJS.Timeout;
}

/** Asynchronous task queue. */
export abstract class AsyncQueueBase {

	readonly #queue: QueueItem<unknown>[] = [];
	//readonly #id: string;
	readonly #timoutError: unknown;

	/** Id of this queue. */
	//public get id(): string { return this.#id; }

	/** Number of queued entries. */
	public get numberOfQueued(): number { 
		return this.#queue.length;
	}

	/** Number of running entries. */
	public abstract get numberOfRunning(): number;

	/**
	 * Constructor for the asynchronous task queue.
	 * param id - Queue ID.
	 * @param timoutError - An error object thrown when a timeout occurs.
	 */
	public constructor(/*id: string, */timoutError: unknown) {
		//this.#id = id;
		this.#timoutError = timoutError;
	}

	/** 
	 * Add a task to the queue. 
	 * Added tasks are executed sequentially.
	 * @param request Request.
	 * @param timerInfo Information on the maximum wait time for tasks.
	 * @param "timerInfo.timeout"	Maximum time allowed in the queue.
	 */
	public async enqueue<T>(request: QueueRequest<T>, timerInfo: { timeout: number }): Promise<T> {
		const start = Date.now();
		return new Promise<T>((resolve, reject) => {
			const item = {
				request,
				resolve: resolve as (value: unknown) => void,
				reject,
				enqueuedAt: start,
				timeout: timerInfo.timeout,
				reason: this.#timoutError,
				timer: setTimeout(() => {
					const index = this.#queue.indexOf(item);
					(index !== -1) &&	this.#queue.splice(index, 1);
					reject(this.#timoutError);
				}, timerInfo.timeout),
			}
			this.#push(item);
			void this._processNext();
		});
	}

	/** 
	 * @internal
	 * Start requested task.
	 */
	protected abstract _startTask(): void;

	/** 
	 * @internal
	 * Complete requested task.
	 */
	protected abstract _completeTask(): void;

	/**
	 * @internal 
	 * Execute the task of the next request. 
	 */
	protected async _processNext(): Promise<void> {
		if (!this._canProceed()) return; 
		const item = this.#queue.shift();
		if (!item) return;
		this._startTask();
		item.timer != null && clearTimeout(item.timer);
		try {
			await this._execTask(item);
		}
		finally {
			this._completeTask();
			void this._processNext();
		}
	}

	/**
	 * @internal
	 * Check if next request can be executed.
	 */
	protected abstract _canProceed(): boolean;

	/**
	 * @internal
	 * Execute a task.
	 */
	protected async _execTask<T>(item: QueueItem<T>): Promise<void> {
		try {
			const result = await this._execTaskInternal(item);
			item.resolve(result);
		}
		catch (error) {
			item.reject(error);
		}
	}

	/**
	 * @internal
	 * Task execution logic for each subclass.
	 */
	protected abstract _execTaskInternal<T>(item: QueueItem<T>): Promise<T>;

	/**
	 * @internal
	 * @param item	An item to be queued. 
	 */
	#push(item: QueueItem<unknown>): void {
		this.#queue.push(item);
	}

}

/** Asynchronous task queue. */
export class AsyncQueue extends AsyncQueueBase {
	#running = false;
	readonly #parallelQueue: ParallelAsyncQueue | undefined;

	/** Number of running entries. */
	public override get numberOfRunning(): number { 
		return this.#running ? 1 : 0;
	}

	/**
	 * Constructor for the asynchronous task queue.
	 * param id	- Queue ID.
	 * @param timoutError 	- An error object thrown when a timeout occurs.
	 * @param parallelQueue - A queue used for concurrency control.
	 */
	public constructor(/*id: string, */timoutError: unknown, parallelQueue?: ParallelAsyncQueue) {
		super(/*id, */timoutError);
		this.#parallelQueue = parallelQueue;
	}

	protected override _startTask(): void {
		this.#running = true;
	}
	
	protected override _completeTask(): void {
		this.#running = false;
	}

	protected override _canProceed(): boolean {
		return !this.#running;
	}

	protected async _execTaskInternal<T>(item: QueueItem<T>): Promise<T> {
		if (this.#parallelQueue) {
			const timeout = Math.max(item.timeout - (Date.now() - item.enqueuedAt), 0);
			return await this.#parallelQueue.enqueue(item.request, { timeout });
		}
		return await item.request.task(item.request.id);
	}

}

/** Queue with a concurrency limit. */
export class ParallelAsyncQueue extends AsyncQueueBase {
	readonly #maxConcurrency: number = 1;
	#nRunning = 0;

	/** Number of running entries. */
	public override get numberOfRunning(): number { 
		return this.#nRunning;
	}

	/**
	 * Constructor for the asynchronous task queue.
	 * param id	- Queue ID.
	 * @param maxConcurrency	- Maximum number of concurrent executions.
	 * @param timoutError 		- An error object thrown when a timeout occurs.
	 */
	public constructor(/*id: string, */maxConcurrency: number, timoutError: unknown) {
		super(/*id, */timoutError);
		this.#maxConcurrency = maxConcurrency;
	}

	protected async _execTaskInternal<T>(item: QueueItem<T>): Promise<T> {
		return await item.request.task(item.request.id);
	}

	protected override _startTask(): void {
		this.#nRunning++;
	}
	
	protected override _completeTask(): void {
		this.#nRunning--;
	}

	/**
	 * @internal 
	 */
	protected override _canProceed(): boolean {
		return this.#nRunning < this.#maxConcurrency;
	}

}

