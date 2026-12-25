import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint()

async function rulesBroken(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath })
  return result?.messages.map((message) => message.ruleId ?? message.message) ?? []
}

describe('project lint rules', { timeout: 30_000 }, () => {
  it.each([
    ['src/monitoring/x.ts', "export * from '@/engine/state'"],
    ['src/monitoring/x.ts', "export * from '../engine/state'"],
    ['src/monitoring/deep/x.ts', "export * from '../../engine'"],
    ['src/engine/x.ts', "export * from '@/monitoring/oee'"],
    ['src/features/floor/x.tsx', "export * from '@/engine/step'"],
    ['src/features/floor/x.tsx', "export * from '@/monitoring/oee'"],
    ['src/model/x.ts', "export * from '@/engine/state'"],
  ])('%s may not contain: %s', async (file, code) => {
    expect(await rulesBroken(file, code)).toContain('no-restricted-imports')
  })

  it.each([
    ['src/monitoring/x.ts', "export const load = () => import('@/engine/state')"],
    ['src/monitoring/x.ts', "export const load = () => import('../engine/state')"],
    ['src/engine/x.ts', 'export const now = () => Date.now()'],
    ['src/engine/x.ts', 'export const now = () => new Date()'],
    ['src/engine/x.ts', 'export const chance = () => Math.random()'],
    ['src/monitoring/x.ts', 'export const now = () => Date.now()'],
    ['src/features/x.tsx', 'export const X = () => <button aria-label="Close" />'],
    ['src/features/x.tsx', 'export const X = () => <p>Hello there</p>'],
    ['src/features/x.tsx', "export const X = () => <p>{'Hello'}</p>"],
    ['src/components/ui/x.tsx', 'export const X = () => <p>中文</p>'],
    [
      'src/components/x.tsx',
      "export const X = (p: { on: boolean }) => <p>{p.on ? 'On' : 'Off'}</p>",
    ],
    ['src/components/x.tsx', 'export const X = (p: { n: number }) => <p>{`${p.n} rolls`}</p>'],
  ])('%s may not contain: %s', async (file, code) => {
    expect(await rulesBroken(file, code)).toContain('no-restricted-syntax')
  })

  it('engine may not touch the browser', async () => {
    const broken = await rulesBroken(
      'src/engine/x.ts',
      "export const x = () => localStorage.getItem('a')",
    )
    expect(broken).toContain('no-restricted-globals')
  })

  it.each([
    ['src/monitoring/x.ts', "export * from '@/model/state'"],
    ['src/engine/x.ts', "export * from './step'"],
    ['src/engine/x.ts', 'export const day = (time: number) => new Date(time).getUTCDay()'],
    ['src/features/x.tsx', "export * from '@/components/floor/FloorMap'"],
  ])('%s may contain: %s', async (file, code) => {
    expect(await rulesBroken(file, code)).toEqual([])
  })
})
