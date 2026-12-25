/** A machine is always in exactly one of these. */
export const machineStates = ['running', 'starved', 'blocked', 'down', 'setup', 'idle'] as const
export type MachineState = (typeof machineStates)[number]
