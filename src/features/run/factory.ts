import { useMemo } from 'react'
import type { FloorBuffer, FloorMachine } from '@/components/floor/FloorMap'
import type { RibbonMachine, StopChain } from '@/components/ribbon/ribbon'
import { useTranslation } from 'react-i18next'
import { outputOf, type MachineTemplate, type Template } from '@/templates'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import type { History, Snapshot } from '@/worker/messages'

/** Turns what the worker sends, in pieces and ids, into what people read. */
export function useFactoryText(template: Template) {
  const { t } = useTranslation()
  const message = useMessage()
  const format = useFormat()

  return useMemo(() => {
    const machineName = (machineId: string) =>
      message(template.machines.find(({ id }) => id === machineId)?.name ?? '')

    const rate = ({ speed }: MachineTemplate, piecesPerMinute: number) => {
      const amount = (piecesPerMinute / speed.pieces) * (speed.per === 'hour' ? 60 : 1)
      return `${format.number(amount)} ${message(speed.unit)}`
    }

    const reading = (machine: MachineTemplate, index: number, value: number) => {
      const sensor = machine.readings[index]
      return sensor ? `${format.number(value, sensor.digits)} ${message(sensor.unit)}` : ''
    }

    const sensorOf = (machineId: string, readingId: string) => {
      const machine = template.machines.find(({ id }) => id === machineId)
      const index = machine?.readings.findIndex(({ id }) => id === readingId) ?? -1
      return { machine, index, sensor: machine?.readings[index] }
    }

    const finishedUnit = message(outputOf(template, template.machines.length - 1)?.unit ?? '')
    /** Fault names double as reasons. Ids are unique within a factory. */
    const reasonKeys = new Map([
      ['productChange', 'reason.productChange'],
      ['maintenance', 'reason.maintenance'],
      ...template.reasons.map(({ id, name }) => [id, name] as const),
      ...template.machines.flatMap(({ faults }) =>
        faults.map(({ id, name }) => [id, name] as const),
      ),
    ])
    const productName = (productId: string | null) =>
      message(template.products.find(({ id }) => id === productId)?.name ?? 'order.noProduct')

    const supplies = template.machines.map(({ makes }) => {
      const to = template.machines.findIndex(({ takes }) =>
        takes.some(({ material }) => material === makes.material),
      )
      return to < 0 ? null : to
    })

    return {
      name: message(template.name),
      productName,
      finishedUnit,
      /** An amount of finished products, with its unit. */
      finished: (units: number) => `${format.number(units)} ${finishedUnit}`,
      readingName: (machineId: string, readingId: string) =>
        message(sensorOf(machineId, readingId).sensor?.name ?? ''),
      readingValue: (machineId: string, readingId: string, value: number) => {
        const { machine, index } = sensorOf(machineId, readingId)
        return machine ? reading(machine, index, value) : ''
      },
      reasonName: (reasonId: string) => message(reasonKeys.get(reasonId) ?? 'reason.other'),
      /** The machine's own faults first, then what can happen anywhere. */
      reasonsFor: (machineId: string | null) => [
        ...(template.machines.find(({ id }) => id === machineId)?.faults ?? []).map(({ id }) => id),
        ...template.reasons.map(({ id }) => id),
      ],
      defectName: (machineId: string, defectId: string) =>
        message(
          template.machines
            .find(({ id }) => id === machineId)
            ?.defects.find(({ id }) => id === defectId)?.name ?? '',
        ),
      machineIds: template.machines.map(({ id }) => id),
      machineName,
      rate,
      reading,

      faultName: (machineId: string, faultId: string) =>
        message(
          template.machines
            .find(({ id }) => id === machineId)
            ?.faults.find(({ id }) => id === faultId)?.name ?? '',
        ),

      /** An amount of what a machine makes, in the unit people count it in. */
      output: (machineIndex: number, pieces: number) => {
        const material = outputOf(template, machineIndex)
        return {
          amount: format.number(material ? pieces / material.pieces : 0),
          unit: material ? message(material.unit) : '',
        }
      },

      /** Pieces that a machine made, such as "3 rolls". */
      pieces: (machineId: string, pieces: number) => {
        const index = template.machines.findIndex(({ id }) => id === machineId)
        const material = outputOf(template, index)
        const amount = pieces / (material?.pieces ?? 1)
        const digits = Number.isInteger(amount) ? 0 : 1
        return `${format.number(amount, digits)} ${message(material?.unit ?? '')}`
      },

      /** States follow the live news, numbers the steady news. */
      floorMachines: (live: Snapshot, steady: Snapshot): FloorMachine[] =>
        template.machines.map((machine, index) => {
          const state = live.machines[index]?.state ?? 'idle'
          const speed = state === 'running' ? (steady.machines[index]?.speed ?? 0) : 0
          const value = steady.machines[index]?.readings[0]
          const sensor = machine.readings[0]
          const stations = machine.stations ?? 1
          const out = live.machines[index]?.stationsOut ?? 0
          return {
            id: machine.id,
            name: message(machine.name),
            state,
            rate: rate(machine, speed),
            supplies: supplies[index] ?? null,
            ...(out > 0 && { stations: `${stations - out}/${stations}` }),
            ...(sensor &&
              value !== undefined && {
                reading: { label: message(sensor.name), value: reading(machine, 0, value) },
              }),
          }
        }),

      floorBuffers: (live: Snapshot): FloorBuffer[] =>
        template.buffers.map((buffer, index) => {
          const material = outputOf(template, index)
          return {
            id: buffer.material,
            name: material ? message(material.name).toLocaleLowerCase() : '',
            unit: material ? message(material.unit) : '',
            level: (live.buffers[index] ?? 0) / (material?.pieces ?? 1),
            capacity: buffer.capacity,
          }
        }),

      ribbon: (history: Pick<History, 'machines'>): RibbonMachine[] =>
        history.machines.map(({ machineId, segments }) => ({
          id: machineId,
          name: machineName(machineId),
          supplies: supplies[template.machines.findIndex(({ id }) => id === machineId)] ?? null,
          segments: segments.map((segment) => ({ ...segment, end: segment.end ?? Infinity })),
        })),

      /** Newest first. */
      chains: (history: History): StopChain[] =>
        history.chains
          .map(({ id, causeId }) => {
            const cause = history.machines
              .flatMap(({ segments }) => segments)
              .find((segment) => segment.id === causeId)
            const reason = !cause
              ? t('ribbon.wholeLine')
              : cause.changeover
                ? t('ribbon.change', { product: productName(cause.product) })
                : cause.service
                  ? t('ribbon.service')
                  : t(`state.name.${cause.state}`)
            return { id, causeId, reason }
          })
          .reverse(),
    }
  }, [template, t, message, format])
}

export type FactoryText = ReturnType<typeof useFactoryText>
