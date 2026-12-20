import { describe, expect, it } from "vitest";
import { readDatabase, type Bundle } from "../../src/lib/database";
import { ALL_DATA, applyFilters } from "../../src/lib/filters";
import { machineColumns, selectedMachines } from "../../src/lib/machineDetails";
import { resultsFileUrl } from "../../src/lib/sourceLinks";

const GIB = 2 ** 30;
const LINUX = "0123456789abcdef0123456789abcdef01234567";
const HOST = "Codys-MBP.local";

/** A machine file with the LBNL Mac's hardware, on this platform string and swap. */
function mac(name: string, platform: string, swap: number): Record<string, unknown> {
  return {
    name,
    os: { cpu_count: 8 },
    platform: { system: "Darwin", machine: "x86_64", platform },
    psutil: { total_virtual_memory: 32 * GIB, total_swap_memory: swap * GIB },
    asv: { cpu: "Intel(R) Xeon(R) CPU E5-1620 v2 @ 3.70GHz" },
  };
}

function run(day: string, machine: string): Bundle {
  const timestamp = `2026-${day}-00-00-00`;
  return {
    [`results/timestamp-${timestamp}_environment-env_machine-${machine}_results.json`]: {
      database_version: "4.0.0",
      timestamp,
      commit_hash: "0",
      environment_id: "env",
      machine_id: machine,
      results: {},
    },
  };
}

const db = readDatabase({
  "machines/machine-mac-a.json": mac("LightAirship", "macOS-12.7.6-x86_64-i386-64bit", 0),
  "machines/machine-mac-b.json": mac("ExultantMoonflower", "macOS-12.7.6-x86_64-i386-64bit-Mach-O", 0),
  "machines/machine-mac-c.json": mac("DogTamarind", "macOS-12.7.6-x86_64-i386-64bit-Mach-O", 1),
  [`machines/machine-${LINUX}.json`]: {
    name: "GildedClick",
    os: { cpu_count: 32 },
    platform: { system: "Linux", machine: "x86_64", platform: "Linux-5.10", processor: "x86_64" },
    psutil: { total_virtual_memory: 123.2 * GIB, total_swap_memory: 0 },
    cuda: { gpu_name: "NVIDIA GeForce RTX 4090" },
  },
  ...run("01-05", "mac-a"),
  ...run("01-02", "mac-a"),
  ...run("01-03", LINUX),
  ...run("01-01", HOST),
  ...run("01-04", "mac-b"),
  ...run("01-06", "mac-c"),
  ...run("01-07", "mac-c"),
});
const machines = selectedMachines(applyFilters(db, ALL_DATA));

describe("selectedMachines", () => {
  it("puts machines with the same hardware together, each set where its first machine ran", () => {
    expect(machines.map(({ id, records, firstRun, lastRun }) => [id, records, firstRun, lastRun])).toEqual([
      [HOST, 1, "2026-01-01", "2026-01-01"],
      ["mac-a", 2, "2026-01-02", "2026-01-05"],
      ["mac-b", 1, "2026-01-04", "2026-01-04"],
      ["mac-c", 2, "2026-01-06", "2026-01-07"],
      [LINUX, 1, "2026-01-03", "2026-01-03"],
    ]);
  });
});

describe("machineColumns", () => {
  const columns = machineColumns(machines);
  const column = (label: string) => columns.find((each) => each.label === label);
  const cells = (label: string) =>
    machines.map((each) => {
      const value = column(label)?.value(each);
      return column(label)?.format?.(value) ?? value;
    });
  const marks = (label: string) => machines.map((each) => column(label)?.highlight?.(each) ?? false);

  it("names each machine and when it ran, then what its machine file records", () => {
    expect(columns.map((each) => each.label)).toEqual([
      "Machine",
      "ID",
      "Records",
      "First run",
      "Last run",
      "Operating system",
      "CPU",
      "Cores",
      "Memory (GiB)",
      "Swap (GiB)",
      "GPU",
    ]);
    expect(cells("Machine")).toEqual(["unknown", "LightAirship", "ExultantMoonflower", "DogTamarind", "GildedClick"]);
    expect(cells("ID")).toEqual([HOST, "mac-a", "mac-b", "mac-c", "0123456"]);
    expect(column("ID")?.value(machines[4])).toBe(LINUX);
    expect(cells("CPU")).toEqual([
      null,
      ...Array<string>(3).fill("Intel(R) Xeon(R) CPU E5-1620 v2 @ 3.70GHz"),
      "x86_64",
    ]);
    expect(cells("Memory (GiB)")).toEqual([null, 32, 32, 32, 123.2]);
    expect(cells("Swap (GiB)")).toEqual([null, 0, 0, 1, 0]);
    expect(cells("GPU")).toEqual([null, null, null, null, "NVIDIA GeForce RTX 4090"]);
  });

  it("links each machine with a file to it on GitHub", () => {
    expect(machines.map((each) => column("Machine")?.link?.(each))).toEqual([
      null,
      ...["mac-a", "mac-b", "mac-c", LINUX].map((id) => resultsFileUrl(`machines/machine-${id}.json`)),
    ]);
  });

  it.each([
    ["Operating system", [false, false, true, false, false]],
    ["Swap (GiB)", [false, false, false, true, false]],
    ["CPU", [false, false, false, false, false]],
    ["Records", [false, false, false, false, false]],
  ])("marks where %s differs from the machine above with the same hardware", (label, expected) => {
    expect(marks(label)).toEqual(expected);
  });
});
