[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / createFileLock

# Function: createFileLock()

> **createFileLock**(`config?`): [`FileLockClass`](../interfaces/FileLockClass.md)

Defined in: [src/lib/FileLock.ts:20](https://github.com/ayapapa/file-lock-js/blob/849576dd6ff6dd00be6b1e56455f06496371ad21/src/lib/FileLock.ts#L20)

Create a FileLock class object. 
Objects created by this function do not share their settings with other objects.

## Parameters

### config?

[`FileLockConfig`](../interfaces/FileLockConfig.md)

User configuration, [FileLockConfig](../interfaces/FileLockConfig.md)

## Returns

[`FileLockClass`](../interfaces/FileLockClass.md)

Implementation class of FileLockClass.

## Throws

[LockDirectoryCreationFailed](../classes/LockDirectoryCreationFailed.md) Failed to create the `lock directory`.

## Throws

[LockDirectoryStatFailed](../classes/LockDirectoryStatFailed.md)  Failed to check the status of the `lock directory`.

## Throws

[InvalidConfiguration](../classes/InvalidConfiguration.md) Invalid configuration error.
