[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / QueueRequest

# Interface: QueueRequest\<T\>

Defined in: [src/lib/QueueManager.ts:46](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/QueueManager.ts#L46)

## Extends

- `QueueRequest`\<`T`\>

## Type Parameters

### T

`T`

## Properties

### contextId

> **contextId**: `string`

Defined in: [src/lib/Queue .ts:25](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/Queue .ts#L25)

★★なくても良いかもね！！
Context ID. 
これは、トップレベルの実行単位を識別するものであり、ネストロックの判定に利用されます。例えば、ある処理の中で複数のロックを取得する場合、同じコンテキストIDを使用することで、ネストロックの判定が可能になります。
It is strongly recommended to use a value that is uniquely associated with the lock key. 
If your operational setup involves using the same key but different lock directories, 
this ID should be uniquely associated with the lock file path.

#### Inherited from

`Request.contextId`

***

### id

> **id**: `string`

Defined in: [src/lib/Queue .ts:16](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/Queue .ts#L16)

Request ID. 
★★★以下の説明は要らないかもね。。。もしくは、このIDそのものが要らなそうなんだけれど、、リクエストが確かに自分が発行した者か否かを確認するためにいっぱい的に必要とされるもだと思う
⇒なので、残すか、、でも、説明は要らないね・
It is strongly recommended to use a value that is uniquely associated with the lock key. 
If your operational setup involves using the same key but different lock directories, 
this ID should be uniquely associated with the lock file path.

#### Inherited from

`Request.id`

***

### queueId

> **queueId**: `string`

Defined in: [src/lib/Queue .ts:28](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/Queue .ts#L28)

The unique identifier for the queue which the request belongs to.

#### Inherited from

`Request.queueId`

***

### task

> **task**: [`QueueTask`](../type-aliases/QueueTask.md)\<`T`\>

Defined in: [src/lib/Queue .ts:33](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/Queue .ts#L33)

The task to be executed.

#### Inherited from

`Request.task`

***

### type?

> `optional` **type?**: [`QueueType`](../type-aliases/QueueType.md)

Defined in: [src/lib/QueueManager.ts:48](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/QueueManager.ts#L48)

Type of the queue. Default is 'regular'
