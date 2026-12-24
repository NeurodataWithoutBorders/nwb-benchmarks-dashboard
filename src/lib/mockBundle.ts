// The results bundle `?test&mock_data` loads in place of the published one: every benchmark type
// the figures read, for one recognizably fake machine and two fake environments, with values drawn
// from fixed formulas and a seeded generator, so every snapshot of it comes out alike. It is a
// bundle in the published format and goes through the same reading and processing code.

import { MODALITY_ORDER, type Modality } from "./benchmarkNames";
import type { ExcludedSample } from "./curation";
import { readDatabase, type Bundle, type Database } from "./database";
import { toPynwbMethod, type BackendMethod } from "./methods";
import { seededRandom } from "./stats";

export const MOCK_MACHINE_ID = "test-injection-machine";
const MOCK_MACHINE_NAME = "TestInjectionMachine";
export const MOCK_ENVIRONMENT_IDS = ["test-a-environment", "test-b-environment"];
const MOCK_URL = "https://test-injection.invalid/asset.nwb";

/** Extra test cases that a stalled network held up, as it did most of the curated outliers. A search leaves them
 * out unless told otherwise, so the figures are as they would be without them. */
export const MOCK_OUTLIERS: ExcludedSample[] = MODALITY_ORDER.map((modality) => ({
  machineId: MOCK_MACHINE_ID,
  timestamp: "2026-01-10-00-37-00",
  benchmarkName: "time_remote_file_reading.HDF5H5pyFileReadBenchmark.time_read_hdf5_h5py_fsspec_s3_no_cache",
  parameterCaseName: `${modality}TestCase2`,
  reason: "Test injection: a network stall.",
}));
const MOCK_STALL_SECONDS = 90;

const MODALITY_FACTOR: Record<Modality, number> = { Ecephys: 1, Ophys: 0.8, Icephys: 1.6 };
const SLICE_STOPS: Record<Modality, number> = { Ecephys: 262144, Ophys: 20, Icephys: 16384 };

/** What the mock results give one access method. */
interface MockMethod {
  /** Typical seconds to open a file with the backend library... */
  open: number;
  /** ...and through PyNWB. */
  pynwb: number;
  /** Seconds to read the smallest slice. */
  slice: number;
  /** Bytes it moves per second of runtime, roughly. */
  throughput: number;
  /** Its slicing benchmark classes, without and with preloading. */
  sliceClasses: [string, string];
}

/** Every method's mock results. The seeded generator is drawn from in this order, so moving one changes the numbers. */
const MOCK_METHODS: Record<BackendMethod, MockMethod> = {
  "hdf5 h5py remfile no cache": {
    open: 0.7,
    pynwb: 5,
    slice: 2,
    throughput: 2e5,
    sliceClasses: ["HDF5PyNWBRemfileNoCache", "HDF5PyNWBRemfilePreloadedNoCache"],
  },
  "hdf5 h5py remfile with cache": {
    open: 0.7,
    pynwb: 5.5,
    slice: 1.8,
    throughput: 2.5e5,
    sliceClasses: ["HDF5PyNWBRemfileWithCache", "HDF5PyNWBRemfilePreloadedWithCache"],
  },
  "hdf5 h5py fsspec https no cache": {
    open: 1.2,
    pynwb: 55,
    slice: 2.2,
    throughput: 4e6,
    sliceClasses: ["HDF5PyNWBFsspecHttpsNoCache", "HDF5PyNWBFsspecHttpsPreloadedNoCache"],
  },
  "hdf5 h5py fsspec https with cache": {
    open: 1.3,
    pynwb: 18,
    slice: 1.9,
    throughput: 6e6,
    sliceClasses: ["HDF5PyNWBFsspecHttpsWithCache", "HDF5PyNWBFsspecHttpsPreloadedWithCache"],
  },
  "hdf5 h5py fsspec s3 no cache": {
    open: 5,
    pynwb: 260,
    slice: 8,
    throughput: 1e7,
    sliceClasses: ["HDF5PyNWBFsspecS3NoCache", "HDF5PyNWBFsspecS3PreloadedNoCache"],
  },
  "hdf5 h5py fsspec s3 with cache": {
    open: 6,
    pynwb: 120,
    slice: 4,
    throughput: 1e7,
    sliceClasses: ["HDF5PyNWBFsspecS3WithCache", "HDF5PyNWBFsspecS3PreloadedWithCache"],
  },
  "hdf5 h5py ros3": {
    open: 1.6,
    pynwb: 45,
    slice: 1.2,
    throughput: 1.2e7,
    sliceClasses: ["HDF5PyNWBROS3", "HDF5PyNWBROS3Preloaded"],
  },
  "lindi h5py": {
    open: 0.06,
    pynwb: 1.5,
    slice: 1.1,
    throughput: 3e4,
    sliceClasses: ["LindiLocalJSON", "LindiLocalJSONPreloaded"],
  },
  "zarr s3": {
    open: 0.15,
    pynwb: 9,
    slice: 0.8,
    throughput: 4e5,
    sliceClasses: ["ZarrPyNWBS3", "ZarrPyNWBS3Preloaded"],
  },
  "zarr s3 force no consolidated": {
    open: 0.47,
    pynwb: 55,
    slice: 0.9,
    throughput: 3e4,
    sliceClasses: ["ZarrPyNWBS3ForceNoConsolidated", "ZarrPyNWBS3ForceNoConsolidatedPreloaded"],
  },
};

