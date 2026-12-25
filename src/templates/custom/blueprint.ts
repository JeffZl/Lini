import { z } from 'zod'

/**
 * A factory drawn by a visitor. It names machine types from the catalogue and holds only
 * what the builder can change, so links stay short and a strange file can do little harm.
 * Names in it were typed by somebody: always show them as plain text.
 */

/** Pieces in one unit. What can be cut or poured is counted finely. */
export const unitPieces = {
  kilogram: 1000,
  litre: 1000,
  metre: 100,
  roll: 3000,
  sheet: 1,
  beam: 1,
  board: 1,
  piece: 1,
  bottle: 1,
  bag: 1,
  pack: 1,
  carton: 1,
  table: 1,
} as const
export type Unit = keyof typeof unitPieces
export const units = Object.keys(unitPieces) as [Unit, ...Unit[]]

export const limits = {
  machines: 12,
  inputs: 4,
  products: 4,
  nameLength: 40,
  /** Of a file or an unpacked link, in characters. */
  size: 40_000,
  /** The floor, in steps of the grid. */
  columns: 160,
  rows: 120,
  amount: { min: 0.001, max: 1000 },
  perHour: { min: 1, max: 100_000 },
  buffer: { min: 1, max: 1_000_000 },
  /** In percent. */
  rejects: { min: 0, max: 30 },
  stations: { min: 1, max: 50 },
  /** In 100 running hours. */
  failures: { min: 0, max: 50 },
  setupMinutes: { min: 0, max: 240 },
  margin: { min: 0, max: 100_000_000 },
} as const

const within = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max)

/** One line, without control or direction characters that could disturb the text around it. */
const typedName = z
  .string()
  .max(limits.nameLength)
  .regex(/^[^\p{Cc}\p{Cf}\p{Zl}\p{Zp}]*$/u)

const machineId = z.string().regex(/^m[1-9]\d{0,3}$/)

const portion = z.strictObject({ unit: z.enum(units), amount: within(limits.amount) })

const blueprintMachine = z.strictObject({
  id: machineId,
  /** Its place in the catalogue, such as "plastic.extruder" or "general.flow". */
  type: z.string().max(60),
  /** Null keeps the name from the catalogue, which is translated. */
  name: typedName.nullable(),
  x: z.int().min(0).max(limits.columns),
  y: z.int().min(0).max(limits.rows),
  /** This much of each material becomes that much of the next. */
  takes: z.array(portion).min(1).max(limits.inputs),
  makes: portion,
  /** The machine it supplies, and which of that machine's inputs. */
  to: z
    .strictObject({
      machine: machineId,
      input: z
        .int()
        .min(0)
        .max(limits.inputs - 1),
    })
    .nullable(),
  /** Its fastest speed with all stations, in what it makes. */
  perHour: within(limits.perHour),
  /** Room for what it makes. Not used after the last machine. */
  buffer: within(limits.buffer),
  rejects: within(limits.rejects),
  stations: z.int().min(limits.stations.min).max(limits.stations.max),
  failures: within(limits.failures),
  setupMinutes: within(limits.setupMinutes),
})

export const customId = z.string().regex(/^custom[a-z0-9]{8}$/)

export const blueprintSchema = z.strictObject({
  format: z.literal(1),
  id: customId,
  /** Goes up with every change that is saved, so older runs of it are not continued. */
  version: z.int().min(1).max(1_000_000),
  name: typedName,
  products: z
    .array(z.strictObject({ name: typedName, margin: within(limits.margin) }))
    .min(1)
    .max(limits.products),
  machines: z
    .array(blueprintMachine)
    .max(limits.machines)
    .refine((machines) => new Set(machines.map(({ id }) => id)).size === machines.length),
})

export type Blueprint = z.infer<typeof blueprintSchema>
export type BlueprintMachine = Blueprint['machines'][number]
export type Portion = z.infer<typeof portion>

export const isCustom = (factoryId: string) => customId.safeParse(factoryId).success
