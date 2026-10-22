export type DeploymentTarget = "helios" | "self_managed" | "docker_local";

export type CapabilityRow = {
  id: string;
  name: string;
  helios: boolean;
  selfManaged: boolean;
  dockerLocal: boolean;
};

export const CAPABILITIES: CapabilityRow[] = [
  { id: "C1", name: "Schema exploration", helios: true, selfManaged: true, dockerLocal: true },
  { id: "C2", name: "Read-only SQL", helios: true, selfManaged: true, dockerLocal: true },
  { id: "C3", name: "Write SQL (guardrailed)", helios: true, selfManaged: true, dockerLocal: true },
  { id: "C5", name: "Workspace / cluster management", helios: true, selfManaged: false, dockerLocal: false },
  { id: "C10", name: "Notebooks and scheduled jobs", helios: true, selfManaged: false, dockerLocal: false },
  { id: "C12", name: "In-IDE signup (Beta)", helios: false, selfManaged: false, dockerLocal: false },
  { id: "C13", name: "Local SingleStore Free (Docker script)", helios: false, selfManaged: false, dockerLocal: true },
];

export function formatCapabilityMatrix(target: DeploymentTarget): string {
  const header = "| Capability | Available |\n| --- | --- |";
  const rows = CAPABILITIES.map((cap) => {
    const available =
      target === "helios"
        ? cap.helios
        : target === "self_managed"
          ? cap.selfManaged
          : cap.dockerLocal;
    return `| ${cap.name} | ${available ? "Yes" : "No"} |`;
  });
  return [header, ...rows].join("\n");
}