const fileReadClass = (method: string): string => {
  if (method.startsWith("lindi")) return "LindiLocalJSONFileReadBenchmark";
  if (method.startsWith("zarr pynwb")) return "ZarrPyNWBFileReadBenchmark";
  if (method.startsWith("zarr")) return "ZarrZarrPythonFileReadBenchmark";
  return method.includes("pynwb") ? "HDF5PyNWBFileReadBenchmark" : "HDF5H5pyFileReadBenchmark";
};

const INCREMENTAL = [
  ["HDF5PyNWBLocalIncrementalSliceBenchmark", 0.07, 0.5],
  ["ZarrPyNWBLocalIncrementalSliceBenchmark", 0.08, 0.4],
  ["HDF5PyNWBRemfileWithCacheIncrementalSliceBenchmark", 1.6, 4],
  ["HDF5PyNWBFsspecHttpsWithCacheIncrementalSliceBenchmark", 1.3, 20],
  ["HDF5PyNWBROS3IncrementalSliceBenchmark", 1.1, 40],
  ["HDF5PyNWBLindiIncrementalSliceBenchmark", 1.05, 0.8],
  ["ZarrPyNWBS3IncrementalSliceBenchmark", 0.45, 9],
] as const;

function pyCase(fields: Record<string, string>, sliceRange?: string): string {
  const entries = Object.entries(fields).map(([key, value]) => `'${key}': '${value}'`);
  if (sliceRange) entries.push(`'slice_range': ${sliceRange}`);
  return `{${entries.join(", ")}}`;
}

function sliceRange(modality: Modality, size: number): string {
  const stop = SLICE_STOPS[modality] * size;
  if (modality === "Ophys") return `(slice(0, ${stop}, None), slice(0, 796, None), slice(0, 512, None))`;
  if (modality === "Ecephys") return `(slice(0, ${stop}, None), slice(0, 384, None))`;
  return `(slice(0, ${stop}, None),)`;
}

function networkResults(seconds: number, throughput: number, jitter: () => number): Record<string, number> {
  const bytes = Math.round(seconds * throughput * jitter());
  const packets = Math.max(1, Math.round(bytes / 1400));
  return {
    amount_downloaded_in_bytes: Math.round(bytes * 0.97),
    amount_downloaded_in_number_of_packets: Math.round(packets * 0.6),
    amount_uploaded_in_bytes: Math.round(bytes * 0.03),
    amount_uploaded_in_number_of_packets: Math.round(packets * 0.4),
    network_total_time_in_seconds: seconds * 1.02,
    total_traffic_in_number_of_web_packets: packets,
    total_transfer_in_bytes: bytes,
    total_transfer_in_number_of_packets: packets,
    total_transfer_time_in_seconds: seconds * 0.9,
  };
}

