[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / FileLockClass

# Interface: FileLockClass

Defined in: [src/lib/FileLockImpl.ts:24](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L24)

Interface of FileLock.

## Accessors

### defaultConfig

#### Get Signature

> **get** **defaultConfig**(): [`FileLockConfig`](FileLockConfig.md)

Defined in: [src/lib/FileLockImpl.ts:28](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L28)

Get default configurations.

##### Returns

[`FileLockConfig`](FileLockConfig.md)

***

### defaultOptions

#### Get Signature

> **get** **defaultOptions**(): [`FileLockOptions`](FileLockOptions.md)

Defined in: [src/lib/FileLockImpl.ts:30](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L30)

Get default options.

##### Returns

[`FileLockOptions`](FileLockOptions.md)

***

### defaultQueueManager

#### Get Signature

> **get** **defaultQueueManager**(): `Readonly`\<[`QueueManager`](../classes/QueueManager.md)\>

Defined in: [src/lib/FileLockImpl.ts:32](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L32)

get default QueueManager.

##### Returns

`Readonly`\<[`QueueManager`](../classes/QueueManager.md)\>

***

### historyInfo

#### Get Signature

> **get** **historyInfo**(): `Readonly`\<[`FileLockHistoryInfo`](FileLockHistoryInfo.md)\>

Defined in: [src/lib/FileLockImpl.ts:34](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L34)

Get the history informations.

##### Returns

`Readonly`\<[`FileLockHistoryInfo`](FileLockHistoryInfo.md)\>

***

### lockDir

#### Get Signature

> **get** **lockDir**(): `string`

Defined in: [src/lib/FileLockImpl.ts:36](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L36)

Get `lock directory`

##### Returns

`string`

***

### numberOfQueues

#### Get Signature

> **get** **numberOfQueues**(): `number`

Defined in: [src/lib/FileLockImpl.ts:42](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L42)

get number of queues.
The initial value matches `maxConcurrency`. 
If any `extra queue`s are created, their count is also included.

##### Returns

`number`

## Methods

### getConfig()

> **getConfig**(): `Readonly`\<[`FileLockConfig`](FileLockConfig.md)\>

Defined in: [src/lib/FileLockImpl.ts:26](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L26)

Get current configurations.

#### Returns

`Readonly`\<[`FileLockConfig`](FileLockConfig.md)\>

***

### resetConfig()

> **resetConfig**(): `void`

Defined in: [src/lib/FileLockImpl.ts:44](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L44)

Resets the current settings to their default values.

#### Returns

`void`

***

### setConfig()

> **setConfig**(`config`): `void`

Defined in: [src/lib/FileLockImpl.ts:48](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L48)

Set configurations. Overwrite part of the current settings.
At the same time, the cache is cleared.

#### Parameters

##### config

[`FileLockConfig`](FileLockConfig.md)

#### Returns

`void`

***

### withLock()

> **withLock**\<`T`\>(`key`, `onLockFn`, `options?`): `Promise`\<`T`\>

Defined in: [src/lib/FileLockImpl.ts:68](https://github.com/ayapapa/file-lock-js/blob/ba88f6b98fa81f254e3cd1b89aa931b113bffbf6/src/lib/FileLockImpl.ts#L68)

Acquires a lock for the specified key, executes the function `onLockFn` under exclusive control, 
and returns a Promise that resolves with the return value of `onLockFn` after the lock is released.

#### Type Parameters

##### T

`T`

#### Parameters

##### key

`string`

Lock key.
If the specified key contains characters that are invalid for a file path, 
it is converted into a valid file path by replacing those characters with underscores 
and removing double quotation marks.

##### onLockFn

[`CallbackOnLock`](../type-aliases/CallbackOnLock.md)\<`T`\>

Callback function to execute while the lock is held.
                 Both synchronous and asynchronous functions can be specified.

##### options?

[`FileLockOptions`](FileLockOptions.md)

Lock options.

#### Returns

`Promise`\<`T`\>

A Promise that resolves with the return value of onLockFn.

#### Throws

[InvalidOptions](../classes/InvalidOptions.md) Invalid options.

#### Throws

[AlreadyLocked](../classes/AlreadyLocked.md)  Failed to acquire the lock within the specified time. See [FileLockOptions](FileLockOptions.md)'s `timeoutMs`.

#### Throws

[TTLExceeded](../classes/TTLExceeded.md)  Failed to release the lock within the specified time. See [FileLockOptions](FileLockOptions.md)'s`ttlMs`.

#### Throws

[DeadlockDetected](../classes/DeadlockDetected.md) A deadlock has been detected. See [FileLockOptions](FileLockOptions.md)'s `allowReentry`.

#### Throws

[LockDirectoryCreationFailed](../classes/LockDirectoryCreationFailed.md) Failed to create the `lock directory`.

#### Throws

[LockCompromised](../classes/LockCompromised.md) The lock was compromised during the locking process.
