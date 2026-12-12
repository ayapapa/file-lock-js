[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / LockMonitor

# Interface: LockMonitor

Defined in: [src/lib/LockMonitor.ts:7](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/LockMonitor.ts#L7)

Monitoring object passed to the callback function executed after acquiring the lock. 

This is shared between a lock invoked within a top-level and any nested locks.
Consequently, if a nested lock is interrupted for any reason, this can be detected by the parent lock.

## Properties

### cancelled

> **cancelled**: `boolean`

Defined in: [src/lib/LockMonitor.ts:9](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/LockMonitor.ts#L9)

Whether the operation was cancelled.

***

### cause?

> `optional` **cause?**: `unknown`

Defined in: [src/lib/LockMonitor.ts:18](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/LockMonitor.ts#L18)

The object actually caught by the try-catch block. <br>
In many cases, it is an instance of an error class (or a subclass thereof).

***

### id?

> `optional` **id?**: `string`

Defined in: [src/lib/LockMonitor.ts:24](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/LockMonitor.ts#L24)

Monitor ID.

***

### operation?

> `optional` **operation?**: `string`

Defined in: [src/lib/LockMonitor.ts:21](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/LockMonitor.ts#L21)

Operation cancelled.

***

### reason?

> `optional` **reason?**: `string`

Defined in: [src/lib/LockMonitor.ts:12](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/LockMonitor.ts#L12)

Short description of the reason for cancellation determined by FileLock.
