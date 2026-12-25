/**
 * What monitoring is told about a factory: names, limits and the plan, as an
 * engineer would enter them when installing it. Nothing about how it is doing.
 */
export interface Rules {
  /** In line order. */
  machines: MachineRules[]
  alarms: {
    readingMinutes: number
    stoppedMinutes: number
    rejectShare: number
    rejectMinutes: number
    calmMinutes: number
    /** One of several stations stood still for this long. */
    stationMinutes: number
  }
  products: { id: string; margin: number }[]
  /** Reasons that fit any machine. */
  reasons: string[]
  /** The places of the machines that begin a branch. A straight line has one. */
  sources: number[]
  /** Position in the line. */
  bottleneck: number
  /** Pieces the bottleneck makes in a second at full speed, good or not. */
  fullSpeed: number
  /** Finished units a second when the bottleneck runs at full speed. */
  ratedSpeed: number
  /** Pieces in each buffer when the run began. */
  startLevels: number[]
  /** The longest setup of any machine, which is about what a product change costs the line. */
  setupSeconds: number
  orderSizes: number[]
  shiftTarget: number

  isPlanned: (time: number) => boolean
  /** The shift going on, or the last one before it. The name is a message key. */
  shiftAt: (time: number) => { name: string; start: number; end: number }
  /** The end of the first shift that ends after this moment. */
  shiftEndAfter: (time: number) => number
  /** When so many seconds of work are done, leaving out breaks and nights. */
  finishAfter: (from: number, seconds: number) => number
}

export interface MachineRules {
  id: string
  /** The machines that supply it, by their place in the line. Empty at the start. */
  before: number[]
  /** The machine it supplies, or null at the end of the line. */
  after: number | null
  /** Pieces that are inside it while it works, such as a batch in an oven. */
  inWork: number
  /** Stations side by side. */
  stations: number
  readings: {
    id: string
    normal: number
    /** Infinite where there is no limit. */
    warnLow: number
    warnHigh: number
    /** How long after a start the reading may still be on its way to normal. */
    warmUpMinutes: number
  }[]
  /** What can be wrong with its rejects. */
  defects: string[]
  /** Running seconds between preventive work. */
  serviceEvery: number
  /** Reasons that only fit this machine. */
  reasons: string[]
  /** Finished units that one good piece from this machine is expected to become. */
  unitsPerPiece: number
}
