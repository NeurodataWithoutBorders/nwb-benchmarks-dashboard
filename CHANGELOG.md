# Changelog

## 0.7.23

#### 🚀 Enhancement

- The switch between Backend and PyNWB results and the outliers button stay on the page with the manuscript's figures, greyed out, instead of disappearing ([#57](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/57))

## 0.7.22

#### 🚀 Enhancement

- Tables that scroll now have a slim, rounded scrollbar in the theme's accent color, in light and dark ([#53](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/53))

## 0.7.21

#### 🏠 Internal

- Made the script behind the parity tests' data run with one command, and left results without a modality out of the traffic figure's data ([#52](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/52))

## 0.7.20

#### 🏠 Internal

- Updated TypeScript, which the code is written in, to version 6, with no change to the page ([#51](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/51))

## 0.7.19

#### 🏠 Internal

- Updated Storybook, which shows parts of the page on their own, to version 11, with no change to how they look ([#50](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/50))

## 0.7.18

#### 🏠 Internal

- Updated the tool that uploads the page snapshots to version 19, with every snapshot still taken each time ([#49](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/49))

## 0.7.17

#### 🏠 Internal

- Updated ESLint, which checks the code for mistakes, to version 10, with no change to the page ([#48](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/48))

## 0.7.16

#### 🚀 Enhancement

- A button beside the results says how many outliers are left out, and includes them ([#47](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/47))

## 0.7.15

#### 🐛 Bug Fix

- The network traffic table and its download now name the slicing task as the heat maps do ([#46](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/46))

## 0.7.14

#### 🐛 Bug Fix

- The manuscript button now also works while the results are still loading, and opens its figures once they are in ([#45](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/45))

## 0.7.13

#### 🏠 Internal

- Type-checked the tests and stories along with the app, with no change to the page ([#44](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/44))

## 0.7.12

#### 🏠 Internal

- Updated the tool behind the page snapshots, which clears the last two security advisories and shows the heat maps' color bars in the snapshots ([#40](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/40))

## 0.7.11

#### 🏠 Internal

- Updated the development tools, which clears 17 of their 19 security advisories, with no change to the page ([#39](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/39))

## 0.7.10

#### 🏠 Internal

- Moved the build and its checks from Node.js 20 to Node.js 26, with no change to the page ([#38](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/38))

## 0.7.9

#### 🏠 Internal

- Tidied the version check, the parity script and the loading card's story, with no change to the page ([#37](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/37))

## 0.7.8

#### 🏠 Internal

- Split the benchmarks page's code out of the dashboard's, with no change to the page ([#36](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/36))

## 0.7.7

#### 🏠 Internal

- Defined each access method's name, label, color and line style in one place, with no change to the page ([#35](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/35))

## 0.7.6

#### 🐛 Bug Fix

- Two redraws of one figure begun at once no longer freeze the page ([#34](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/34))

## 0.7.5

#### 🏠 Internal

- Gave each figure setting's options and starting value one definition, which the manuscript button now reads too, with no change to the page ([#33](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/33))

## 0.7.4

#### 🏠 Internal

- Made the build check the lists of line styles, markers, file formats, modalities and result families for missing entries, with no change to the page ([#32](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/32))

## 0.7.3

#### 🏠 Internal

- Gave each list and value that several parts of the code share a single definition, with no change to the page ([#31](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/31))

## 0.7.2

#### 🏠 Internal

- Removed duplicated and unused code and corrected outdated comments, with no change to the page ([#30](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/30))

## 0.7.1

#### 🐛 Bug Fix

- Only environment files with identical package lists count as one software environment, so any difference in a package's version or build keeps them apart ([#28](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/28))

## 0.7.0

#### 🚀 Enhancement

- A Machines page lists each machine's hardware, one computer's several IDs side by side, and the header's machine and environment counts open their pages ([#27](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/27))

## 0.6.0

#### 🚀 Enhancement

- Environments with the same Python and primary package versions count as one, named by date, with a Software environments page comparing their packages ([#25](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/25))
- Every table downloads as TSV rather than CSV ([#25](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/25))

## 0.5.0

#### 🚀 Enhancement

- The manuscript button, beside the title, fills in the paper's search; dates take ranges like `2025-11..2026-03`; and two figures can show the paper's dated or the searched environments ([#24](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/24))

## 0.4.1

#### 🐛 Bug Fix

- The search suggests only values that still find records, takes `machine:a,b` and `pynwb:>=3.1`, lists packages in one row, and grows to fit a long search ([#23](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/23))

## 0.4.0

#### 🚀 Enhancement

- A header button and the record, machine and environment counts link to the raw results on GitHub, down to the one file a selection narrows to ([#22](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/22))

## 0.3.0

#### 🚀 Enhancement

- A Backend / PyNWB switch filters every figure ([#21](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/21))

## 0.2.0

#### 🚀 Enhancement

- The comparison across versions plots slicing at the largest slice, titles panels by first or repeated slice read, and lists each change in a Changes view ([#20](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/20))

## 0.1.1

#### 🐛 Bug Fix

- The footer's source link now opens the repository under NeurodataWithoutBorders, where it lives ([#12](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/12))

## 0.1.0

#### 🏠 Internal

- Set the app up from the BBQS web-app template: interactive figures of all published NWB Benchmarks results, a key:value search over every run's metadata, and a manuscript view ([#2](https://github.com/NeurodataWithoutBorders/nwb-benchmarks-dashboard/pull/2))
