/** Roles show how each job uses the system. They are not security. */
export const roles = ['operator', 'technician', 'manager'] as const
export type Role = (typeof roles)[number]

/** Who may do what. The worker and the pages both ask this table. */
const permissions = {
  /** Start and stop machines. */
  operate: ['operator', 'technician'],
  /** Repairs and preventive work. */
  repair: ['technician'],
  /** Take bad products out by hand and say what is wrong with them. */
  inspect: ['operator', 'technician'],
  /** Say why a machine stopped. */
  explain: ['operator', 'technician'],
  acknowledge: ['operator', 'technician', 'manager'],
  /** Create, move and cancel orders, and set the shift target. */
  plan: ['manager'],
} as const satisfies Record<string, readonly Role[]>

export type Permission = keyof typeof permissions

export const whoMay = (permission: Permission): readonly Role[] => permissions[permission]
export const mayDo = (role: Role, permission: Permission) => whoMay(permission).includes(role)
