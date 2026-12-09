[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / QueueType

# Type Alias: QueueType

> **QueueType** = `"regular"` \| `"nested"`

Defined in: [src/lib/QueueManager.ts:44](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/QueueManager.ts#L44)

Queue type.
- 'regular': A queue type that accepts standard requests, that means the request for top-level executions.
- 'nested':    A queue type that accepts nested requests, that means the request for nested operation's witthin a top-level executions,
 such as those involving nested locks—within the same execution context.
 Requests added here are executed without consuming additional execution slots. 

Note: In the case of nested locks, the completion of a parent lock operation may depend on the completion of a child (nested) lock operation. 
This can potentially lead to a deadlock-like situation. To address this, the 'nested' type has been provided, 
ensuring that nested lock operations are prioritized for execution.
