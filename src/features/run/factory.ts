import { useMemo } from 'react'
import type { FloorBuffer, FloorMachine } from '@/components/floor/FloorMap'
import type { RibbonMachine, StopChain } from '@/components/ribbon/ribbon'
import { useTranslation } from 'react-i18next'
import type { MachineTemplate, Template } from '@/templates'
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

    return {
      name: message(template.name),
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
        const material = template.materials[machineIndex + 1]
        return {
          amount: format.number(material ? pieces / material.pieces : 0),
          unit: material ? message(material.unit) : '',
        }
      },

      /** States follow the live news, numbers the steady news. */
      floorMachines: (live: Snapshot, steady: Snapshot): FloorMachine[] =>
        template.machines.map((machine, index) => {
          const state = live.machines[index]?.state ?? 'idle'
          const speed = state === 'running' ? (steady.machines[index]?.speed ?? 0) : 0
          const value = steady.machines[index]?.readings[0]
          const sensor = machine.readings[0]
          return {
            id: machine.id,
            name: message(machine.name),
            state,
            rate: rate(machine, speed),
            ...(sensor &&
              value !== undefined && {
                reading: { label: message(sensor.name), value: reading(machine, 0, value) },
              }),
          }
        }),

      floorBuffers: (live: Snapshot): FloorBuffer[] =>
        template.buffers.map((buffer, index) => {
          const material = template.materials[index + 1]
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
          segments: segments.map((segment) => ({ ...segment, end: segment.end ?? Infinity })),
        })),

      /** Newest first. */
      chains: (history: History): StopChain[] =>
        history.chains
          .map(({ id, causeId }) => {
            const cause = history.machines
              .flatMap(({ segments }) => segments)
              .find((segment) => segment.id === causeId)
            const reason = cause ? t(`state.name.${cause.state}`) : t('ribbon.wholeLine')
            return { id, causeId, reason }
          })
          .reverse(),
    }
  }, [template, t, message, format])
}

export type FactoryText = ReturnType<typeof useFactoryText>
