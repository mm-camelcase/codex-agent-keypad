// Options for tests that use macOS sandbox-exec, directly or through the code
// under test. Such a test runs on macOS and is skipped everywhere else.
export const needsMacOS = { skip: process.platform !== 'darwin' && 'needs macOS sandbox-exec' };
