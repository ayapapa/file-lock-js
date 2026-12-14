[![CI](https://github.com/ayapapa/file-lock-js/actions/workflows/ci.yml/badge.svg)](https://github.com/ayapapa/file-lock-js/actions/workflows/ci.yml)
![Coverage](https://raw.githubusercontent.com/ayapapa/file-lock-js/main/badges/coverage-total.svg)
![Branches](https://raw.githubusercontent.com/ayapapa/file-lock-js/main/badges/coverage-branches.svg)
![Functions](https://raw.githubusercontent.com/ayapapa/file-lock-js/main/badges/coverage-functions.svg)
![Lines](https://raw.githubusercontent.com/ayapapa/file-lock-js/main/badges/coverage-lines.svg)
![Statements](https://raw.githubusercontent.com/ayapapa/file-lock-js/main/badges/coverage-statements.svg)

# file-lock-js

## Table of contents
[Overview](#overview) | [Definitions of Terms](#definitions-of-terms) | [Features](#features) | [Installation](#installation) | [API Reference](#api-reference) | [Usage](#usage) | [Configurations](#configurations) | [Options](#options) | [Errors](#errors) | [QueueManager](#queuemanager) | [Stress Test](#stress-test) | [Examples](#examples)

## Overview
A file-based lock manager with per-key request queues, bounded concurrency, reentrant locking, and support for nested lock requests.

It coordinates lock acquisition and retry operations to reduce unnecessary file I/O under high contention.

## How It Works

- Requests for the same key are serialized through a per-key [queue](#queuemanager).
- Top-level lock requests are limited by a global concurrency limit.
- Nested lock requests use a separate per-key execution path and do not acquire
  another top-level concurrency slot.
- If reentrant locking is permitted, reentrant lock requests bypass the queue and are processed immediately.
- File-lock acquisition begins only after the request is allowed to proceed.

## Definitions of Terms
|        Term     |  Explanation  |  See also  |
| --------------- | ------------- | -------------|
| `lock key`        | A key used to apply a lock. When multiple operations use the same key, they are executed sequentially. If the specified `lock key` contains characters that are invalid for a file path, it is converted into a valid file path by replacing those characters with underscores and removing double quotation marks. | `lock file`, `temporary lock file`, `lock sharer` | 
| `lock directory`  | A directory where `lock file`s are stored. | `lock file`, [Configurations](#configurations) |
| `lock file`       | It is associated with the specified `lock key` and stores information related to the lock owner, the actual expiration time, and so forth. <br>For example, if the `lock key` is "key001", a file named "key001.json" is created under the `lock directory` and deleted when the lock is released. <br>As long as this file exists, the key is considered to be locked. | `lock key`, `lock directory` |
| `temporary lock file` | A file created temporarily during the initial write and subsequent updates of the `lock file`. <br>For example, if the `lock key` is "key001", a file named "key001.json.tmp" is created under the `lock directory`.  <br>After this file is created, the `lock file` is updated atomically using `fs.renameSync` (renaming the `temporary lock file` to the `lock file`). | `lock file` |
| `lock sharer` | A file named with the lock invocation ID assigned to each `FileLock.withLock(key, ...)` invocation. For example, if the lock key is "key001" and its invocation ID is "XXXX-XXXX-XXX-XXXX", the file name with "XXXX-XXXX-XXX-XXXX" is created under the lock sharer directory named with "key001.sharer". | `lock sharer directory`, `lock key`, `lock file` |
| `lock sharer directory` | A directory that stores the `lock sharer`s. For example, if the lock key is "key001", the directory name with "key001.sharer" is created in the `lock directory`. <br>And it stores the ID of the invocation acquired lock,  and the IDs of reentrant invocations that are allowed to share the lock. <br>In this library, reentrant locking is implemented by adding IDs to this directory instead of incrementing a lock counter. | `lock sharer`, `lock key`, `lock file` |
| `re-entrant lock` | A lock that allows the same owner to acquire it multiple times without blocking itself. Enable this behavior with `{ allowReentry: true }`. <br>It prevents `self-deadlock` when the same owner acquires the same lock again. <br>It does not prevent `circular deadlocks` between different owners. | `deadlock`, `allowReentry` in [Options](#options) |
| `deadlock` | It is a state where operations cannot proceed because they keep waiting. <br>A `self-deadlock` is caused by reacquiring the same lock, while `circular deadlock` is caused by different owners waiting on each other.<br>Due to the timeout setting, it will not wait indefinitely; however, this results in a lock acquisition error. | `re-entrant lock`, `timeourMs` or `timeoutSec` in [Options](#options) |
| `queue manager` | A queuing mechanism for lock requests. This library defines a default queue management object as a global object; however, you can also specify a custom queue management object. | `queueManager` in [Configurations](#configurations), [QueueManager](#queuemanager), class [QueueManager](https://github.com/ayapapa/file-lock-js/blob/main/docs/classes/QueueManager.md) |

### `lock directory` structure 
```
`lock directory`
  ├── `lock key`.json                                     # `lock file`
  ├── `lock key`.json.tmp                                 # `temporary lock file`
  └── `lock key`.sharer                                   # `lock sharer directory`
        ├── `(ID of the initial lock-owning invocation)`  # `lock sharer`
        ├── `(ID of allowed to share the first lock)`     # `lock sharer`
        ├── `(ID of allowed to share the second lock)`    # `lock sharer`
        :
        :
```

### Case Sensitivity on Windows

The `lock file` name is derived from the specified `key`. On Windows, file names are case-insensitive by default. Therefore, keys that differ only in letter casing (e.g., `"MyLock"` and `"mylock"`) may resolve to the same `lock file`.

**Important:** When using FileLock on Windows, ensure that keys differing only in letter casing are not used to represent separate locks.

## Features
* **`Key`-based locking system.** <br>
  Internally, it creates a `lock file`, that is a file associated with the specified `lock key`,  within `lock directory`, that is a directory defined in the  [configrations](#configurations); once the `callback` associated with that `lock key` completes execution, the file is deleted. If a request is made for a lock using the same `lock key` while that file still exists—indicating the lock is active—the system waits for the lock to be released (i.e., for the file to be deleted) before proceeding with the operation.
* **Features a simple and safe user interface.** <br>
  Users simply call it like this:
  ```js
  const ret = await FileLock.withLock('lock key', () => {
    'process to run while locked';
    return result;
  }, options);
  // ret === result
  ```
  This eliminates the risk of forgetting to release the lock—a design choice that prioritizes user convenience.
* **Prevents self-deadlocks within the same process.**<br>
  It uses `AsyncLocalStorage` to detect re-entrant locks on the same key. Consequently, the default configuration (`{allowReentry: false}`) triggers an error upon deadlock detection.<br>
  Naturally, re-entrant locking can be enabled via options (`{allowReentry: true}`). In this mode, the operation proceeds without acquiring a new lock for the re-entrant call; however, the user is responsible for ensuring there is no interference with the ongoing operation protected by the initial lock.
* **Stricter lock validity check** <br>
  By storing information about the expiration dates of locks and heartbeats in the `lock file` itself, it is possible to verify the lock's validity based on the parameters defined when the lock was acquired.
* **Supports caching of created lock instances to reduce both temporal and spatial overhead.**<br>
  The lock instance is managed by associating it with the `lock key`.
  Additionally, users can specify a maximum number of cache entries, allowing for a balanced trade-off regarding memory usage.
* **Supports queue management for lock requests to suppress file I/O that would otherwise occur while waiting to acquire a lock.**<br>
  In scenarios with high levels of lock contention on the same key, performance can be improved by utilizing the queue management feature. Conversely, in cases where no such key contention exists, one may choose not to use the queue management feature.
  Another perspective is to use it as a means to limit the number of concurrent file I/O operations and asynchronous tasks occurring within the same process.
* **Callback functions is able to have a parameter to monitor the locking status**, like this:
  ```js
  const ret = await FileLock.withLock('lock key', (monitor) => {
    let completed = false;
    while(completed === false) {
      if (monitor.cancelled) return 'The operation is cancelled.'
      const result = (some processing);
      if (`result means completed.`) completed = true;
    };
    return 'The operation is completed.';
  }, options);
  console.log(ret); // "The operation is completed."
  ```
  Note1: It is not mandatory to interrupt the process when monitor.cancelled is true.<br>
  Note2: The `monitor` object passed to the top-level lock operation (callback) is also shared during any subsequent nested lock operations. 
  For example, in the following scenario, Lock A1 is a top-level lock execution, Lock A2 is a nested lock within Lock A1, and Lock A3 is a nested lock within Lock A2. 
    Furthermore, the same `monitor` is passed to all of these lock callbacks:
    ```
    Process A
       └─ Lock A1
           └─ Lock A2
               └─ Lock A3
    ```

## Installation
```bash
npm install @ayapapa-npm/file-lock-js
```

## API Reference
[API document](https://github.com/ayapapa/file-lock-js/blob/main/docs/api.md)

## Usage
```js
// Specify `lock directory`.
// If not specified, `${process.cwd()}/.lock` is used as the `lock directory`. 
// see also `Note` below.
FileLock.setConfig({ 
  lockDirectory: "Specify the directory path where the file containing lock information is stored.",
});

const ret = await FileLock.withLock(
  "Specify the lock key.", 
  () => { // Callback function to execute while locked
    "Describes the operations to be performed while the lock is held.";
    return "Specify the results if any.";
  }, {
    // Specify options if any.
  }
);
console.log(ret); // "Specify the results if any."
```

**Note: `FileLock` is a global object shared within a process. Consequently, its configuration is shared across all modules, including external ones.
If you require a dedicated object, please use one created via `createFileLock()`.** For example:
```js
const MyLock = createFileLock({
  lockDirectory: "Specify the directory path where the file containing lock information is stored.",
});

const ret = await MyLock.withLock(
...and so on
```


## Configurations
| Name | Type | Default and Min | Description |
|---|---|---:|---|
| `cache` | `boolean` | `true` N/A | Enables caching of `FileLock` instances by key. |
| `cacheTtlMs` | `number` | `10000` `10000` | Cache expiration time in milliseconds. Values below `10000` use `10000`. |
| `defaultOptions` | `FileLockOptions` | `default options`[^defaultOptions] N/A | Global default options used by `withLock()`. Applied when options are not explicitly specified in `withLock()`. |
| `maxCacheEntries` | `number` | `100` `1` | Maximum number of cached instances. This value is valid only when `cache` is `true`. Values below `1` are treated as `1`. |
| `lockDirectory` | `string` | `<current directory>/.lock` N/A | Directory used to store lock information. If the directory does not exist and cannot be created, an error is thrown. |
| `logger` | `LogProvider` | `console` N/A | External logger instance. Must provide `log`, `trace`, `debug`, `info`, `warn`, and `error`. `fatal` is optional. |
| `queueManager` | `QueueManager` \| `undefined` | `defaultQueueManager[^defaultQueueManager]` N/A  | Lock request queue manager. |

[^defaultOptions]: You can obtain it using FileLock.defaultOptions.
[^defaultQueueManager]: Created by default [configuration](#configurationqueuemgrconfig).

## Options
| Name | Type | Default and Min | Description |
|---|---|---:|---|
| `allowReentry` | `boolean` | `false` N/A | Allows re-entering the same lock key within the same process. Use with care.[^allowReentry] |
| `heartbeatIntervalMs` | `number` | `1000` `1000` | Heartbeat update interval in milliseconds while the lock is held. Cannot be used with `heartbeatIntervalSec`. Values below `1000` are treated as `1000`. |
| `heartbeatIntervalSec` | `number` | Same as `heartbeatIntervalMs` | Heartbeat update interval in seconds while the lock is held. Cannot be used with `heartbeatIntervalMs`. Internally converted to `heartbeatIntervalMs`. |
| `heartbeatRetryIntervalMs` | `number` | `100` `100` | Retry interval in milliseconds for failed heartbeat updates. Cannot be used with `heartbeatRetryIntervalSec`. Values below `100` are treated as `100`. |
| `heartbeatRetryIntervalSec` | `number` | Same as `heartbeatRetryIntervalMs` | Retry interval in seconds for failed heartbeat updates. Cannot be used with `heartbeatRetryIntervalMs`. Internally converted to `heartbeatRetryIntervalMs`. |
| `heartbeatTtlMs` | `number` | `5000` `5000` | Heartbeat validity period in milliseconds. If the last update is within this period, the process is considered alive. Cannot be used with `heartbeatTtlSec`. Values below `5000` are treated as `5000`. |
| `heartbeatTtlSec` | `number` | Same as `heartbeatTtlMs` | Heartbeat validity period in seconds. Cannot be used with `heartbeatTtlMs`. Internally converted to `heartbeatTtlMs`. |
| `invalidTtlSec` | `number` | Same as `invalidTtlMs` | Expiration period in seconds for invalid lock files and related items. Cannot be used with `invalidTtlMs`. Internally converted to `invalidTtlMs`. |
| `invalidTtlMs` | `number` | `Unspecified` `heartbeatTtlMs` | Expiration period in milliseconds for invalid lock files and related items. If not specified, forced deletion is disabled. Cannot be used with `invalidTtlSec`. Values below `heartbeatTtlMs` are treated as `heartbeatTtlMs`.[^invalidLockFile] |
| `pollIntervalMs` | `number` | `100` `100` | Polling interval in milliseconds while waiting for the lock. Cannot be used with `pollIntervalSec`. `0` also falls back to the default value. Values below `100` are treated as `100`. |
| `pollIntervalSec` | `number` | Same as `pollIntervalMs` | Polling interval in seconds while waiting for the lock. Cannot be used with `pollIntervalMs`. Internally converted to `pollIntervalMs`. |
| `retriesOnIoErr` | `number` | `1` `0` | Number of retries for lock file operations after I/O errors. Values below `0` are treated as `0`. |
| `retryIoIntervalMs` | `number` | `100` `100` | Retry interval in milliseconds after I/O errors. Cannot be used with `retryIoIntervalSec`. Values below `100` are treated as `100`. |
| `retryIoIntervalSec` | `number` | Same as `retryIntervalMs` | Retry interval in seconds after I/O errors. Cannot be used with `retryIoIntervalMs`. Internally converted to `retryIoIntervalMs`. |
| `timeoutMs` | `number` | `5000` `0` | Maximum amount of time, in milliseconds, to wait for the lock to be acquired. Cannot be used with `timeoutSec`. `0` means no waiting. Values below `0` are treated as `0`. |
| `timeoutSec` | `number` | Same as `timeoutMs` | Maximum amount of time, in seconds, to wait for the lock to be acquired. Cannot be used with `timeoutMs`. Internally converted to `timeoutMs`. |
| `ttlMs` | `number` | `5000` `1000` | Lock time to live in milliseconds. If execution exceeds this period, `TTLExceeded` is thrown. Cannot be used with `ttlSec`. Values below `1000` are treated as `1000`. |
| `ttlSec` | `number` | Same as `ttlMs` | Lock time to live in seconds. Cannot be used with `ttlMs`. Internally converted to `ttlMs`. |

[^allowReentry]:
    Controls behavior when the current process attempts to acquire a lock using a key that it already holds. <br>
    The default is `false`. In that case, re-entrant locking is prohibited, and a `DeadlockDetected` error is thrown immediately when such a case is detected. <br>
    If set to `true`, the same process can call `withLock()` again with the same key. In that case, the lock is not acquired again at the file level. Instead, an internal counter is incremented. <br>
    This is useful for recursive calls or wrapper functions that may re-enter the same locked section. <br>
    However, enabling this option can allow operations protected by the same key to overlap logically within the same process. If those operations read from or write to the same shared resource, such as memory, files, or caches, the resulting state may become inconsistent. <br>
    Use this option only when re-entry is known to be safe, such as for read-only processing or idempotent operations.

[^invalidLockFile]: The automatic deletion of invalid lock files—triggered by specifying `invalidTtlMs` or `invalidTtlSec`—does not guarantee that there is no active lock owner. It is the user's responsibility to specify appropriate values ​​when configuring these settings. Please determine the values ​​for `invalidTtlMs` or `invalidTtlSec` by taking into account `ttlMs` and `heartbeatTtlMs` as primary reference points (including any adjustments to those values ​​themselves) and considering your specific operating environment.

## Errors

| Class name | Overview  | Message | Other key properties | How to handle the situation, etc.|
| --------------- | ------------ | ----------------- | ---------------- | ------------- |
| LockAcquisitionTimeout | Lock acquisition timeout | The `lock file` already exists. | { code: 'AcquisitionTimeout', key: '(`lock key`)', reason: 'LockInProgress', timeoutMs: '(`Options.timeoutMs`)' }  | Since the locking operation for the same `lock key` has not completed, it is recommended to adjust `timeoutMs` in [Options](#options). |
| LockAcquisitionTimeout | Lock acquisition timeout | The `lock file` already exists and may still be updating. | { code: 'AcquisitionTimeout', key: '(`lock key`)', reason: 'Updating', timeoutMs: '(`Options.timeoutMs`)' }  | Since the locking operation for the same `lock key` has not completed, it is recommended to adjust the `timeoutMs` in [Options](#options). If this error persists, use `invalidTtlMs` in [Options](#options) or manually delete the `lock file`. [^handleWithCare2] |
| LockAcquisitionTimeout | Lock acquisition timeout | The `lock file` already exists and may still be initializing. | { code: 'AcquisitionTimeout', key: '(`lock key`)', reason: 'Initializing', timeoutMs: '(`Options.timeoutMs`)' }  | Since the locking operation for the same `lock key` has not completed, it is recommended to adjust the `timeoutMs` in [Options](#options). If this error persists, use `invalidTtlMs` in [Options](#options) or manually delete the `lock file`. [^handleWithCare2] |
| LockAcquisitionTimeout | Lock acquisition timeout | The `lock file` already exists, but its metadata is invalid. | { code: 'AcquisitionTimeout', key: '(`lock key`)', reason: 'InvalidMetadata', timeoutMs: '(`Options.timeoutMs`)' }  | If this error persists, use `invalidTtlMs` in [Options](#options) or manually delete the `lock file`. [^handleWithCare2] |
| LockAcquisitionTimeout | Lock acquisition timeout | The `lock file` already exists, but its validity could not be determined due to an I/O error. | { code: 'AcquisitionTimeout', key: '(`lock key`)', reason: 'MetadataReadError', timeoutMs: '(`Options.timeoutMs`)' }  | If this error persists, use `invalidTtlMs` in [Options](#options) or manually delete the `lock file`. [^handleWithCare2] |
| LockAcquisitionTimeout | Lock acquisition timeout in queue | Timeout occurred while waiting in the queue for the completion of other requests with the same key. | { code: 'AcquisitionTimeout', key: '(`lock key`)', reason: 'LockInProgress', timeoutMs: '(`Options.timeoutMs`)' }  | Since the locking operation for the same `lock key` has not completed, it is recommended to adjust the `timeoutMs` in [Options](#options). |
| LockAcquisitionTimeout | Lock acquisition timeout in queue | Timeout occurred while waiting in the queue for the completion of other requests. | { code: 'AcquisitionTimeout', key: '(`lock key`)', reason: 'QueueTimeout', timeoutMs: '(`Options.timeoutMs`)' }  | It is recommended to adjust `maxConcurrency` in [QueueManager](#queuemanager)'s configuration, or `timeoutMs` in [Options](#options).  |
| DeadlockDetected | Detected a `self-deadlock` | A deadlock was detected. | { code: 'Deadlock', key: '(`lock key`)' } | Resolve the deadlock by using `allowReentry` in [Options](#options) ([^allowReentry]) or by modifying the logic. |
| InvalidConfiguration | Found invalid configuration | The value of the specified configuration contains values of invalid types. | { code: 'InvalidError', name(s): '(property name or names)' } | Modification it to valid value. |
| InvalidOptions | Found invalid option | The value of the specified options contains values of invalid types.. | { code: 'InvalidError', name(s): '(property name or names)' } | Modification it to valid value. |
| LockDirectoryCreationFailed | `lock directory` creation error. | Failed to create the `lock directory`.  | { code: 'LockDirectoryCreateError', path: '(`lock directory` path)' } | Verification of the validity of the specified path. |
| LockDirectoryStatFailed | `lock directory`'s status check error. | Failed to check the status of the `lock directory`. | { code: 'LockDirectoryStatError', path: '(`lock directory` path)' } | Checking the permissions, type, etc., of a specified path. |
| TTLExceeded | Lock processing time limit exceeded | The maximum processing time('ttlMs' milliseconds) while locked has been exceeded. | { code: 'TtlExceeded', key: '(`lock key`)', ttlMs: '(`Options.ttlMs`)' } | Adjust `ttlMs` in [Options](#options). |
| LockCompromised | Corruption of lock file contents | The lock was compromised during the locking process. | { code: 'LockCompromised', key: '(`lock key`)' } | Check for and delete the lock file (specified by `path`). Before deletion, ensure that no process is holding the file.[^handleWithCare1]
| LockRequestsExceeded | An error that occurs when the maximum number of concurrent lock requests is exceeded. | The number of lock requests exceeds the allowable limit. | { code: 'MaxRequestsExceeded', key: '(`lock key`)', maxRequests: '(`maxRequests`)' } | `maxRequests` is [QueueManager](#queuemanager)'s configuration. |
| ReleaseFailed | Failure to release the lock or decrement the lock counter | Processing is interrupted because the lock release or lock counter decrement failed. | { code: 'ReleaseFailed', key: '(`lock key`)' } | See this[^ReleaseFailed]. |

[^handleWithCare1]: Although FileLock is designed to maintain a consistent `lock file` during normal operation, it cannot prevent other processes that do not use FileLock from accessing the lock file. If the execution of such processes is anticipated, it is recommended to avoid conflicts by changing the `lock directory`.(see also [Configurations](#configurations))

[^handleWithCare2]: Events such as the forced termination of a process may leave behind corrupted lock files. In such cases, after verifying that no other locking operations are in progress, please delete files and directories such as `lock file`, `temporary lock file`, and `lock sharers`.

[^ReleaseFailed]: Possible causes include intentional modification of the lock file by another process, file system corruption, or insufficient disk space. In the former case, take the same action as for `LockFileBroken`. In the latter case, check the system status. Additionally, manually delete the `path` and `sharer` entries associated with the error after confirming that no owning process exists for them.[^handleWithCare1] Alternatively, you may simply wait for them to be automatically deleted once specific time intervals (such as `ttlMs`, `heartbeatTtlMs`, or `invalidTtlMs`) have elapsed.

## QueueManager

[`QueueManager`](https://github.com/ayapapa/file-lock-js/blob/main/docs/classes/QueueManager.md) manages keyed lock-request queues and routes requests through
the appropriate execution path.

It provides two types of per-key request queues:

- Regular lock-request queues for ordinary lock requests.
- Nested-lock request queues for requests made during nested lock operations.

Both queue types serialize requests for the same lock key, while requests for
different keys may proceed independently.

Regular lock requests are forwarded to a concurrency-limited execution queue.
Nested lock requests bypass that queue and use a dedicated nested-lock
execution path. This prevents nested requests from waiting for a concurrency
slot already occupied by their parent operation.

| Queue | Common role  | Execution path | 
| ------| ------------ | -------------- |
| Regular lock-request queue | Per-key serialization	| Concurrency-limited execution queue |
| Nested-lock request queue	| Per-key serialization	| Dedicated nested-lock execution path |

### Configuration(QueueMgrConfig)
| Name | Type | Default and Min | Description |
|---|---|---:|---|
| `maxConcurrency` | `number` | `5` `1` | The maximum number of concurrent top-level executions of independent lock requests. |
| `maxRequests` | `number` | `500` `1` | The maximum number of all requests, including those currently being processed. |


### Performance Considerations

- **Concurrent lock requests for the same key:** Enabling the queue can improve performance by serializing competing lock requests and reducing unnecessary file system I/O.

- **Concurrent lock requests for different keys:** If your application frequently acquires locks on multiple keys concurrently, consider adjusting the queue's maximum concurrency to find the best balance between throughput and resource usage.

## Stress test
Test results confirmed that when 100 processes were executed simultaneously—whether using the same key across all processes or unique keys for each—the operations either completed successfully or terminated with the expected errors, leaving no `lock file` or other intermediate files behind. However, this does not guarantee identical behavior in all environments. The environment used for the stress test is as follows:


### Stress test execution environment: 

#### Operating system
```
Edition	Windows 11 Home
Version	25H2
Installation date	2024/12/16
OS build	26200.9457
Experience	Windows Feature Experience Pack 1000.26100.360.0
```

#### Device Information

```
Processor	Intel(R) Core(TM) i5-8500 CPU @ 3.00GHz (3.00 GHz)
Installed RAM	16.0 GB
Graphics Card	NVIDIA GeForce GTX 1080 (8 GB)
Storage	Used space 1.15 TB / 2.34 TB
System Type	64-bit operating system, x64-based processor
```
