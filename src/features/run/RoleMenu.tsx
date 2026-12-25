import { UserRoundIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { mayDo, roles, whoMay, type Permission, type Role } from '@/model/roles'
import { act } from './client'
import { useRun } from './useRun'

/** Visitors try each job here. It is not a login. */
export function RoleMenu() {
  const { t } = useTranslation()
  const { live } = useRun()
  if (!live) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="min-w-11 max-md:px-0" disabled={live.readOnly}>
          <UserRoundIcon aria-hidden />
          <span className="sr-only">{t('role.label')} </span>
          <span className="max-md:sr-only">{t(`role.name.${live.role}`)}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuRadioGroup
          value={live.role}
          onValueChange={(role) => void act({ type: 'setRole', role: role as Role })}
        >
          {roles.map((role) => (
            <DropdownMenuRadioItem key={role} value={role} className="items-start">
              <span>
                <span className="block font-medium">{t(`role.name.${role}`)}</span>
                <span className="text-muted-foreground block">{t(`role.about.${role}`)}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Says who can do something that the current role cannot. */
export function RoleNote({ permission, role }: { permission: Permission; role: Role }) {
  const { t, i18n } = useTranslation()
  if (mayDo(role, permission)) return null
  const names = new Intl.ListFormat(i18n.language, { type: 'disjunction' }).format(
    whoMay(permission).map((other) => t(`role.name.${other}`)),
  )
  return (
    <p className="text-muted-foreground">
      {t(`role.only.${permission}`, { roles: names })} {t('role.switch')}
    </p>
  )
}
