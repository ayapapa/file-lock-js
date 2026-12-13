[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / TimerInfo

# Interface: TimerInfo

Defined in: [src/lib/QueueManager.ts:71](https://github.com/ayapapa/file-lock-js/blob/81900db0ab8fc276345e10ea6888f2d4c94cf229/src/lib/QueueManager.ts#L71)

Queue timeout infomation.

The allowable duration for items to remain pending in the queue, 
and the error information to be returned if this limit is exceeded.

## Properties

### reason

> **reason**: `unknown`

Defined in: [src/lib/QueueManager.ts:75](https://github.com/ayapapa/file-lock-js/blob/81900db0ab8fc276345e10ea6888f2d4c94cf229/src/lib/QueueManager.ts#L75)

An error class instance to be thrown upon timeout.

***

### timeout

> **timeout**: `number`

Defined in: [src/lib/QueueManager.ts:73](https://github.com/ayapapa/file-lock-js/blob/81900db0ab8fc276345e10ea6888f2d4c94cf229/src/lib/QueueManager.ts#L73)

Timeout millisecconds.
