[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / TimerInfo

# Interface: TimerInfo

Defined in: [src/lib/QueueManager.ts:72](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/QueueManager.ts#L72)

Queue timeout infomation.

The allowable duration for items to remain pending in the queue, 
and the error information to be returned if this limit is exceeded.

## Properties

### reason

> **reason**: `unknown`

Defined in: [src/lib/QueueManager.ts:76](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/QueueManager.ts#L76)

An error class instance to be thrown upon timeout.

***

### timeout

> **timeout**: `number`

Defined in: [src/lib/QueueManager.ts:74](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/QueueManager.ts#L74)

Timeout millisecconds.
