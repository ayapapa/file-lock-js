[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / QueueMgrConfig

# Interface: QueueMgrConfig

Defined in: [src/lib/QueueManager.ts:7](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L7)

Queue manager configuration.

## Properties

### maxConcurrency?

> `optional` **maxConcurrency?**: `number`

Defined in: [src/lib/QueueManager.ts:23](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L23)

The maximum number of concurrent top-level executions of independent lock requests.
Nested locks invoked from within a top-level execution are treated as belonging to that same top-level execution and do not consume additional execution slots.
However, if multiple nested locks are initiated without using `await`, they may end up executing concurrently.
Even in such cases, these nested locks are not counted toward the limit for top-level executions.

For example, in the following scenario, Lock A1 is a top-level execution, Lock A2 is a nested lock within Lock A1, and Lock A3 is a nested lock within Lock A2:

Process A
   └─ Lock A1
       └─ Lock A2
           └─ Lock A3

Default is XXX(実験中).　Min is 1.

***

### maxRequests?

> `optional` **maxRequests?**: `number`

Defined in: [src/lib/QueueManager.ts:30](https://github.com/ayapapa/file-lock-js/blob/a07f94716c2d22c17ab1ff295c661e774e20b801/src/lib/QueueManager.ts#L30)

The maximum number of all requests, including those currently being processed, 
for all queues managed by the QueueManager.
Default is XXX(実験中).　Min is 1.
