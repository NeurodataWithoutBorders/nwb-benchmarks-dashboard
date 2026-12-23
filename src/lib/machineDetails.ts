// What the Machines page shows: the machines a search selects, one row each, with the hardware and operating
// system their machine files record. nwb-benchmarks keys a machine by a hash of everything it records, so one
// computer gets a new ID when its operating system's version string or its swap changes; machines with the
// same hardware sit together, and what changed from the one above is marked.

import { UNKNOWN, type Machine } from "./database";
import type { Dataset } from "./filters";
import { resultsFileUrl } from "./sourceLinks";
import type { CellValue, Column } from "./tsv";

export interface MachineSummary {
  id: string;
  /** Its machine file, or undefined where the runs name one the results do not hold. */
  machine: Machine | undefined;
  /** The selected runs on it. */
  records: number;
  /** The days of its first and last selected runs, `YYYY-MM-DD`. */
  firstRun: string;
  lastRun: string;
}

/** What two machine IDs share when they are one computer: all they record but the OS version and the swap. */
function hardwareOf(summary: MachineSummary): string {
  const machine = summary.machine;
  if (!machine) return `unknown ${summary.id}`;
  return JSON.stringify([machine.system, machine.architecture, machine.cpu, machine.cpuCount, machine.memoryBytes]);
}

/** The selected machines, those with the same hardware together, each set in the order its first machine ran. */
export function selectedMachines(dataset: Dataset): MachineSummary[] {
  const byId = new Map<string, MachineSummary>();
  for (const run of dataset.runs) {
    const day = run.timestamp.slice(0, 10);
    let summary = byId.get(run.machineId);
    if (!summary) {
      summary = {
        id: run.machineId,
        machine: dataset.db.machines.get(run.machineId),
        records: 0,
        firstRun: day,
        lastRun: day,
      };
      byId.set(run.machineId, summary);
    }
    summary.records++;
    if (day < summary.firstRun) summary.firstRun = day;
    if (day > summary.lastRun) summary.lastRun = day;
  }
  const inOrder = [...byId.values()].sort((a, b) => a.firstRun.localeCompare(b.firstRun) || a.id.localeCompare(b.id));
  const byHardware = new Map<string, MachineSummary[]>();
  for (const summary of inOrder) {
    const key = hardwareOf(summary);
    byHardware.set(key, [...(byHardware.get(key) ?? []), summary]);
  }
  return [...byHardware.values()].flat();
}

const GIB = 2 ** 30;

function gibibytes(bytes: number | null): number | null {
  return bytes === null ? null : Math.round((bytes / GIB) * 10) / 10;
}

/** One row per machine: its name and ID, when it ran, then what its machine file records, marked where it
 * differs from the machine above with the same hardware. */
export function machineColumns(machines: readonly MachineSummary[]): Column<MachineSummary>[] {
  const previous = new Map<MachineSummary, Machine>();
  machines.forEach((summary, index) => {
    const above = machines.at(index - 1);
    if (index > 0 && above?.machine && hardwareOf(above) === hardwareOf(summary)) previous.set(summary, above.machine);
  });
  const recorded = (
    label: string,
    value: (machine: Machine) => CellValue,
    className?: string,
  ): Column<MachineSummary> => ({
    label,
    className,
    value: (summary) => (summary.machine ? value(summary.machine) : null),
    highlight: (summary) => {
      const above = previous.get(summary);
      return above !== undefined && summary.machine !== undefined && value(above) !== value(summary.machine);
    },
  });
  return [
    {
      label: "Machine",
      value: (summary) => summary.machine?.name || UNKNOWN,
      link: (summary) => (summary.machine ? resultsFileUrl(`machines/machine-${summary.id}.json`) : null),
    },
    // Results from before machine files name their machine by its host name, which reads in full.
    {
      label: "ID",
      value: (summary) => summary.id,
      format: (id) => String(id).replace(/^([0-9a-f]{7})[0-9a-f]{33}$/, "$1"),
      className: "wrap machine-id",
    },
    { label: "Records", value: (summary) => summary.records },
    { label: "First run", value: (summary) => summary.firstRun },
    { label: "Last run", value: (summary) => summary.lastRun },
    recorded("Operating system", (machine) => machine.platform, "wrap machine-os"),
    recorded("CPU", (machine) => machine.cpu, "wrap machine-cpu"),
    recorded("Cores", (machine) => machine.cpuCount),
    recorded("Memory (GiB)", (machine) => gibibytes(machine.memoryBytes)),
    recorded("Swap (GiB)", (machine) => gibibytes(machine.swapBytes)),
    recorded("GPU", (machine) => machine.gpu),
  ];
}