/** 40 cumulative read times: the open time, then one slice time after another. */
function cumulativeTimes(open: number, perSlice: number, noise: () => number): number[] {
  const values = [open * noise()];
  for (let slice = 1; slice < 40; slice++) values.push(values[slice - 1] + perSlice * noise());
  return values;
}

function machine(): Record<string, unknown> {
  return {
    name: MOCK_MACHINE_NAME,
    version: "1.4.1",
    os: { cpu_count: 8 },
    sys: { platform: "test" },
    platform: { system: "TestOS", machine: "x86_64", platform: "TestOS-1.0-x86_64" },
    psutil: { total_virtual_memory: 34359738368 },
    asv: { cpu: "Test Injection CPU", num_cpu: "8", ram: "34359738368" },
  };
}

function environment(index: number): Record<string, unknown> {
  const versions = [
    {
      python: "3.11.7",
      h5py: "3.14.0",
      pynwb: "3.1.2",
      zarr: "2.18.7",
      fsspec: "2025.7.0",
      lindi: "0.4.4",
      hdmf: "4.1.0",
    },
    {
      python: "3.13.5",
      h5py: "3.16.0",
      pynwb: "4.2.0",
      zarr: "2.18.7",
      fsspec: "2026.9.0",
      lindi: "0.4.6",
      hdmf: "5.0.0",
    },
  ][index];
  return {
    [`${versions.python} | test injection environment`]: Object.entries(versions).map(([name, version]) => ({
      name,
      version,
      build: "test_0",
      channel: "test",
    })),
  };
}

