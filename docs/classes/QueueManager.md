[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / QueueManager

# Class: QueueManager

Defined in: [src/lib/QueueManager.ts:108](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L108)

A class that manages lock request queues. 

A request is added to the end of the regular queue associated with its request ID, and the entry’s status becomes `queued`.

Entries in each queue are moved to the execution queue one by one, 
in sequential order (starting from the front), and are added to the end of the execution queue, and the entry’s status is `waiting`.

In the execution queue, the tasks associated with the requests are executed asynchronously, 
starting from the entry at the front. The number of tasks that can be executed asynchronously 
at any given time is limited by specified configuration `maxConcurrency` is instantiated, and the entry’s status becomes `running`.

Once a request task is completed, the request is removed from the queue management system, and the entry’s status becomes `completed`.

Request entry status: 
- queued: The number of entries in the regular queue waiting to be moved to the execution queue.
- waiting: The number of entries in the execution queue waiting for execution to begin.
- running: The number of entries currently being executed within the execution queue.
- completed: The number of entries that have completed execution within the execution queue.

## Constructors

### Constructor

> **new QueueManager**(`config?`): `QueueManager`

Defined in: [src/lib/QueueManager.ts:177](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L177)

Constructor

#### Parameters

##### config?

[`QueueMgrConfig`](../interfaces/QueueMgrConfig.md) = `...`

Configurations.

#### Returns

`QueueManager`

## Accessors

### maxConcurrency

#### Get Signature

> **get** **maxConcurrency**(): `number`

Defined in: [src/lib/QueueManager.ts:116](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L116)

Get max concurrency.

##### Returns

`number`

***

### maxRequests

#### Get Signature

> **get** **maxRequests**(): `number`

Defined in: [src/lib/QueueManager.ts:119](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L119)

Get the maximum number of all requests, including those currently being executed.

##### Returns

`number`

***

### numberOfQueued

#### Get Signature

> **get** **numberOfQueued**(): `number`

Defined in: [src/lib/QueueManager.ts:135](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L135)

Get number of queued task entries.

##### Returns

`number`

***

### numberOfQueues

#### Get Signature

> **get** **numberOfQueues**(): `number`

Defined in: [src/lib/QueueManager.ts:141](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L141)

Get number of regular queues.

##### Returns

`number`

***

### numberOfRequests

#### Get Signature

> **get** **numberOfRequests**(): `number`

Defined in: [src/lib/QueueManager.ts:147](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L147)

Get number of all entries, including those currently being executed.

##### Returns

`number`

***

### numberOfRunning

#### Get Signature

> **get** **numberOfRunning**(): `number`

Defined in: [src/lib/QueueManager.ts:152](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L152)

Get number of running entries.

##### Returns

`number`

***

### numberOfUnprocessed

#### Get Signature

> **get** **numberOfUnprocessed**(): `number`

Defined in: [src/lib/QueueManager.ts:164](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L164)

Get the number of unprocessed requests,
not including requests that are currently being executed.

##### Returns

`number`

***

### numberOfWaiting

#### Get Signature

> **get** **numberOfWaiting**(): `number`

Defined in: [src/lib/QueueManager.ts:169](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L169)

Get number of waiting entries.

##### Returns

`number`

## Methods

### enqueue()

> **enqueue**\<`T`\>(`request`, `timerInfo`): `Promise`\<`T`\>

Defined in: [src/lib/QueueManager.ts:197](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L197)

Add a task to the least busy queue.

#### Type Parameters

##### T

`T`

#### Parameters

##### request

[`QueueRequest`](../interfaces/QueueRequest.md)\<`T`\>

A lock request task—that is, a function that is called back when its turn arrives.

##### timerInfo

[`TimerInfo`](../interfaces/TimerInfo.md)

Timeout information: the timeout duration and the error object to be thrown upon timeout.

#### Returns

`Promise`\<`T`\>

A promise that resolves to the return value of a `task`.
