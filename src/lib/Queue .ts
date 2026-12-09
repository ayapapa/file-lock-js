/** Task definition to be registered in a queue. */
export type QueueTask<T> = (id: string) => T | Promise<T>;

/**
 * Queue request.
 */
export interface QueueRequest<T> {
  /** 
   * Request ID. 
	 * ★★★以下の説明は要らないかもね。。。もしくは、このIDそのものが要らなそうなんだけれど、、リクエストが確かに自分が発行した者か否かを確認するためにいっぱい的に必要とされるもだと思う
	 * ⇒なので、残すか、、でも、説明は要らないね・
   * It is strongly recommended to use a value that is uniquely associated with the lock key. 
   * If your operational setup involves using the same key but different lock directories, 
   * this ID should be uniquely associated with the lock file path.
   */
  id: string; // ★★これ必要ですか？？ｗ　⇒　残すか、、

	/** ★★なくても良いかもね！！
	 * Context ID. 
	 * これは、トップレベルの実行単位を識別するものであり、ネストロックの判定に利用されます。例えば、ある処理の中で複数のロックを取得する場合、同じコンテキストIDを使用することで、ネストロックの判定が可能になります。
	 * It is strongly recommended to use a value that is uniquely associated with the lock key. 
	 * If your operational setup involves using the same key but different lock directories, 
	 * this ID should be uniquely associated with the lock file path.
	 */
  contextId: string;

  /** The unique identifier for the queue which the request belongs to. */
  queueId: string;

  /** 
   * The task to be executed.
   */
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
	//#running = false;
	readonly #id: string;
	//readonly #parallelQueue: ParallelAsyncQueue;

	/** Id of this queue. */
	public get id(): string { return this.#id; }

	/** Number of all (pending and running) entries. */
	/*public get numberOfEntries(): number { 
		return this.numberOfQueued + this.numberOfRunning;
	}
	*/
	/** Number of queued entries. */
	public get numberOfQueued(): number { 
		return this.#queue.length;
	}

	/** Number of running entries. */
	public abstract get numberOfRunning(): number;

	/** @internal */
/*
	protected get _queue(): QueueItem<unknown>[] {
		return this.#queue;
	}
*/
	/**
	 * Constructor for the asynchronous task queue.
	 * @param id 
	 */
	public constructor(id: string) {
		this.#id = id;
	}

	/** 
	 * Add a task to the queue. 
	 * Added tasks are executed sequentially.
	 * @param task Task to add to the queue.
	 * @param timerInfo Information on the maximum wait time for tasks.
	 */
	public async enqueue<T>(request: QueueRequest<T>, timerInfo: { timeout: number, reason: unknown }): Promise<T> {
		const start = Date.now();
		return new Promise<T>((resolve, reject) => {
			const item = {
				request,
				resolve: resolve as (value: unknown) => void,
				reject,
				enqueuedAt: start,
				timeout: timerInfo.timeout,
				reason: timerInfo.reason,
				timer: setTimeout(() => {
					const index = this.#queue.indexOf(item);
					(index !== -1) &&	this.#queue.splice(index, 1);
					reject(timerInfo.reason);
				}, timerInfo.timeout),
			}
			this.#push(item);
			void this._processNext();
		});
	}

	protected abstract _startTask(): void;
	protected abstract _completeTask(): void;
	/**
	 * @internal 
	 * Execute the following task. 
	 */
	protected async _processNext(): Promise<void> {
		if (!this._canProceed()) return; 
		const item = this.#queue.shift(); // ★　あとで見直すかも！　キューから削除するのは、最後にする可能性あり！！
		if (!item) return;
		this._startTask();
		try {
			await this._execTask(item);
		} finally {
			this._completeTask();
			void this._processNext();
		}
	}

	protected abstract _canProceed(): boolean;

	protected async _execTask<T>(item: QueueItem<T>): Promise<void> {
		try {
			item.timer != null && clearTimeout(item.timer);
			const result = await this._execTaskInternal(item);
			item.resolve(result);
		} catch (error) {
			item.reject(error);
		}
	}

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
	 * @param id 
	 */
	public constructor(id: string, parallelQueue?: ParallelAsyncQueue) {
		super(id);
		this.#parallelQueue = parallelQueue;// ?? new ParallelAsyncQueue('ParallelQueue', 1);
	}

	/** 
	 * Add a task to the queue. 
	 * Added tasks are executed sequentially.
	 * @param task Task to add to the queue.
	 * @param timerInfo Information on the maximum wait time for tasks.
	 */
	/*
	public async enqueue<T>(task: QueueTask<T>, timerInfo: { timeout: number, reason: unknown }): Promise<T> {
		const start = Date.now();
		return new Promise<T>((resolve, reject) => {
			const item = {
				task,
				resolve: resolve as (value: unknown) => void,
				reject,
				enqueuedAt: start,
				timeout: timerInfo.timeout,
				reason: timerInfo.reason,
				timer: setTimeout(() => {
					const index = this._queue.indexOf(item);
					(index !== -1) &&	this._queue.splice(index, 1);
					reject(timerInfo.reason);
				}, timerInfo.timeout),
			}
			this.#push(item);
			void this._processNext();
		});
	}
*/
	protected override _startTask(): void {
		this.#running = true;
	}
	
	protected override _completeTask(): void {
		this.#running = false;
	}

	/**
	 * @internal 
	 * Execute the following task. 
	 */
/*	protected async _processNext(): Promise<void> {
		const item = this._nextItem();
		if (!item) return;

	
		try {
			await this._execTask(item);
		} finally {
			this.#running = false;
			void this._processNext();
		}
	}
*/
	protected override _canProceed(): boolean {
		return !this.#running;
	}

	/*
	protected async _execTask<T>(item: QueueItem<T>): Promise<void> {
		try {
			item.timer != null && clearTimeout(item.timer);
			const result = await this._execTaskInternal(item);
			item.resolve(result);
		} catch (error) {
			item.reject(error);
		}
	}
*/
	protected async _execTaskInternal<T>(item: QueueItem<T>): Promise<T> {
		if (this.#parallelQueue) {
			const timeout = item.timeout - (Date.now() - item.enqueuedAt);
			return await this.#parallelQueue.enqueue(item.request, {
				 timeout, reason: item.reason });
		}
		return await item.request.task(item.request.id);
	}


	/**
	 * @internal
	 * @param item	An item to be queued. 
	 */
	/*
	#push(item: QueueItem<unknown>): void {
		this.#queue.push(item);
	}
		*/
}

export class ParallelAsyncQueue extends AsyncQueueBase {
	readonly #maxConcurrency: number = 1;
	#nRunning = 0;

	/** Number of running entries. */
	public override get numberOfRunning(): number { 
		return this.#nRunning;
	}

	/**
	 * Constructor for the asynchronous task queue.
	 * @param id 
	 * @param maxConcurrency 
	 */
	public constructor(id: string, maxConcurrency: number) {
		super(id);
		this.#maxConcurrency = maxConcurrency;
	}

	protected async _execTaskInternal<T>(item: QueueItem<T>): Promise<T> {
		return await item.request.task(item.request.id);
	}

	protected override _startTask(): void {
		this.#nRunning++;
		//console.log(`ParallelAsyncQueue: ${this.id} - _startTask(): #nRunning = ${this.#nRunning}`);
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

//const parallelQueue = new ParallelAsyncQueue('ParallelQueue', 5);

