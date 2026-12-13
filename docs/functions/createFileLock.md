[**@ayapapa-npm/file-lock-js**](../api.md)

***

[@ayapapa-npm/file-lock-js](../api.md) / createFileLock

# Function: createFileLock()

> **createFileLock**(`config?`): [`FileLockClass`](../interfaces/FileLockClass.md)

Defined in: [src/lib/FileLock.ts:22](https://github.com/ayapapa/file-lock-js/blob/81900db0ab8fc276345e10ea6888f2d4c94cf229/src/lib/FileLock.ts#L22)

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
