// The access methods the figures compare: their order, display labels and styles, as
// nwb-benchmarks' `_visualization.py` defines them. Colors are named by token (declared in
// src/style.css, light and dark) rather than carried as values, so a figure follows the theme.

import type { Modality } from "./benchmarkNames";

export type LineStyle = "solid" | "dashdot" | "dashed";
export type MarkerShape = "circle" | "square" | "triangle";

interface AccessMethod {
  /** What the results call opening a file with its backend library (h5py or zarr-python). */
  name: string;
  label: string;
  /** The token its color is declared under. */
  token: string;
  /** Solid if left out. */
  lineStyle?: LineStyle;
}

/** Every access method, in the figures' fixed order. */
const METHODS = [
  { name: "hdf5 h5py remfile no cache", label: "HDF5 remfile", token: "--method-remfile" },
  { name: "hdf5 h5py remfile with cache", label: "HDF5 remfile cache", token: "--method-remfile-cache" },
  { name: "hdf5 h5py fsspec https no cache", label: "HDF5 fsspec HTTPS", token: "--method-fsspec-https" },
  { name: "hdf5 h5py fsspec https with cache", label: "HDF5 fsspec HTTPS cache", token: "--method-fsspec-https-cache" },
  { name: "hdf5 h5py fsspec s3 no cache", label: "HDF5 fsspec S3", token: "--method-fsspec-s3" },
  { name: "hdf5 h5py fsspec s3 with cache", label: "HDF5 fsspec S3 cache", token: "--method-fsspec-s3-cache" },
  { name: "hdf5 h5py ros3", label: "HDF5 ROS3", token: "--method-ros3" },
  { name: "lindi h5py", label: "LINDI", token: "--method-lindi" },
  { name: "zarr s3", label: "Zarr", token: "--method-zarr" },
  {
    name: "zarr s3 force no consolidated",
    label: "Zarr unconsol.",
    token: "--method-zarr-unconsolidated",
    lineStyle: "dashdot",
  },
] as const satisfies readonly AccessMethod[];

/** The backend name of an access method. */
export type BackendMethod = (typeof METHODS)[number]["name"];

/** `method.replace("h5py", "pynwb").replace("zarr", "zarr pynwb")`: the PyNWB form of a method. */
export function toPynwbMethod(method: string): string {
  return method.replaceAll("h5py", "pynwb").replaceAll("zarr", "zarr pynwb");
}

/** Backend (h5py and zarr-python) file opening, in the figures' fixed order. */
export const FILE_OPEN_ORDER: string[] = METHODS.map(({ name }) => name);
/** PyNWB file reading and slicing, in the same order. */
export const PYNWB_READ_ORDER = FILE_OPEN_ORDER.map(toPynwbMethod);

/** Each method by its name, the backend's and PyNWB's both. */
const BY_NAME = new Map<string, AccessMethod>(
  METHODS.flatMap((method) => [
    [method.name, method],
    [toPynwbMethod(method.name), method],
  ]),
);

export function methodLabel(method: string): string {
  return BY_NAME.get(method)?.label ?? method;
}

/** Methods outside the fixed palette take one of these, by a hash of their name, as the Python
 * code takes a fallback hue by `zlib.crc32`, so a method keeps its color whatever else is shown. */
export const FALLBACK_COLOR_TOKENS = [
  "--method-other-1",
  "--method-other-2",
  "--method-other-3",
  "--method-other-4",
  "--method-other-5",
  "--method-other-6",
];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** `zlib.crc32` of a string's UTF-8 bytes. */
export function crc32(text: string): number {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function methodColorToken(method: string): string {
  return BY_NAME.get(method)?.token ?? FALLBACK_COLOR_TOKENS[crc32(method) % FALLBACK_COLOR_TOKENS.length];
}

/** `var(--token)` for a method's color, ready for a `stroke` or `fill`. */
export function methodColor(method: string): string {
  return `var(${methodColorToken(method)})`;
}

/** Variants of the same method are told apart by line style and marker as well as color. */
export function methodLineStyle(method: string): LineStyle {
  return BY_NAME.get(method)?.lineStyle ?? "solid";
}

export function methodMarker(method: string): MarkerShape {
  return methodLineStyle(method) === "dashdot" ? "square" : "circle";
}

/** The marker each modality is drawn with where markers tell modalities apart. */
export const MODALITY_MARKERS: Record<Modality, MarkerShape> = {
  Ecephys: "circle",
  Ophys: "square",
  Icephys: "triangle",
};

/** The file formats the methods read. */
export type FormatFamily = "hdf5" | "zarr";

export const FORMAT_FAMILY_LABELS: Record<FormatFamily, string> = { hdf5: "HDF5", zarr: "Zarr" };

const DOWNLOAD_COLOR_TOKENS: Record<FormatFamily, string> = { hdf5: "--download-hdf5", zarr: "--download-zarr" };

/** The color of a download + local read curve, by file format. */
export function downloadColor(formatFamily: FormatFamily): string {
  return `var(${DOWNLOAD_COLOR_TOKENS[formatFamily]})`;
}

/** Methods in the figures' fixed order first, then any others alphabetically. */
export function orderMethods(present: Iterable<string>, order: readonly string[] = PYNWB_READ_ORDER): string[] {
  const set = new Set(present);
  return [...order.filter((method) => set.has(method)), ...[...set].filter((method) => !order.includes(method)).sort()];
}

export const NETWORK_METRIC_LABELS: Record<string, string> = {
  amount_downloaded_in_bytes: "Downloaded bytes",
  amount_downloaded_in_number_of_packets: "Downloaded packets",
  amount_uploaded_in_bytes: "Uploaded bytes",
  amount_uploaded_in_number_of_packets: "Uploaded packets",
  mean_time_per_web_packet: "Mean time per web packet (s)",
  network_total_time_in_seconds: "Network total time (s)",
  total_traffic_in_number_of_web_packets: "Total web packets",
  total_transfer_in_bytes: "Total transfer bytes",
  total_transfer_in_number_of_packets: "Total transfer packets",
  total_transfer_time_in_seconds: "Total transfer time (s)",
};

export function isByteMetric(metric: string): boolean {
  return metric.endsWith("_in_bytes");
}
