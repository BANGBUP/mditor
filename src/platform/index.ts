import { platform } from '#platform-impl'

export { platform }
export const api = platform.api
export const events = platform.events
export const shell = platform.shell
export const capabilities = platform.capabilities
export const launchFile = (): string | null => platform.launchFile()