/** The bundle `?test&mock_data` loads. */
export function synthesizeMockBundle(): Bundle {
  const random = seededRandom(20240630);
  const jitter =
    (spread = 0.08): (() => number) =>
    () =>
      1 + (random() * 2 - 1) * spread;
  const noise = jitter();
  const bundle: Bundle = {
    [`machines/machine-${MOCK_MACHINE_ID}.json`]: machine(),
    ...Object.fromEntries(
      MOCK_ENVIRONMENT_IDS.map((id, index) => [`environments/environment-${id}.json`, environment(index)]),
    ),
  };
  let minute = 0;
  const addRun = (environmentIndex: number, results: Record<string, Record<string, unknown>>): void => {
    minute += 37;
    const day = 10 + environmentIndex * 10 + Math.floor(minute / 1440);
    const time = `${String(Math.floor((minute % 1440) / 60)).padStart(2, "0")}-${String(minute % 60).padStart(2, "0")}-00`;
    const timestamp = `2026-01-${String(day).padStart(2, "0")}-${time}`;
    for (const outlier of MOCK_OUTLIERS.filter((each) => each.timestamp === timestamp)) {
      const key = pyCase({ name: outlier.parameterCaseName, https_url: MOCK_URL });
      results[outlier.benchmarkName][key] = [MOCK_STALL_SECONDS];
    }
    const environmentId = MOCK_ENVIRONMENT_IDS[environmentIndex];
    bundle[`results/timestamp-${timestamp}_environment-${environmentId}_machine-${MOCK_MACHINE_ID}_results.json`] = {
      database_version: "4.0.0",
      timestamp,
      commit_hash: "0000000000000000000000000000000000000000",
      environment_id: environmentId,
      machine_id: MOCK_MACHINE_ID,
      results,
    };
  };

  MOCK_ENVIRONMENT_IDS.forEach((_id, environmentIndex) => {
    // The second environment's fsspec S3 regresses, as it did between the paper's environments.
    const regression = (method: string): number => (environmentIndex === 1 && method.includes("fsspec s3") ? 3 : 1);
    for (let round = 0; round < 2; round++) {
      const reading: Record<string, Record<string, unknown>> = {};
      const network: Record<string, Record<string, unknown>> = {};
      const addRead = (method: string, seconds: number, throughput: number): void => {
        const operation = method.replaceAll(" ", "_");
        const timeName = `time_remote_file_reading.${fileReadClass(method)}.time_read_${operation}`;
        const networkName = `network_tracking_remote_file_reading.${fileReadClass(method)}.track_network_read_${operation}`;
        reading[timeName] = {};
        network[networkName] = {};
        for (const modality of MODALITY_ORDER) {
          const key = pyCase({ name: `${modality}TestCase`, https_url: MOCK_URL });
          const value = seconds * MODALITY_FACTOR[modality] * regression(method);
          reading[timeName][key] = [value * noise()];
          network[networkName][key] = networkResults(value, throughput, noise);
        }
      };
      const methods = Object.entries(MOCK_METHODS);
      for (const [method, { open, throughput }] of methods) addRead(method, open, throughput);
      for (const [method, { pynwb, throughput }] of methods) addRead(toPynwbMethod(method), pynwb, throughput);
      addRun(environmentIndex, reading);
      addRun(environmentIndex, network);

      const slicing: Record<string, Record<string, unknown>> = {};
      const slicingNetwork: Record<string, Record<string, unknown>> = {};
      for (const [method, { slice, throughput, sliceClasses }] of methods) {
        sliceClasses.forEach((prefix, preloaded) => {
          const timeName = `time_remote_slicing.${prefix}ContinuousSliceBenchmark.time_slice`;
          const networkName = `network_tracking_remote_slicing.${prefix}ContinuousSliceBenchmark.track_network_during_slice`;
          slicing[timeName] = {};
          slicingNetwork[networkName] = {};
          for (const modality of MODALITY_ORDER) {
            for (let size = 1; size <= 5; size++) {
              const key = pyCase(
                { name: `${modality}TestCase${size}`, https_url: MOCK_URL, object_name: "data" },
                sliceRange(modality, size),
              );
              const cached = preloaded && method.includes("cache") && !method.includes("no cache");
              const seconds = slice * size * MODALITY_FACTOR[modality] * regression(method) * (cached ? 0.15 : 1);
              slicing[timeName][key] = [seconds * noise()];
              slicingNetwork[networkName][key] = networkResults(seconds, cached ? 0 : throughput * 4, noise);
            }
          }
        });
      }
      addRun(environmentIndex, slicing);
      addRun(environmentIndex, slicingNetwork);
    }

    const downloads: Record<string, Record<string, unknown>> = {};
    for (const [format, download] of [
      ["hdf5", 9000],
      ["zarr", 6000],
    ] as const) {
      const name = `time_download.${format === "hdf5" ? "HDF5" : "Zarr"}DandiAPIDownloadBenchmark.time_download_${format}_dandi_api`;
      downloads[name] = {};
      for (const modality of MODALITY_ORDER) {
        downloads[name][pyCase({ name: `${modality}TestCase`, https_url: MOCK_URL })] = [
          download * MODALITY_FACTOR[modality] * noise(),
        ];
      }
    }
    addRun(environmentIndex, downloads);

    if (environmentIndex === 1) {
      for (let round = 0; round < 2; round++) {
        const incremental: Record<string, Record<string, unknown>> = {};
        for (const [className, perSlice, open] of INCREMENTAL) {
          const name = `track_incremental_slicing.${className}.track_cumulative_slice_times`;
          incremental[name] = {};
          for (const modality of MODALITY_ORDER) {
            const key = pyCase({
              name: `${modality}IncrementalSliceTestCase`,
              modality: modality.toLowerCase(),
              https_url: MOCK_URL,
            });
            const factor = MODALITY_FACTOR[modality];
            incremental[name][key] = {
              cumulative_time_in_seconds: cumulativeTimes(open * factor, perSlice * factor, noise),
            };
          }
        }
        addRun(environmentIndex, incremental);
      }
      const lindi: Record<string, Record<string, unknown>> = {
        "time_download.LindiDandiAPIDownloadBenchmark.time_download_lindi_dandi_api": {},
      };
      for (const modality of MODALITY_ORDER) {
        lindi["time_download.LindiDandiAPIDownloadBenchmark.time_download_lindi_dandi_api"][
          pyCase({ name: `${modality}TestCase`, https_url: MOCK_URL })
        ] = [3 * noise()];
      }
      addRun(environmentIndex, lindi);
    }
  });
  return bundle;
}

/** The mock bundle, read as the published one is. */
export function readMockDatabase(): Database {
  return readDatabase(synthesizeMockBundle(), MOCK_OUTLIERS);
}
