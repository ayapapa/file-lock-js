[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / QueueRequest

# Interface: QueueRequest\<T\>

Defined in: [src/lib/QueueManager.ts:45](https://github.com/ayapapa/file-lock-js/blob/cc76be286a8f6849d5f14ca9f9da37d06ac66b42/src/lib/QueueManager.ts#L45)

## Extends

- `QueueRequest`\<`T`\>

## Type Parameters

### T

`T`

## Properties

### id

> **id**: `string`

Defined in: [src/lib/Queue .ts:9](https://github.com/ayapapa/file-lock-js/blob/cc76be286a8f6849d5f14ca9f9da37d06ac66b42/src/lib/Queue .ts#L9)

Request ID.

#### Inherited from

`Request.id`

***

### queueId

> **queueId**: `string`

Defined in: [src/lib/Queue .ts:12](https://github.com/ayapapa/file-lock-js/blob/cc76be286a8f6849d5f14ca9f9da37d06ac66b42/src/lib/Queue .ts#L12)

The unique identifier for the queue which the request belongs to.

#### Inherited from

`Request.queueId`

***

### task

> **task**: [`QueueTask`](../type-aliases/QueueTask.md)\<`T`\>

Defined in: [src/lib/Queue .ts:15](https://github.com/ayapapa/file-lock-js/blob/cc76be286a8f6849d5f14ca9f9da37d06ac66b42/src/lib/Queue .ts#L15)

The task to be executed.

#### Inherited from

`Request.task`

***

### type?

> `optional` **type?**: [`QueueType`](../type-aliases/QueueType.md)

Defined in: [src/lib/QueueManager.ts:47](https://github.com/ayapapa/file-lock-js/blob/cc76be286a8f6849d5f14ca9f9da37d06ac66b42/src/lib/QueueManager.ts#L47)

Type of the queue. Default is 'regular'
