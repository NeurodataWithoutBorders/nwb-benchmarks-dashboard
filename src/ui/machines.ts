// The Machines page: the search's machines one row each, with what their machine files record.

import type { Dataset } from "../lib/filters";
import { machineColumns, selectedMachines } from "../lib/machineDetails";
import type { MachinesElements } from "./elements";
import { downloadTsv, fillTable } from "./table";

export function createMachinesPage(els: MachinesElements): { render: (data: Dataset) => void } {
  function render(data: Dataset): void {
    const machines = selectedMachines(data);
    const columns = machineColumns(machines);
    fillTable(els.table, columns, machines);
    els.tsvBtn.disabled = machines.length === 0;
    els.tsvBtn.onclick = () => downloadTsv("machines.tsv", columns, machines);
    els.note.hidden = machines.length > 0;
    els.note.textContent = machines.length ? "" : "No records match the search.";
  }

  return { render };
}
